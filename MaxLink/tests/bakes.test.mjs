import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import validator from 'gltf-validator';
import sharp from 'sharp';
import {NodeIO,Document} from '@gltf-transform/core';
import {ALL_EXTENSIONS,KHRTextureTransform,KHRMaterialsClearcoat} from '@gltf-transform/extensions';
import {processScene} from '../process.mjs';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'maxlink-surfaces-'));
after(()=>fs.rmSync(dir,{recursive:true,force:true}));
const file=name=>path.join(dir,name);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
const png=values=>sharp(Buffer.from(values),{raw:{width:1,height:1,channels:3}}).png().toBuffer();
const pixels=tex=>sharp(tex.getImage()).raw().toBuffer();
const row={node:'East',material:'Oak',maps:{baseColor:'color.png',glossiness:'gloss.png'},metalness:.24};
const square=[0,0,1,0,1,1,0,1];

test('Blueprint bakes share the same UV atlas and leave unbaked surfaces neutral',async()=>{
    const asset=name=>fs.readFileSync(new URL('../blueprint/'+name,import.meta.url));
    const {size,vertices}=JSON.parse(asset('model.json')).bakedLight;
    assert.equal(asset('light-uv.bin').length,vertices*8);
    for(const [file,level] of [['light.png',2.5],['evening.webp',5]]){
        const map=sharp(asset(file));
        const {width,height}=await map.metadata();
        assert.deepEqual([width,height],[size,size]);
        // The shared-material fallback samples (.999,.999) with bilinear filtering.
        const corner=Math.floor(.999*size-.5);
        const values=await map.extract({left:corner,top:corner,width:2,height:2}).raw().toBuffer();
        for(const v of values)assert.ok(Math.abs(v*level/255-1)<.025,file);
    }
});
async function fixture(name,uv=square,mode='OPAQUE',indices=[0,1,2,0,2,3]){
    const doc=new Document(),buf=doc.createBuffer(),scene=doc.createScene();
    const attr=(type,list)=>doc.createAccessor().setBuffer(buf).setType(type).setArray(Float32Array.from(list));
    const tex=doc.createTexture().setImage(await png([9,10,11])).setMimeType('image/png');
    const mat=doc.createMaterial('Oak').setAlphaMode(mode).setBaseColorTexture(tex).setBaseColorFactor([.7,.3,.2,1])
        .setExtension('KHR_materials_clearcoat',doc.createExtension(KHRMaterialsClearcoat).createClearcoat().setClearcoatFactor(.35));
    mat.getBaseColorTextureInfo().setExtension('KHR_texture_transform',
        doc.createExtension(KHRTextureTransform).createTransform().setScale([2,3]));
    const p=doc.createPrimitive().setMaterial(mat)
        .setAttribute('POSITION',attr('VEC3',[0,0,0,1,0,0,1,1,0,0,1,0]))
        .setIndices(doc.createAccessor().setBuffer(buf).setType('SCALAR').setArray(Uint16Array.from(indices)));
    if(uv)p.setAttribute('TEXCOORD_0',attr('VEC2',uv));
    const mesh=doc.createMesh('shared').addPrimitive(p);
    for(const label of ['East','West'])scene.addChild(doc.createNode(label).setMesh(mesh));
    const src=file(name+'.glb');
    fs.writeFileSync(src,await io.writeBinary(doc));
    return src;
}
function plan(name,targets=[row],extra={}){
    const path=file(name+'.json');
    fs.writeFileSync(path,JSON.stringify({version:1,targets,...extra}));
    return path;
}
const src=await fixture('panel');
const before=fs.readFileSync(src);
fs.writeFileSync(file('color.png'),await png([90,110,200]));
fs.writeFileSync(file('gloss.png'),await png([128,128,128]));
fs.writeFileSync(file('metal.png'),await png([80,80,80]));
const check=(source,manifest)=>processScene(source,undefined,{checkBakes:manifest});

test('dry run checks exact names and a shared edge without reading images',async()=>{
    const targets=[{...row,maps:{baseColor:'future.png'}},{...row,node:'missing'}];
    const result=await check(src,plan('future',targets));
    assert.deepEqual(result.ready,[targets[0]]);
    assert.match(result.skipped[0].reason,/unique/);
    assert.equal((await check(src,plan('dup',[row,row]))).ready.length,0);
    assert.equal((await check(src,plan('wrong',[{...row,material:'Other'}]))).ready.length,0);
    assert.deepEqual(before,fs.readFileSync(src));
});

test('preflight excludes invalid UV charts, repeated triangles and glass',async()=>{
    for(const [label,uv,mode,index,reason] of [
        ['none',null,'OPAQUE',undefined,/missing UV/],
        ['tile',[0,0,2,0,1,1,0,1],'OPAQUE',undefined,/single/],
        ['flat',[0,0,1,0,.5,0,0,1],'OPAQUE',undefined,/collapsed/],
        ['overlap',square,'OPAQUE',[0,1,2,2,1,0],/overlapping/],
        ['cross',[0,0,1,0,1,1,.75,.25],'OPAQUE',undefined,/overlapping/],
        ['glass',square,'BLEND',undefined,/opaque/]]){
        const result=await check(await fixture(label,uv,mode,index),plan(label));
        assert.equal(result.ready.length,0);
        assert.match(result.skipped[0].reason,reason);
    }
});

test('reconnects color and gloss per instance, preserving clearcoat, other transforms and dynamic lighting',async()=>{
    const {sourceHash}=await check(src,plan('valid'));
    const out=file('baked.glb');
    const stats=await processScene(src,out,{surfaceBakes:plan('linked',[row],{sourceHash})});
    assert.equal(stats.surfaceBakes.length,1);
    assert.doesNotMatch(JSON.stringify(stats),/\.png/);
    const bytes=fs.readFileSync(out);
    const issues=(await validator.validateBytes(new Uint8Array(bytes))).issues;
    assert.equal(issues.numErrors,0,JSON.stringify(issues.messages));
    const root=(await io.readBinary(bytes)).getRoot();
    const mat=name=>root.listNodes().find(n=>n.getName()===name).getMesh().listPrimitives()[0].getMaterial();
    const a=mat('East'),b=mat('West');
    assert.equal(a.getExtension('KHR_materials_unlit'),null);
    assert.equal(a.getExtension('KHR_materials_clearcoat').getClearcoatFactor(),.35);
    assert.equal(a.getBaseColorTextureInfo().getExtension('KHR_texture_transform'),null);
    assert.deepEqual([...await pixels(a.getBaseColorTexture())],[90,110,200]);
    assert.deepEqual([...await pixels(a.getMetallicRoughnessTexture())],[255,127,255]);
    assert.equal(a.getMetallicFactor(),.24);
    assert.equal(a.getRoughnessFactor(),1);
    assert.equal(b.getMetallicRoughnessTexture(),null);
    assert.deepEqual(b.getBaseColorTextureInfo().getExtension('KHR_texture_transform').getScale(),[2,3]);
    assert.deepEqual([...await pixels(b.getBaseColorTexture())],[9,10,11]);
    assert.deepEqual(before,fs.readFileSync(src));
});
test('linearizes data before gloss inversion and packs both mapped channels',async()=>{
    const out=file('linear.glb');
    const target={...row,maps:{glossiness:'gloss.png',metalness:'metal.png'},dataEncoding:'srgb'};
    await processScene(src,out,{surfaceBakes:plan('linear',[target])});
    const mat=(await io.readBinary(fs.readFileSync(out))).getRoot().listMaterials().find(m=>m.getName().includes('East'));
    assert.deepEqual([...await pixels(mat.getMetallicRoughnessTexture())],[255,200,20]);
    assert.equal(mat.getMetallicFactor(),1);
});
test('stale plans, incorrect images and partial failures never write an output',async()=>{
    const out=file('rejected.glb');
    for(const [manifest,reason] of [
        [plan('stale',[row],{sourceHash:'old'}),/different GLB/],
        [plan('size',[{...row,size:512}]),/square PNG/],
        [plan('path',[{...row,maps:{baseColor:'../private.png'}}]),/local PNG/],
        [plan('missing',[row,{...row,node:'West',maps:{baseColor:'missing.png'}}]),/missing/]]){
        await assert.rejects(processScene(src,out,{surfaceBakes:manifest}),reason);
        assert(!fs.existsSync(out));
    }
});
