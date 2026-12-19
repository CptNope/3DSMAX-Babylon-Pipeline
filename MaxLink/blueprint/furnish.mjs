/** Build the public furnishing layer, without needing the private Max scene.
 * Placement units are inches, as in rebuild.mjs. Positive yaw turns +Z toward +X. */
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {NodeIO, Logger} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {copyToDocument, prune, transformPrimitive} from '@gltf-transform/functions';
import {Matrix4,Quaternion,Vector3} from 'three';
import {grade} from './grounds.mjs';
import {collection} from './collection.mjs';
import {translateHouse} from './translation.mjs';
import {fitClapboard,revealJambs,blendClapboard} from './clapboard.mjs';
import {fitGarage} from './roof.mjs';
import {exterior,paving} from './exterior.mjs';
import {finishing} from './finishing.mjs';
import {surfaces} from './surfaces.mjs';
import {probes} from './probes.mjs';
import {detail} from './details.mjs';
import validator from 'gltf-validator';

const folder=process.argv[2],file=n=>join(folder,n);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).setLogger(new Logger(Logger.Verbosity.WARN));
const doc=await io.read(file('scene.glb')),root=doc.getRoot(),scene=root.listScenes()[0];
const data=JSON.parse(fs.readFileSync(file('model.json')));
const objects=new Map(data.objects.map(o=>[o.label,o]));
const catalog=JSON.parse(fs.readFileSync(new URL('props/catalog.json',import.meta.url)));
const hash=b=>createHash('sha256').update(b).digest('hex');
const buffer=root.listBuffers()[0];
const receivers=d=>data.bakedLight.receivers.map(({name,count})=>{
 const node=d.getRoot().listNodes().find(n=>n.getName()===name);
 const p=node.getMesh().listPrimitives()[0];
 if(p.getAttribute('POSITION').getCount()!==count)throw Error('Receiver size '+name);
 return [node.getWorldMatrix(),...[p.getIndices(),p.getAttribute('POSITION'),p.getAttribute('NORMAL')]
   .map(a=>hash(a.getArray()))];
});
const placed=new Set();
const assemblies=new Map(),libraryOnly=new Map();
const {throws,ceramics,fitHardware}=await detail(doc,objects,placed);
exterior(doc);
const surface=name=>root.listNodes().find(n=>n.getName()===name).getMesh().listPrimitives()[0];
const shell=surface('Shell siding');
const seams=fitClapboard(shell,surface('Joinery siding'));
revealJambs(shell,surface('Joinery trim'));
fitGarage(doc);
await paving(doc);
const before=JSON.stringify(receivers(doc));
data.objects=[...objects.values()];
const props=root.listNodes().filter(n=>n.getName()==='Prop');
for(const [id,{name,sha256,placements}] of Object.entries(catalog)){
 if(!/^[a-z0-9]+$/.test(id))throw Error('Invalid prop key');
 const stock=['books','vase'].includes(id);
 const path=stock?file('vendor/'+id+'.glb'):fileURLToPath(new URL('props/'+id+'.glb',import.meta.url));
 const bytes=fs.readFileSync(path);
 if(hash(bytes)!==sha256||fs.lstatSync(path).isSymbolicLink())throw Error('Unapproved prop '+id);
 const src=await io.readBinary(bytes),[mesh]=src.getRoot().listMeshes();
 // The guest reading lights and the entry lanterns have custom scene geometry.
 // Retain the original approved asset exclusively for the library download.
 if(id==='swing'||id==='lantern'){
  libraryOnly.set(id,{src,mesh});
  continue;
 }
 const imported=copyToDocument(doc,src,[mesh]).get(mesh).setName(name);
 const primitives=imported.listPrimitives();
 // Standardise the mounting axis for both the scene and library.
 if(id==='spot')transformPrimitive(primitives[0],new Matrix4().makeRotationX(Math.PI).toArray());
 if(id==='wc')transformPrimitive(primitives[0],new Matrix4().makeRotationY(-Math.PI/2).toArray());
 // Keep the pleated paper shade low and broad. Extend its thin cord
 // to the ceiling instead of stretching the entire lamp vertically.
 if(id==='pendant'){
  const p=primitives[0].getAttribute('POSITION'),a=p.getArray();
  const bottom=p.getMin([])[1],span=p.getMax([])[1]-bottom;
  for(let i=1;i<a.length;i+=3){
   const y=(a[i]-bottom)/span;
   a[i]=bottom+span*(y<.70?y*.51:.357+(y-.70)*.643/.30);
  }
  primitives[0].getMaterial().setEmissiveTexture(primitives[0].getMaterial().getBaseColorTexture())
    .setEmissiveFactor([.24,.17,.08]);
 }
 const positions=primitives.map(p=>p.getAttribute('POSITION'));
 const lo=[0,1,2].map(i=>Math.min(...positions.map(a=>a.getMin([])[i])));
 const hi=[0,1,2].map(i=>Math.max(...positions.map(a=>a.getMax([])[i])));
 // One node per material lets users replace an individual finish.
 const parts=primitives.map((p,i)=>{
  p.getMaterial().setName(name+(primitives.length>1?' '+(i+1):''));
  if(!i)return imported;
  imported.removePrimitive(p);
  return doc.createMesh(name).addPrimitive(p);
 });
 const mat=primitives[0].getMaterial();
 if(id==='sconce'||id==='schoolhouse')mat.setEmissiveTexture(mat.getBaseColorTexture()).setEmissiveFactor([.15,.14,.12]);
 // The hardware and appliance faces are modeled in metres about the same base pivot.
 // Keep one assembly for both the editable scene and library exports.
 const fitted=id==='suv'||id==='range'||id==='fridge'||id==='towel'||id==='dresser';
 if(fitted){
  const [,,,,w,d,h]=placements[0];
  const t=new Matrix4().makeScale(...[w,h,d].map((s,i)=>s*.0254/(hi[i]-lo[i])))
   .multiply(new Matrix4().makeTranslation(-(lo[0]+hi[0])/2,-lo[1],-(lo[2]+hi[2])/2));
  transformPrimitive(primitives[0],t.toArray());
  parts.push(...fitHardware(id,primitives[0],placements[0]));
  assemblies.set(id,parts);
 }
 for(const [label,east,north,base,width,depth,height,angle] of placements){
  if(id==='guest'&&label==='Bedroom 2 Bed')continue;
  if(placed.has(label)&&(id==='porchlight'||label==='Main bath Towel'||label==='Main bath Shower fittings'))continue;
  const row=objects.get(label);
  if(!row||placed.has(label))throw Error('Invalid replacement '+label);
  const a=angle*Math.PI/180;
  const scale=[width,height,depth].map((s,i)=>s*.0254/(hi[i]-lo[i]));
  const cx=(lo[0]+hi[0])*scale[0]/2,cz=(lo[2]+hi[2])*scale[2]/2;
  // The SUV is parked nose-in, parallel to the sloping apron.
  const tilt=id==='suv'?Math.atan(grade):0;
  const rotation=new Quaternion().setFromAxisAngle(new Vector3(0,0,1),tilt)
    .multiply(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),a));
  const origin=new Vector3(-cx,-lo[1]*scale[1],-cz).applyQuaternion(rotation)
    .add(new Vector3(east*.0254,base*.0254,-north*.0254));
  // Reuse base nodes when replacing a model that was already editable.
  // A replacement can have a different number of finishes.
  const slots=row.props.splice(0);
  function attach(mesh,size,at){
   let node=props[slots.shift()];
   if(!node){
    node=doc.createNode('Prop');scene.addChild(node);props.push(node);
   }
   node.setMesh(mesh).setScale(size).setRotation(rotation.toArray()).setTranslation(at.toArray());
   row.props.push(props.indexOf(node));
  }
  if(fitted){
   if([width,depth,height].some((size,i)=>size!==placements[0][4+i]))throw Error('Check fitted size '+id);
   for(const part of parts)attach(part,[1,1,1],new Vector3(east,base,-north).multiplyScalar(.0254));
  }else for(const part of parts)attach(part,scale,origin);
  if(id==='stoneware')for(const pot of ceramics)
   attach(pot,[1,1,1],new Vector3(east,base,-north).multiplyScalar(.0254));
  if(id==='sofa')attach(throws,[1,1,1],new Vector3(0,0,-.031).applyQuaternion(rotation)
    .add(new Vector3(east*.0254,base*.0254,-north*.0254)));
  for(const i of slots)props[i].dispose();
  placed.add(label);
 }
}
// Restore dense editor indices after retiring unused material slots.
const live=new Map(root.listNodes().filter(n=>n.getName()==='Prop').map((n,i)=>[n,i]));
const assigned=new Set();
for(const row of data.objects)row.props=row.props.map(i=>{
 const id=live.get(props[i]);
 if(id===undefined||assigned.has(id))throw Error('Invalid prop ownership '+row.label);
 assigned.add(id);
 return id;
});
if(assigned.size!==live.size)throw Error('Unowned prop');
// Repack the remaining pieces in their original order. Never leave invisible
// placeholder triangles in the collision mesh or the editor selection buffer.
for(const node of root.listNodes().filter(n=>n.getName().startsWith('Furniture '))){
 const key=node.getName().slice(10),p=node.getMesh().listPrimitives()[0];
 const count=p.getAttribute('POSITION').getCount(),remap=new Int32Array(count).fill(-1);
 let used=0;
 for(const row of data.objects)for(const part of row.parts){
  if(part[0]!==key||placed.has(row.label))continue;
  const [,start,end]=part;
  part[1]=used;
  for(let i=start;i<end;i++)remap[i]=used++;
  part[2]=used;
 }
 if(!used){node.dispose();continue;}
 for(const attr of p.listAttributes()){
  const old=attr.getArray(),s=attr.getElementSize(),next=new old.constructor(s*used);
  for(let i=0;i<count;i++)if(remap[i]>=0)next.set(old.subarray(s*i,s*i+s),s*remap[i]);
  attr.setArray(next);
 }
 const indices=p.getIndices(),old=indices.getArray(),next=[];
 for(let i=0;i<old.length;i+=3){
  const a=remap[old[i]],b=remap[old[i+1]],c=remap[old[i+2]];
  if((a<0)!==(b<0)||(a<0)!==(c<0))throw Error('Triangle crosses object boundary');
  if(a>=0)next.push(a,b,c);
 }
 indices.setArray(new old.constructor(next));
}
for(const label of placed)objects.get(label).parts=[];
for(const attr of root.listAccessors())attr.setBuffer(buffer);
root.setExtras({...root.getExtras(),assets:'Original generated furnishings and Poly Haven CC0 assets. See ../credits.txt.'});
await doc.transform(prune({keepAttributes:true}));
await translateHouse(doc,data);
await surfaces(doc);
await finishing(doc);
await collection(doc,io,folder,catalog,assemblies,libraryOnly);
await probes(doc,folder);
data.fixtureHash=hash(fs.readFileSync(file('fixtures.json')));
const bytes=await io.writeBinary(doc),check=await validator.validateBytes(bytes);
if(check.issues.numErrors)throw Error(JSON.stringify(check.issues.messages.filter(m=>m.severity===0).slice(0,4)));
const checked=await io.readBinary(bytes);
if(JSON.stringify(receivers(checked))!==before)throw Error('Baked geometry changed');
const atlas=JSON.parse(fs.readFileSync(new URL('atlas.json',import.meta.url)));
let cursor=0;
data.bakedLight.receivers=atlas.receivers.map(({name,start,count,positions,topology})=>{
 const nodes=checked.getRoot().listNodes().filter(n=>n.getName()===name);
 const node=nodes[0],parts=node?.getMesh()?.listPrimitives(),p=parts?.[0],a=p?.getAttribute('POSITION');
 if(nodes.length!==1||parts?.length!==1||a?.getCount()!==count||cursor!==start||
    node.getWorldMatrix().some((v,i)=>v!==(i%5===0?1:0))||
    hash(a.getArray())!==positions||hash(Uint32Array.from(p.getIndices().getArray()))!==topology)
  throw Error('Baked surface changed. Recompute the Blueprint lightmaps for '+name);
 cursor+=count;
 return {name,start,count};
});
await blendClapboard(seams,data.bakedLight,file);
data.revision++;
data.review.client.ev=-.1;
data.review.intensity=.225;
// The hosted viewer uses a smaller contact radius for the corrected projection.
data.review.contact=true;
data.review.client.verticals=true;
data.review.views[0].eye=[12.75,2.55,13.55];
data.review.views[0].target=[.79,3.6,-3.3];
data.review.views[8].eye=[14.85,2.95,-21.9];
data.review.views[8].target=[2.9,2.17,-14];
data.review.views[7].target=[3.59,1.16,-6.12];
data.hash=data.bakedLight.hash=hash(bytes);
Object.assign(data.info,{bytes:bytes.length,images:root.listTextures().length,meshes:root.listMeshes().length,
 materials:root.listMaterials().length,triangles:root.listNodes().reduce((n,node)=>n+
  (node.getMesh()?.listPrimitives()[0].getIndices().getCount()||0)/3,0)});
fs.writeFileSync(file('scene.glb'),bytes);
fs.writeFileSync(file('model.json'),JSON.stringify(data));
console.log('Blueprint furnishings',placed.size,data.info);
