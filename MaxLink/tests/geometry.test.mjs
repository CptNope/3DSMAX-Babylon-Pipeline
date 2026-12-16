import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {NodeIO} from '@gltf-transform/core';
import validator from 'gltf-validator';
import {processScene} from '../process.mjs';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'maxlink-geometry-'));
after(()=>fs.rmSync(dir,{recursive:true,force:true}));
const file=name=>path.join(dir,name+'.glb');
const source=file('input'),io=new NodeIO();
execFileSync(process.env.PYTHON||'python',['-B','-c',
    'import example,sys;example.make(sys.argv[1],dense=True)',source]);
const original=fs.readFileSync(source);
async function run(name,src,opts){
    const dst=file(name),report=await processScene(src,dst,opts);
    const bytes=fs.readFileSync(dst),issues=(await validator.validateBytes(new Uint8Array(bytes))).issues;
    assert.equal(issues.numErrors,0,JSON.stringify(issues.messages.slice(0,3)));
    const root=(await io.readBinary(bytes)).getRoot();
    return {root,report};
}
function count(n){
    return n.getMesh().listPrimitives().reduce((s,p)=>s+(p.getIndices()||p.getAttribute('POSITION')).getCount()/3,0);
}
test('desktop preserves all close triangles and generates valid reusable distance levels',async()=>{
    const {root,report}=await run('desktop',source,{lod:true});
    assert.equal(report.geometry.near,report.before.triangles);
    assert.equal(report.geometry.levels,60);
    assert(report.geometry.repeatedPlacements>50);
    assert(report.geometry.far<report.geometry.near);
    const trees=root.listNodes().filter(n=>n.getName().startsWith('Crown'));
    assert.equal(trees.filter(n=>n.getExtras().maxLinkDetail.indices).length,1);
    for(const n of trees){
        const d=n.getExtras().maxLinkDetail;
        assert.equal(d.base,count(n));
        if(d.indices){
            const buf=Buffer.from(d.indices,'base64');
            assert.equal(buf.length,d.far*3*d.indexBytes);
            for(let i=0;i<buf.length;i+=d.indexBytes)
                assert(buf.readUIntLE(i,d.indexBytes)<n.getMesh().listPrimitives()[0].getAttribute('POSITION').getCount());
        }
    }
    assert.deepEqual(fs.readFileSync(source),original);
});
test('Quest reduces foliage while preserving placement, names and architecture',async()=>{
    const prior=(await io.readBinary(original)).getRoot().listNodes();
    const {root,report}=await run('quest',source,{lod:true,quest:true});
    assert.equal(report.geometry.reduced,60);
    assert(report.geometry.far<report.geometry.near&&report.geometry.near<report.before.triangles);
    assert.equal(report.geometry.near,report.after.triangles);
    for(const [i,n] of root.listNodes().entries()){
        assert.equal(n.getName(),prior[i].getName());
        assert.deepEqual(n.getTranslation(),prior[i].getTranslation());
        if(!n.getName().startsWith('Crown'))assert.equal(count(n),count(prior[i]));
    }
    const again=await run('again',file('quest'),{lod:true,quest:true});
    assert.equal(again.report.geometry.near,report.geometry.near);
});
test('protects shared floors, glazing, unmarked and small meshes, and only culls opt-in detail',async()=>{
    const doc=await io.readBinary(original),nodes=doc.getRoot().listNodes();
    const trees=nodes.filter(n=>n.getName().startsWith('Crown'));
    const [a,b,c]=[...new Set(trees.map(n=>n.getMesh()))];
    const floor=trees.find(n=>n.getMesh()===a);
    floor.setName('Walkable_Start_Crown');
    for(const n of trees.filter(n=>n.getMesh()===b))n.setName('Chair '+n.getName());
    for(const n of trees.filter(n=>n.getMesh()===c))n.setName('Detail_'+n.getName());
    const glass=doc.createMaterial('Glass').setAlphaMode('BLEND');
    for(const label of ['Keep_Sofa','LOD_Stair','Thing','Chair_Window','Chair_Transparent']){
        const p=a.listPrimitives()[0].clone();
        if(label==='Chair_Transparent')p.setMaterial(glass);
        doc.getRoot().listScenes()[0].addChild(doc.createNode(label).setMesh(doc.createMesh().addPrimitive(p)));
    }
    const src=file('mixed');
    fs.writeFileSync(src,await io.writeBinary(doc));
    const {root,report}=await run('safe',src,{quest:true,lod:true});
    const out=root.listNodes();
    assert(report.geometry.cullable>0);
    assert(out.some(n=>n.getName().startsWith('Chair ')&&count(n)<528));
    for(const n of out){
        const d=n.getExtras().maxLinkDetail;
        assert.equal(d.hide,n.getName().startsWith('Detail_Crown'));
        if(/^(Walkable_Start_Crown|Keep_|Thing|LOD_Stair|Chair_|Crown)/.test(n.getName())){
            assert.equal(count(n),528);
            assert.equal(d.far,d.base);
        }
    }
});
test('standard processing stays lossless and adds no detail metadata',async()=>{
    const {root,report}=await run('plain',source,{quest:true});
    assert.equal(report.before.triangles,report.after.triangles);
    assert(!report.geometry);
    assert(root.listNodes().every(n=>!n.getExtras().maxLinkDetail));
});
