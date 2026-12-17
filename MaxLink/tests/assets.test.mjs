import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {Document,NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {Matrix4,Box3,Vector3} from 'three';
import validator from 'gltf-validator';
import {processScene} from '../process.mjs';
import {starter} from '../starter-assets.mjs';
import assetRules from '../site/asset-rules.js';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'maxlink-assets-'));
after(()=>fs.rmSync(dir,{recursive:true,force:true}));
const file=name=>path.join(dir,name);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
const input=file('source.glb');
const make=()=>{
    const doc=new Document();doc.createBuffer();
    doc.createScene();
    return doc;
};
const scene=doc=>doc.getRoot().listScenes()[0];
const node=(doc,name)=>doc.getRoot().listNodes().find(n=>n.getName()===name);
const src=make(),tree=starter(src,'cypress'),chair=starter(src,'armchair');
chair.setExtras({unused:'stale geometry'});
chair.listPrimitives()[0].getMaterial().setName('Removed upholstery');
for(let i=0;i<3;i++)scene(src).addChild(src.createNode('Tree '+i).setMesh(tree).setTranslation([i*6,1,-3])
    .setRotation([0,Math.sin(i),0,Math.cos(i)]).setScale([.7,1.3,.9]));
const parent=src.createNode('Group').setRotation([-Math.SQRT1_2,0,0,Math.SQRT1_2]).setTranslation([3,5,7]);
parent.addChild(src.createNode('Chair').setMesh(chair).setTranslation([0,2,3]));
scene(src).addChild(parent);
const original=await io.writeBinary(src);
fs.writeFileSync(input,original);
function bounds(n){
    const matrix=new Matrix4().fromArray(n.getWorldMatrix()),box=new Box3(),pt=new Vector3();
    for(const part of n.getMesh().listPrimitives()){
        const a=part.getAttribute('POSITION');
        for(let i=0;i<a.getCount();i++)box.expandByPoint(pt.fromArray(a.getElement(i,[])).applyMatrix4(matrix));
    }
    return box;
}
async function run(id,rules,opts={}){
    const assets=file(id+'.json'),dest=file(id+'.glb');
    fs.writeFileSync(assets,JSON.stringify({version:1,rules,substitutions:opts.substitutions}));
    const report=await processScene(input,dest,{assets,...opts});
    const bytes=fs.readFileSync(dest);
    const result=await validator.validateBytes(bytes);
    assert.equal(result.issues.numErrors,0,JSON.stringify(result.issues.messages.slice(0,2)));
    assert.deepEqual(fs.readFileSync(input),Buffer.from(original));
    return {doc:await io.readBinary(bytes),report,bytes};
}
test('all detailed presets export with embedded maps and grounded transforms',async()=>{
    const rules=Object.keys(assetRules.detailed).map((preset,i)=>({preset,node:'Detail '+i,at:[3*i,1,0]}));
    const {doc,report}=await run('collection',rules);
    assert.equal(report.assets.placed,10);
    for(const rule of rules)assert.ok(Math.abs(bounds(node(doc,rule.node)).min.y-1)<.001,rule.preset);
    assert.ok(doc.getRoot().listTextures().some(t=>t.getImage()?.length));
});
test('prefix rules use boundaries and specificity and give individual assignments priority',async()=>{
    const substitutions=[{prefix:'Tree',preset:'shrub'},{prefix:'Tree 1',preset:'bench'},{prefix:'Chair',preset:'armchair'}];
    assert.equal(assetRules.match('Chairlift',substitutions),null);
    assert.equal(assetRules.match('Chair_Door',substitutions),null);
    assert.equal(assetRules.match('CHAIR02',substitutions).preset,'armchair');
    const {report}=await run('automatic',[{node:'Tree 0',preset:'armchair'}],{substitutions});
    assert.deepEqual(Object.fromEntries(report.assets.items.map(r=>[r.node,r.asset])),
        {'Tree 0':'armchair','Tree 1':'bench','Tree 2':'shrub',Chair:'armchair'});
    await assert.rejects(run('duplicate-prefix',[],{substitutions:[...substitutions,{prefix:'tree',preset:'bench'}]}),/prefix/);
});
test('replaces selected instances, matches base and height, retains unaffected source, prunes detached objects',async()=>{
    const rules=[{node:'Tree 0',preset:'shrub'},{node:'Tree 1',preset:'shrub'},
        {node:'Chair',preset:'bench',yaw:90},{node:'Tree new',preset:'cypress',at:[8,2,3],scale:.8}];
    const {doc,report,bytes}=await run('garden',rules);
    assert.equal(report.assets.replaced,3);
    assert.equal(report.assets.placed,1);
    assert.equal(report.assets.uniqueMeshes,3);
    assert.equal(node(doc,'Tree 0').getMesh(),node(doc,'Tree 1').getMesh());
    assert.notEqual(node(doc,'Tree 0').getMesh(),node(doc,'Tree 2').getMesh());
    assert.equal(node(doc,'Chair').getParentNode().getName(),'Group');
    for(const name of ['Tree 0','Tree 1','Chair']){
        const a=bounds(node(src,name)),b=bounds(node(doc,name));
        assert.ok(Math.abs(a.min.y-b.min.y)<.00001&&Math.abs(a.max.y-b.max.y)<.00001);
    }
    assert.ok(Math.abs(bounds(node(doc,'Tree new')).min.y-2)<.00001);
    assert.ok(!bytes.includes('Removed upholstery')&&!bytes.includes('stale geometry'));
    assert.equal(report.after.triangles,report.before.triangles-report.assets.removedTriangles+report.assets.addedTriangles);
});
test('a nested multi-part local GLB preserves textures but drops helper labels and proprietary extras',async()=>{
    const asset=make();
    const group=asset.createNode('Hidden local label').setScale([2,2,2]);
    const bench=starter(asset,'bench');
    const part=bench.listPrimitives()[0];
    const texture=asset.createTexture('Private image').setMimeType('image/png')
        .setImage(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a2kAAAAASUVORK5CYII=','base64'));
    part.setAttribute('TEXCOORD_0',asset.createAccessor().setType('VEC2').setBuffer(asset.getRoot().listBuffers()[0])
        .setArray(new Float32Array(part.getAttribute('POSITION').getCount()*2)));
    part.getMaterial().setBaseColorTexture(texture).setName('Private fabric').setExtras({private:'do not copy'});
    for(const x of [-2,2])group.addChild(asset.createNode().setTranslation([x,0,0]).setMesh(bench));
    scene(asset).addChild(group);
    await io.write(file('client-project.glb'),asset);
    const {doc,bytes,report}=await run('local',[{node:'Chair',file:'client-project.glb',fit:'bounds'}]);
    const a=bounds(node(src,'Chair')),b=bounds(node(doc,'Chair'));
    assert.ok(a.min.distanceTo(b.min)<.0001&&a.max.distanceTo(b.max)<.0001);
    assert.equal(node(doc,'Chair').getMesh().listPrimitives().length,2);
    assert.equal(doc.getRoot().listTextures().length,1);
    for(const label of ['Hidden local label','Private fabric','client-project','do not copy','Private image'])
        assert(!bytes.includes(label)&&!JSON.stringify(report).includes(label));
});
test('a lightweight local proxy reduces placed triangles and geometry memory',async()=>{
    const proxy=make(),buffer=proxy.getRoot().listBuffers()[0];
    const positions=new Float32Array([0,2,0, -1,0,-1, 1,0,-1, 0,0,1]);
    const indices=new Uint16Array([0,2,1,0,3,2,0,1,3,1,2,3]);
    const point=proxy.createAccessor().setType('VEC3').setBuffer(buffer).setArray(positions);
    const faces=proxy.createAccessor().setType('SCALAR').setBuffer(buffer).setArray(indices);
    const mesh=proxy.createMesh().addPrimitive(proxy.createPrimitive().setAttribute('POSITION',point).setIndices(faces));
    scene(proxy).addChild(proxy.createNode().setMesh(mesh));
    await io.write(file('proxy.glb'),proxy);
    const {report:baseline}=await run('base',[]);
    const {report}=await run('lighter',[0,1,2].map(i=>({node:'Tree '+i,file:'proxy.glb'})));
    assert.equal(report.assets.addedTriangles,12);
    assert.equal(report.assets.removedTriangles,9096);
    assert.equal(report.assets.uniqueMeshes,1);
    assert(report.gpu.geometry<baseline.gpu.geometry);
    assert(report.after.bytes<baseline.after.bytes);
});
test('planting survives sky, adaptive detail and Quest processing',async()=>{
    const {doc,report}=await run('quest',[{node:'Bench 1',preset:'bench',at:[1,0,2]},
        {node:'Bench 2',preset:'bench',at:[2,0,4],yaw:30}],{sky:true,lod:true,quest:true});
    assert(report.skyVertices>0);
    assert(report.gpu.quest);
    assert.equal(report.assets.uniqueMeshes,1);
    assert(node(doc,'Bench 1').getExtras().maxLinkDetail);
    const color=node(doc,'Bench 1').getMesh().listPrimitives()[0].getAttribute('COLOR_0').getElement(0,[]);
    assert(color[0]>color[2]&&color[3]===1);
});
test('invalid rules cannot read adjacent directories, collide with a node or replace the source',async()=>{
    for(const [key,rules] of Object.entries({
        traversal:[{node:'Chair',file:'../other.glb'}],
        conflict:[{node:'Chair',at:[0,1,2],preset:'shrub'}],
        duplicate:[{node:'Chair',preset:'bench'},{node:'Chair',preset:'bench'}],
        bad:[{node:'Chair',preset:'unknown'}],
        mismatch:[{node:'Chair',file:'source.glb',sha256:'incorrect'}],
        dimension:[{node:'Chair',preset:'shrub',scale:-.5}]
    })){
        await assert.rejects(run(key,rules));
        assert(!fs.existsSync(file(key+'.glb')));
    }
    const {report}=await run('skip',[{node:'Removed',preset:'cypress'}]);
    assert.equal(report.assets.replaced,0);
    assert.match(report.warnings[0],/no unique/);
});
