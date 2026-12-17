// Offline only. Reduce one original textured TRELLIS mesh for the public build.
// node blueprint/prepare-prop.mjs input.glb name output.glb [triangles] [atlas size]
import {NodeIO} from '@gltf-transform/core';
import {prune, simplify, weld} from '@gltf-transform/functions';
import {MeshoptSimplifier} from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
import validator from 'gltf-validator';

const [file,name,out,budget='5000',size='512']=process.argv.slice(2);
const io=new NodeIO(),doc=await io.readBinary(fs.readFileSync(file)),root=doc.getRoot();
const [mesh]=root.listMeshes(),[mat]=root.listMaterials(),[prim]=mesh.listPrimitives();
if(root.listMeshes().length!==1||mesh.listPrimitives().length!==1||root.listMaterials().length!==1||
   !prim.getAttribute('TEXCOORD_0')||!mat.getBaseColorTexture())throw Error('Expected one textured mesh');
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
if(report.issues.numErrors)throw Error(JSON.stringify(report.issues.messages.slice(0,4)));
fs.writeFileSync(out,glb);
console.log(name,prim.getIndices().getCount()/3,glb.length);
