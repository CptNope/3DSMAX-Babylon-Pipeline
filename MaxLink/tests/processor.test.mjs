import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import validator from 'gltf-validator';
import {NodeIO,Document} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {processScene} from '../process.mjs';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'maxlink-processor-'));
after(()=>fs.rmSync(dir,{recursive:true,force:true}));
const file=name=>path.join(dir,name);
const save=(name,data)=>{fs.writeFileSync(file(name),JSON.stringify(data));return file(name);};
const sample=file('input.glb');
execFileSync(process.env.PYTHON||'python',['-B','-c','import example,sys;example.make(sys.argv[1])',sample]);
const original=fs.readFileSync(sample);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
async function checked(filename){
    const bytes=fs.readFileSync(filename);
    const report=await validator.validateBytes(new Uint8Array(bytes));
    assert.equal(report.issues.numErrors,0,JSON.stringify(report.issues.messages.slice(0,4)));
    return io.readBinary(bytes);
}

test('weld reduces stored positions, preserves placed triangles and avoids source changes',async()=>{
    const dest=file('compact.glb');
    const {before,after}=await processScene(sample,dest);
    assert.ok(after.positionRows<before.positionRows);
    assert.equal(after.triangles,before.triangles);
    assert.ok(after.bytes<before.bytes);
    assert.deepEqual(original,fs.readFileSync(sample));
    const model=await checked(dest);
    assert.ok(model.getRoot().listNodes().some(n=>n.getName().startsWith("Walkable_Start")));
    await assert.rejects(processScene(sample,dest),/Existing files/);
    await assert.rejects(processScene(sample,sample),/Existing files/);
});

test('map glossiness and roughness with exact material identity and skip ambiguous names',async()=>{
    const dest=file('pbr.glb');
    const oak={name:'OAK',linearRGB:[.5,.2,.3],glossiness:.8,metalness:.25,useRoughness:false};
    const materials=save('source.json',[oak,{...oak,name:'clay',useRoughness:true},
        {...oak,name:'pool'},{...oak,name:'pool'},{...oak,name:'glass'}]);
    const report=await processScene(sample,dest,{materials});
    assert.equal(report.converted,2);
    assert.equal(report.warnings.length,3);
    const doc=await checked(dest);
    const mat=name=>doc.getRoot().listMaterials().find(m=>m.getName()===name);
    assert.deepEqual(mat('oak').getBaseColorFactor(),[.5,.2,.3,1]);
    assert.equal(mat('oak').getMetallicFactor(),.25);
    assert.ok(Math.abs(mat('oak').getRoughnessFactor()-.2)<1e-6);
    assert.equal(mat('clay').getRoughnessFactor(),.8);
    assert.equal(mat('glass').getAlphaMode(),'BLEND');
});

test('bake has spatial variation and leaves transparent glass alone',async()=>{
    const dest=file('sky.glb');
    const report=await processScene(sample,dest,{sky:true});
    assert.ok(report.skyVertices>0);
    const root=(await checked(dest)).getRoot();
    const colors=new Set();
    for(const n of root.listNodes()){
        for(const p of n.getMesh().listPrimitives()){
            const a=p.getAttribute('COLOR_0');
            if(p.getMaterial().getName()==='glass')assert.equal(a,null);
            else for(let i=0;i<a.getCount();i++)colors.add(a.getElement(i,[])[0]);
        }
    }
    assert.ok(colors.size>3);
});

test('complete maps bind only the named instance, require UVs and remain unlit',async()=>{
    const doc=new Document(),buf=doc.createBuffer(),scene=doc.createScene();
    const data=(type,list)=>doc.createAccessor().setBuffer(buf).setType(type).setArray(Float32Array.from(list));
    const p=doc.createPrimitive().setMaterial(doc.createMaterial('Oak'))
        .setAttribute('POSITION',data('VEC3',[0,0,0,1,0,0,0,1,0]))
        .setAttribute('TEXCOORD_0',data('VEC2',[0,0,1,0,0,1]));
    const mesh=doc.createMesh('Panel').addPrimitive(p);
    for(const name of ['East','West'])scene.addChild(doc.createNode(name).setMesh(mesh));
    const src=file('uv.glb'),dest=file('lit.glb');
    fs.writeFileSync(src,await io.writeBinary(doc));
    fs.writeFileSync(file('light.png'),Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a2kAAAAASUVORK5CYII=','base64'));
    const target={node:'East',file:'light.png'};
    const bakes=save('bakes.json',[{...target,uv:1}]);
    await assert.rejects(processScene(src,dest,{bakes}),/TEXCOORD_1/);
    assert.ok(!fs.existsSync(dest));
    save('bakes.json',[target]);
    const report=await processScene(src,dest,{bakes});
    assert.equal(report.completeMaps,1);
    const result=await checked(dest);
    for(const n of result.getRoot().listNodes()){
        const mat=n.getMesh().listPrimitives()[0].getMaterial();
        assert.equal(!!mat.getExtension('KHR_materials_unlit'),n.getName()==='East');
        assert.equal(!!mat.getBaseColorTexture(),n.getName()==='East');
    }
});
