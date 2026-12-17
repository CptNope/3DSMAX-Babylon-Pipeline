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
 const nx=48,ny=24,nz=68,raw={width:nx,height:ny*nz,channels:4};
 const rgba=Buffer.alloc(nx*ny*nz*4);
 const directions=Array.from({length:40},(_,i)=>{
  const h=(i+.5)/20-1,r=Math.sqrt(1-h*h),a=i*2.399963229728653;
  return new Vector3(Math.cos(a)*r,h,Math.sin(a)*r);
 });
 // During the visibility pass remember the cell on the lit side of
 // each nearby surface. Use a compact index per ray, never a runtime ray.
 const links=new Uint32Array(nx*ny*nz*directions.length);
 const sample=new Vector3();
 let link=0,index=0;
 for(let y=0;y<ny;y++)for(let z=0;z<nz;z++)for(let x=0;x<nx;x++){
  const spot=ray.origin.set((x+.5)*.25-6,(y+.5)*.25,3-(z+.5)*.25);
  let proximity=0,sky=0,bulbs=0;
  for(const dir of directions){
   ray.direction.copy(dir);
   const hit=bvh.raycastFirst(ray,DoubleSide,.006,9);
   if(!hit)sky+=dir.y>-.15?1:.2;
   else{
    proximity+=Math.max(0,1-hit.distance/.88)**2;
    if(hit.distance>.30&&hit.distance<5.5){
     // Sample just in front of the first hit. Never continue through it.
     sample.copy(spot).addScaledVector(dir,hit.distance-.24);
     const i=Math.floor((sample.x+6)*4),j=Math.floor((3-sample.z)*4),k=Math.floor(sample.y*4);
     if(i>=0&&i<nx&&j>=0&&j<nz&&k>=0&&k<ny)
      links[link]=1+i+nx*(j+nz*k);
    }
   }
   link++;
  }
  for(const [light,strength] of lamps){
   const d2=spot.distanceToSquared(light);
   if(d2>6.25)continue;
   const d=Math.sqrt(d2);
   ray.direction.subVectors(light,spot).normalize();
   if(!bvh.raycastFirst(ray,DoubleSide,.018,d-.09))
    bulbs+=strength*(1-d/2.5)**2/(.25+d2);
  }
  rgba[index++]=Math.round(255*(1-proximity/directions.length));
  rgba[index++]=Math.round(255*Math.min(1,sky/12));
  rgba[index++]=Math.round(255*bulbs/(1+bulbs));
  index++;
 }
 // Estimate diffuse daylight reflected into shade. Weight pale ceilings
 // more than dark floors. Reserve the bottom quarter of alpha to keep
 // RGB stable on browsers that premultiply while decoding a PNG.
 for(let cell=0;cell<rgba.length/4;cell++){
  let reflected=0;
  for(let i=0;i<directions.length;i++){
   const n=links[cell*directions.length+i]-1;
   if(n<0)continue;
   reflected+=rgba[4*n+1]*(.74+.25*directions[i].y);
  }
  rgba[4*cell+3]=64+Math.min(191,Math.round(3.6*reflected/directions.length));
 }
 await sharp(rgba,{raw}).png().toFile(join(folder,'bounce.png'));
}
