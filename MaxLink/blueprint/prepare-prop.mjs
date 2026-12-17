// Offline only. Reduce one original textured TRELLIS mesh for the public build.
// node blueprint/prepare-prop.mjs input.glb name output.glb [triangles] [atlas size]
import {NodeIO} from '@gltf-transform/core';
import {prune, simplify, weld} from '@gltf-transform/functions';
import {MeshoptSimplifier} from 'meshoptimizer';
import sharp from 'sharp';
import {Vector3} from 'three';
import fs from 'node:fs';
import validator from 'gltf-validator';

const [file,name,out,budget='5000',size='512']=process.argv.slice(2);
const io=new NodeIO(),doc=await io.readBinary(fs.readFileSync(file)),root=doc.getRoot();
const [mesh]=root.listMeshes(),[mat]=root.listMaterials(),[prim]=mesh.listPrimitives();
if(root.listMeshes().length!==1||mesh.listPrimitives().length!==1||root.listMaterials().length!==1||
   !prim.getAttribute('TEXCOORD_0')||!mat.getBaseColorTexture())throw Error('Expected one textured mesh');
// Thin two-sided parts sometimes have opposing triangles whose normals
// cancel. Use the largest incident face only at unusable vertices, keeping
// authored normals everywhere else. Never publish a failed validation.
const normals=prim.getAttribute('NORMAL')?.getArray(),repair=new Map();
if(normals)for(let i=0;i<normals.length;i+=3){
 const len=Math.hypot(normals[i],normals[i+1],normals[i+2]);
 if(Math.abs(len-1)>.0001)repair.set(i/3,new Vector3());
}
if(repair.size){
 const v=prim.getAttribute('POSITION').getArray(),indices=prim.getIndices().getArray();
 for(let i=0;i<indices.length;i+=3){
  const tri=indices.subarray(i,i+3);
  if(!tri.some(j=>repair.has(j)))continue;
  const [x,y,z]=Array.from(tri,j=>new Vector3().fromArray(v,j*3));
  const face=y.sub(x).cross(z.sub(x));
  for(const j of tri){
   const best=repair.get(j);
   if(best&&best.lengthSq()<face.lengthSq())best.copy(face);
  }
 }
 for(const [j,n] of repair){
  if(!n.lengthSq())throw Error('No usable face at vertex '+j);
  n.normalize().toArray(normals,j*3);
 }
 console.log('Repaired normals',repair.size);
}
await MeshoptSimplifier.ready;
await doc.transform(weld(),simplify({simplifier:MeshoptSimplifier,
 ratio:Math.min(1,3*Number(budget)/prim.getIndices().getCount()),error:.012}),prune());
// ComfyUI can store its entire private prompt graph in asset.extras.
delete root.getAsset().extras;
root.setExtras({});
for(const item of [...root.listScenes(),...root.listBuffers(),...root.listAccessors(),mesh,prim,mat,...root.listTextures()]){
 item.setExtras({}).setName('');
}
for(const node of root.listNodes())node.setName(name).setExtras({});
mesh.setName(name);mat.setName(name).setDoubleSided(false);
for(const map of root.listTextures()){
 const base=map===mat.getBaseColorTexture(),width=base?+size:Math.max(256,+size/2);
 const jpg=await sharp(map.getImage()).removeAlpha().resize(width,width)
   .jpeg({quality:base?86:84,chromaSubsampling:'4:4:4'}).toBuffer();
 map.setURI('').setName('').setImage(jpg).setMimeType('image/jpeg');
}
const glb=await io.writeBinary(doc),report=await validator.validateBytes(glb);
if(report.issues.numErrors)throw Error(JSON.stringify(report.issues.messages.filter(m=>m.severity===0).slice(0,4)));
fs.writeFileSync(out,glb);
console.log(name,prim.getIndices().getCount()/3,glb.length);
