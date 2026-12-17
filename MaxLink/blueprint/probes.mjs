// Blueprint indirect-light approximation. Store one sample per 25 cm,
// with Y slices stacked vertically in a filterable two-dimensional atlas.
import {MeshBVH} from 'three-mesh-bvh';
import {BufferGeometry,BufferAttribute,DoubleSide,Ray,Vector3} from 'three';
import sharp from 'sharp';
import fs from 'node:fs';
import {join} from 'node:path';

export async function probes(doc,folder){
 const vertices=[];
 for(const n of doc.getRoot().listNodes()){
  if(!n.getMesh()||!/^(Shell |Joinery |Floor • (Garage|Second|Veranda)|Walkable_Start|Stairs |Fireplace )/.test(n.getName()))continue;
  for(const p of n.getMesh().listPrimitives()){
   const m=p.getMaterial();
   if(m.getAlphaMode()!=='OPAQUE'||m.getName()==='Window glass'||m.getExtension('KHR_materials_transmission'))continue;
   const pos=p.getAttribute('POSITION').getArray();
   for(const j of p.getIndices().getArray())vertices.push(pos[3*j],pos[3*j+1],pos[3*j+2]);
  }
 }
 const scene=new BufferGeometry().setAttribute('position',new BufferAttribute(Float32Array.from(vertices),3));
 const bvh=new MeshBVH(scene),ray=new Ray();
 const lamps=JSON.parse(fs.readFileSync(new URL('fixtures.json',import.meta.url)))
   .map(([[x,y,h],power])=>[new Vector3(x,h,-y),power/19]);
 const nx=48,ny=24,nz=68,raw={width:nx,height:ny*nz,channels:3};
 const rgb=Buffer.alloc(nx*ny*nz*3);
 const directions=Array.from({length:40},(_,i)=>{
  const h=(i+.5)/20-1,r=Math.sqrt(1-h*h),a=i*2.399963229728653;
  return new Vector3(Math.cos(a)*r,h,Math.sin(a)*r);
 });
 let index=0;
 for(let y=0;y<ny;y++)for(let z=0;z<nz;z++)for(let x=0;x<nx;x++){
  const spot=ray.origin.set((x+.5)*.25-6,(y+.5)*.25,3-(z+.5)*.25);
  let proximity=0,sky=0,bulbs=0;
  for(const dir of directions){
   ray.direction.copy(dir);
   const hit=bvh.raycastFirst(ray,DoubleSide,.006,9);
   if(!hit)sky+=dir.y>-.15?1:.2;
   else proximity+=Math.max(0,1-hit.distance/.88)**2;
  }
  for(const [light,strength] of lamps){
   const d2=spot.distanceToSquared(light);
   if(d2>6.25)continue;
   const d=Math.sqrt(d2);
   ray.direction.subVectors(light,spot).normalize();
   if(!bvh.raycastFirst(ray,DoubleSide,.018,d-.09))
    bulbs+=strength*(1-d/2.5)**2/(.25+d2);
  }
  rgb[index++]=Math.round(255*(1-proximity/directions.length));
  rgb[index++]=Math.round(255*Math.min(1,sky/12));
  rgb[index++]=Math.round(255*bulbs/(1+bulbs));
 }
 await sharp(rgb,{raw}).png().toFile(join(folder,'bounce.png'));
}
