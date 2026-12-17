/** Verify both Cycles passes and pack the second atlas using the same neutral UV corner. */
import fs from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {attach} from '../lightmaps/attach.mjs';
const folder=process.argv[2];
const file=name=>join(folder,name);
const read=name=>fs.readFileSync(file(name));
const layout=JSON.parse(read('evening/layout.json'));
const day=JSON.parse(read('day/layout.json'));
if(day.source!==layout.source||JSON.stringify(day.receivers)!==JSON.stringify(layout.receivers)||
   !read('day/uv.bin').equals(read('evening/uv.bin')))throw Error('The two lightmaps need the same geometry and UVs');
const src=read('evening/diffuse.f32'),size=2048;
if(src.length!==size*size*12)throw Error('Expected 2048 square RGB irradiance');
const values=new Float32Array(src.buffer,src.byteOffset,src.length/4);
const raw={width:size,height:size,channels:3},rgb=Buffer.alloc(values.length);
for(let i=0;i<values.length;i+=3){
 const y=.2126*values[i]+.7152*values[i+1]+.0722*values[i+2];
 for(let j=0;j<3;j++){
  const v=values[i+j];
  if(!Number.isFinite(v)||v<0)throw Error('Invalid light sample');
  rgb[i+j]=Math.min(255,Math.round(51*(.21+4.45*(.26*y+.74*v)/(.43+y))));
 }
}
const image=await sharp(rgb,{raw}).blur(1.85).raw().toBuffer();
for(let y=size-4;y<size;y++)image.fill(51,(y*size+size-8)*3,(y+1)*size*3);
await attach(file('day'),folder);
await sharp(image,{raw}).webp({quality:94,smartSubsample:true}).toFile(file('evening.webp'));
for(const name of ['scene.glb','evening.webp'])console.log(name,createHash('sha256').update(read(name)).digest('hex'));

// Public metadata describes only the static surfaces in the furnished file.
// Validate their positions and indices again when publishing a new variant.
const atlas={receivers:day.receivers,files:{}};
for(const name of ['light.png','evening.webp','light-uv.bin'])
 atlas.files[name]=createHash('sha256').update(read(name)).digest('hex');
fs.writeFileSync(file('atlas.json'),JSON.stringify(atlas,null,2)+'\n');
