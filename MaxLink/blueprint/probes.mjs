// Blueprint indirect-light approximation. Store one sample per 25 cm,
// with Y slices stacked vertically in a filterable two-dimensional atlas.
import {MeshBVH} from 'three-mesh-bvh';
import {BufferGeometry,BufferAttribute,DoubleSide,Ray,Vector3} from 'three';
import sharp from 'sharp';
import fs from 'node:fs';
import {join} from 'node:path';

export async function probes(doc,folder){
 // Unshared triangle corners keep a stable finish ID even when the BVH
 // changes the traversal order. Estimate diffuse albedo in linear space.
 const vertices=[],faces=[],palette=new Map(),colors=[];
 async function finish(m){
  if(palette.has(m))return palette.get(m);
  const color=m.getBaseColorFactor().slice(0,3),tex=m.getBaseColorTexture();
  if(tex){
   const samples=await sharp(tex.getImage()).removeAlpha().toColourspace('srgb').resize(48,48).raw().toBuffer();
   const sum=[0,0,0];
   for(let i=0;i<samples.length;i++)sum[i%3]+=(samples[i]/255)**2.2;
   for(let c=0;c<3;c++)color[c]*=sum[c]/(48*48);
  }
  const id=palette.size;
  palette.set(m,id);
  for(const value of color)colors.push(Math.min(.86,value)*(1-m.getMetallicFactor()));
  return id;
 }
 for(const n of doc.getRoot().listNodes()){
  if(!n.getMesh()||!/^(Shell |Joinery |Floor • (Garage|Second|Veranda)|Walkable_Start|Stairs |Fireplace )/.test(n.getName()))continue;
  for(const p of n.getMesh().listPrimitives()){
   const m=p.getMaterial();
   if(m.getAlphaMode()!=='OPAQUE'||m.getName()==='Window glass'||m.getExtension('KHR_materials_transmission'))continue;
   const pos=p.getAttribute('POSITION').getArray();
   const indices=p.getIndices().getArray(),id=await finish(m);
   for(let i=0;i<indices.length;i+=3)faces.push(id);
   for(const j of indices)vertices.push(pos[3*j],pos[3*j+1],pos[3*j+2]);
  }
 }
 const scene=new BufferGeometry().setAttribute('position',new BufferAttribute(Float32Array.from(vertices),3));
 const bvh=new MeshBVH(scene),ray=new Ray();
 // Align the live grid and the Studio probe pass with the same shade rims.
 // Do not move emitters in the archived fixed lightmap bake.
 const schedule=JSON.parse(fs.readFileSync(new URL('fixtures.json',import.meta.url)));
 for(const node of doc.getRoot().listNodes()){
  const part=node.getMesh()?.listPrimitives()[0],name=part?.getMaterial()?.getName();
  if(!['Bell sconce','Reading opal','Carriage lantern','Bronze sconce'].includes(name))continue;
  const [x,h,z]=node.getTranslation(),pos=part.getAttribute('POSITION');
  // Reading lights have a base pivot and their arms face east.
  const reading=name==='Reading opal';
  const rim=h+pos.getMin([])[1]*node.getScale()[1];
  for(const row of schedule){
   const [east,north,height]=row[0];
   if(Math.hypot(x-east,z+north,(reading?rim:h)-height)>(reading ? .65 : name==='Carriage lantern' ? .24 : name==='Bronze sconce' ? .36 : .43))continue;
   if(name==='Bell sconce'){
    row[0][2]=rim-.03;row[1]*=.7;row[2]=.075;
   }else if(reading){
    row[0]=[x+6*.0254,-z,rim-.025];row[2]=.09;
   }else{
    row[1]*=name==='Carriage lantern'?.45:.33;row[2]=.085;
   }
  }
 }
 fs.writeFileSync(join(folder,'fixtures.json'),JSON.stringify(schedule));
 const lamps=schedule.map(([[x,y,h],power])=>[new Vector3(x,h,-y),power/19]);
 const nx=48,ny=24,nz=68,raw={width:nx,height:ny*nz,channels:4};
 const rgba=Buffer.alloc(nx*ny*nz*4);
 const directions=Array.from({length:40},(_,i)=>{
  const h=(i+.5)/20-1,r=Math.sqrt(1-h*h),a=i*2.399963229728653;
  return new Vector3(Math.cos(a)*r,h,Math.sin(a)*r);
 });
 // During the visibility pass remember the cell on the lit side of
 // each nearby surface. Use a compact index per ray, never a runtime ray.
 const links=new Uint32Array(nx*ny*nz*directions.length);
 const hits=new Uint16Array(links.length);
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
     if(i>=0&&i<nx&&j>=0&&j<nz&&k>=0&&k<ny){
      links[link]=1+i+nx*(j+nz*k);
      hits[link]=faces[Math.floor(hit.face.a/3)];
     }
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
 // Two diffuse transfers reuse the visibility links. Each pass reads only
 // the previous pass. RGB transports sky color, A carries warm lamp energy.
 const atlas=Buffer.alloc(rgba.length*2),stride=nx*4;
 let light=Float32Array.from(rgba,(_,i)=>rgba[i-i%4+(i%4===3?2:1)]/255);
 const sum=new Float32Array(rgba.length);
 for(let pass=0;pass<2;pass++){
  const next=new Float32Array(light.length);
  for(let i=0;i<links.length;i++){
   if(!links[i])continue;
   const src=(links[i]-1)*4,dst=Math.floor(i/directions.length)*4;
   const tint=3*hits[i];
   for(let c=0;c<4;c++){
    const rho=colors[tint+(c===3?1:c)];
    next[dst+c]+=light[src+c]*rho/directions.length;
   }
  }
  for(let i=0;i<sum.length;i++)sum[i]+=next[i];
  light=next;
 }
 // Keep both fields in one sampler. Sqrt encoding retains shadow detail.
 for(let i=0;i<rgba.length;i++){
  const row=Math.floor(i/stride),pixel=row*stride+i;
  atlas[pixel]=rgba[i];
  const alpha=i%4===3;
  atlas[pixel+stride]=(alpha?64:0)+Math.round((alpha?191:255)*Math.sqrt(Math.min(1,sum[i])));
 }
 await sharp(atlas,{raw:{...raw,width:nx*2}}).png().toFile(join(folder,'bounce.png'));
}
