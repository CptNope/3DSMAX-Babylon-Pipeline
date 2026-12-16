import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import {Document,NodeIO} from '@gltf-transform/core';
import validator from 'gltf-validator';
import {mipBytes,textureBudget} from '../texture-budget.mjs';
import {processScene} from '../process.mjs';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'maxlink-budget-'));
after(()=>fs.rmSync(dir,{recursive:true,force:true}));
const file=n=>path.join(dir,n+'.glb');
const io=new NodeIO();

async function fixture(){
    const doc=new Document(),buf=doc.createBuffer(),scene=doc.createScene();
    const attr=(type,a)=>doc.createAccessor().setType(type).setBuffer(buf).setArray(new Float32Array(a));
    async function texture(w,h,color){
        const bytes=await sharp({create:{width:w,height:h,channels:4,background:color}}).png().toBuffer();
        return doc.createTexture().setMimeType('image/png').setImage(bytes);
    }
    const mat=doc.createMaterial('Screen').setAlphaMode('MASK')
        .setBaseColorTexture(await texture(2048,1024,{r:67,g:128,b:90,alpha:.5}))
        .setNormalTexture(await texture(1024,1024,{r:128,g:128,b:217,alpha:1}));
    const mesh=doc.createMesh().addPrimitive(doc.createPrimitive().setMaterial(mat)
        .setAttribute('POSITION',attr('VEC3',[0,0,0,1,0,0,0,1,0]))
        .setAttribute('NORMAL',attr('VEC3',[0,0,1,0,0,1,0,0,1]))
        .setAttribute('TEXCOORD_0',attr('VEC2',[0,0,1,0,0,1])));
    scene.addChild(doc.createNode('A').setMesh(mesh));
    scene.addChild(doc.createNode('B').setMesh(mesh));
    return doc;
}

test('RGBA8 mip estimates include the final texel and handle odd dimensions',()=>{
    assert.equal(mipBytes(1,1),4);
    assert.equal(mipBytes(5,3),(15+2+1)*4);
    assert.equal(mipBytes(1024,1024),5592404);
});
test('ordinary processing keeps embedded texture bytes and counts shared data once',async()=>{
    const doc=await fixture(),before=doc.getRoot().listTextures().map(t=>t.getImage());
    const src=file('big'),out=file('regular');
    fs.writeFileSync(src,await io.writeBinary(doc));
    const {gpu}=await processScene(src,out);
    const root=(await io.readBinary(fs.readFileSync(out))).getRoot();
    assert.deepEqual(root.listTextures().map(t=>[...t.getImage()]),before.map(t=>[...t]));
    assert.equal(gpu.images,2);
    assert.equal(gpu.resized,0);
    assert.equal(gpu.textures,mipBytes(2048,1024)+mipBytes(1024,1024));
    assert.equal(gpu.geometry,3*8*4+3*2);
    assert.equal(gpu.total,gpu.geometry+gpu.textures);
});
test('Quest reduces embedded images without changing aspect, alpha, geometry or source',async()=>{
    const src=file('quest-src'),out=file('quest'),original=await io.writeBinary(await fixture());
    fs.writeFileSync(src,original);
    const {gpu}=await processScene(src,out,{quest:true,textureBudget:1});
    const bytes=fs.readFileSync(out);
    assert.equal((await validator.validateBytes(new Uint8Array(bytes))).issues.numErrors,0);
    const root=(await io.readBinary(bytes)).getRoot();
    const mat=root.listMaterials()[0];
    assert.equal(root.listNodes().length,2);
    assert.equal(mat.getAlphaMode(),'MASK');
    assert.deepEqual(mat.getBaseColorTexture().getSize(),[512,256]);
    const pixels=async t=>sharp(t.getImage()).raw().toBuffer();
    assert.ok(Math.abs((await pixels(mat.getBaseColorTexture()))[3]-128)<=1);
    assert.equal((await pixels(mat.getNormalTexture()))[2],255);
    assert.equal(gpu.resized,2);
    assert.equal(gpu.overBudget,false);
    assert.equal(gpu.textures,1048576);
    assert.ok(gpu.original>gpu.textures);
    assert.deepEqual(new Uint8Array(fs.readFileSync(src)),new Uint8Array(original));
});
test('Quest limits long edges and reports when the texture floor exceeds the target',async()=>{
    const root=(await fixture()).getRoot(),report={warnings:[]};
    await textureBudget(root,{quest:true},report);
    assert.deepEqual(root.listTextures()[0].getSize(),[1024,512]);
    assert.equal(report.gpu.resized,1);
    assert.equal(report.gpu.limit,96*1048576);
    const image=await sharp({create:{width:128,height:128,channels:3,background:'red'}}).png().toBuffer();
    const doc=new Document();
    for(let i=0;i<13;i++)doc.createTexture().setMimeType('image/png').setImage(image);
    await textureBudget(doc.getRoot(),{quest:true,textureBudget:1},report);
    assert.equal(report.gpu.overBudget,true);
    assert.match(report.warnings[0],/target exceeded/);
    await assert.rejects(textureBudget(root,{quest:true,textureBudget:0},report),/1–2048/);
    await assert.rejects(textureBudget(root,{textureBudget:32},report),/--quest/);
});
