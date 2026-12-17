// Run against a built Blueprint tour. Test the exported triangles, independently
// of which material the browser happens to show at a single camera position.
import fs from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {NodeIO,Logger} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {Ray,Vector3 as V} from 'three';

const file=name=>join(process.argv[2],name);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).setLogger(new Logger(Logger.Verbosity.WARN));
const root=(await io.read(file('scene.glb'))).getRoot();
const data=JSON.parse(fs.readFileSync(file('model.json')));
const nodes=root.listNodes(),inch=.0254;
const mesh=name=>nodes.find(n=>n.getName()===name).getMesh().listPrimitives()[0];
const materials=['Terracotta pavers','Broom finish concrete','Warm quartz'];
const baked=data.bakedLight.receivers.map(r=>r.name);
for(const label of ['Joinery siding','Joinery plaster','Floor • Veranda floor','Steps floor',
 'Floor • Veranda brick','Steps brick','Joinery brick'])assert.ok(baked.includes(label),label);
assert.equal(fs.statSync(file('light-uv.bin')).size,data.bakedLight.vertices*8);
const beams=nodes.filter(n=>n.getMesh()&&/^(Floor • (Walk|Veranda)|Steps )/.test(n.getName()));
function under(x,y){
 const r=new Ray(new V(x*inch,0,-y*inch),new V(0,-1,0));
 const hits=[];
 for(const n of beams){
  const p=n.getMesh().listPrimitives()[0],pos=p.getAttribute('POSITION').getArray(),idx=p.getIndices().getArray();
  const pt=i=>new V().fromArray(pos,3*idx[i]);
  for(let i=0;i<idx.length;i+=3){
   if(r.intersectTriangle(pt(i),pt(i+1),pt(i+2),true,new V()))hits.push(p.getMaterial().getName());
  }
 }
 return [...new Set(hits)];
}
for(const [x,y] of [[0,-125],[0,-145],[145,-145],[340,-133],[342,3],[342,410],[250,337],[413,112]])
 assert.deepEqual(under(x,y),[materials[0]],'Brick walk '+[x,y]);
assert.deepEqual(under(-2,-191),[],'Grass south of walk');
assert.deepEqual(under(29,830),[materials[1]],'Garage walk');
const deck=nodes.find(n=>n.getMesh()?.getName()===materials[2]).getMesh().listPrimitives()[0];
const pos=deck.getAttribute('POSITION').getArray();
// In Max the back edge runs from (126.2,269.8) to (171.8,224.2).
// The narrow backsplash above it terminates at (171.963,224.19).
for(let i=0;i<pos.length;i+=3){
 const limit=pos[i+1]/inch<35.99?396:396.153;
 assert.ok((pos[i]-pos[i+2])/inch<=limit+.001,'Counter extends through diagonal wall');
}
const glass=mesh('Joinery glass').getAttribute('POSITION').getArray();
for(const [x,y,sign] of [[207.44,34.273,1],[207.44,101.7,-1]]){
 const out=[];
 for(let i=0;i<glass.length;i+=3){
  const dx=glass[i]/inch-x,dy=-glass[i+2]/inch-y;
  if(Math.abs(dx)<10&&Math.abs(dy)<10&&glass[i+1]<2.4)out.push((dx-sign*dy)/Math.SQRT2);
 }
 assert.equal(out.length,24,'Bay pane');
 assert.ok(Math.max(...out)-Math.min(...out)<.3,'Glass boxed across the bay');
}
console.log('PASS · counter clearance, bay glass, brick walk, grass, concrete and lighting coverage');
