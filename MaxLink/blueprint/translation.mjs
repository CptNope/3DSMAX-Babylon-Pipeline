// Reuse the pipeline's VRayMtl translator. Only scalar inputs appear in the
// reviewed export. Original maps and material trees stay in the authoring file.
import fs from 'node:fs';
import sharp from 'sharp';
import {translate} from '../materials.mjs';
const approved=JSON.parse(fs.readFileSync(new URL('finishes.json',import.meta.url)));
const clamp=x=>Math.min(1,Math.max(0,x));

async function paint(doc,mat,record){
 // Black pixels occur on tires, trim and glazing. Classify with the
 // original packed roughness/metalness as well as the pigment. Preserve
 // the red AO channel and the existing single-material selection target.
 const map=mat.getBaseColorTexture(),packed=mat.getMetallicRoughnessTexture();
 const [{data,info},{data:orm,info:small}]=await Promise.all([map,packed].map(t=>
   sharp(t.getImage()).removeAlpha().raw().toBuffer({resolveWithObject:true})));
 const width=info.width,height=info.height,raw={width,height,channels:3};
 if(width!==small.width*2||height!==small.height*2)throw Error('Unexpected SUV atlas size');
 const mask=Buffer.alloc(width*height);
 const blue=record.linearRGB.map(c=>255*Math.pow(c,1/2.2));
 for(let y=0;y<small.height;y++)for(let x=0;x<small.width;x++){
  const i=(y*small.width+x)*3,rough=orm[i+1],metal=orm[i+2];
  let shine=0,alloy=0;
  for(const offset of [0,1,width,width+1]){
   const j=(y*width+x)*2+offset,k=3*j,r=data[k],g=data[k+1],b=data[k+2];
   const paint=clamp((b-Math.max(r,g)-4)/14)*clamp((b-10)/15);
   const neutral=clamp(1-(Math.max(r,g,b)-Math.min(r,g,b))/24);
   const dark=neutral*clamp((50-Math.max(r,g,b))/36);
   const pane=dark*clamp((145-rough)/52)*clamp((metal-27)/63);
   const rubber=dark*clamp((rough-112)/51)*clamp(1-metal/115);
   const rim=neutral*clamp((r-63)/69)*clamp((metal-98)/103);
   const red=clamp((r-Math.max(g,b)-11)/32);
   mask[j]=Math.round(255*clamp(paint+.65*pane+.62*red));
   for(let c=0;c<3;c++){
    let value=data[k+c];
    value+=paint*(blue[c]*(.88+b/125)-value)*.92;
    value+=pane*([16,27,38][c]-value);
    value+=rubber*([31,31,33][c]-.62*value);
    value+=red*([159,27,24][c]-value)*.76;
    data[k+c]=Math.round(Math.min(255,Math.max(0,value)));
   }
   shine+=rough+paint*(78-rough)+pane*(33-rough)+rim*(69-rough)+rubber*(207-rough);
   alloy+=metal+paint*(153-metal)+pane*(12-metal)+rim*(219-metal)+rubber*(3-metal);
  }
  orm[i+1]=Math.round(shine/4);orm[i+2]=Math.round(alloy/4);
 }
 map.setImage(await sharp(data,{raw}).jpeg({quality:94,chromaSubsampling:'4:4:4'}).toBuffer());
 packed.setImage(await sharp(orm,{raw:small}).jpeg({quality:92,chromaSubsampling:'4:4:4'}).toBuffer());
 const coverage=doc.createTexture('Bodywork mask').setMimeType('image/png').setImage(
  await sharp(mask,{raw:{width,height,channels:1}}).resize(768,768).greyscale().png().toBuffer());
 mat.setNormalScale(.38);
 mat.getExtension('KHR_materials_clearcoat').setClearcoatTexture(coverage).setClearcoatRoughnessFactor(.16);
}

export async function translateHouse(doc,data){
 const report={converted:0,warnings:[]},profiles=approved.materials;
 for(const r of profiles)if(Object.keys(r).some(k=>!['name','linearRGB','glossiness','metalness','useRoughness','ior','specular','glass','coat'].includes(k)))
  throw Error('Unexpected profile channel');
 await translate(doc,profiles,null,report,{glass:'light',textureSize:2048});
 if(report.converted!==profiles.length||report.warnings.length)throw Error(JSON.stringify(report.warnings));
 const materials=doc.getRoot().listMaterials(),car=materials.find(m=>m.getName()==='Azure SUV');
 // Apply the measured stainless finish only where the generated atlas
 // identifies metal. Leave the oven glass, grates and rubber seals alone.
 const steel=materials.find(m=>m.getName()==='Stainless');
 for(const name of ['Steel gas range','Brushed steel refrigerator']){
  const mat=materials.find(m=>m.getName()===name);
  mat.setNormalScale(.24);
  const map=mat.getMetallicRoughnessTexture();
  const {data,info}=await sharp(map.getImage()).removeAlpha().raw().toBuffer({resolveWithObject:true});
  for(let i=0;i<data.length;i+=3){
   const weight=clamp((data[i+2]-64)/175);
   const blend=weight*.68;
   data[i+1]=Math.round(data[i+1]*(1-blend)+255*steel.getRoughnessFactor()*blend);
   data[i+2]=Math.round(data[i+2]*(1-blend)+255*steel.getMetallicFactor()*blend);
  }
  const raw={width:info.width,height:info.height,channels:3};
  map.setImage(await sharp(data,{raw}).jpeg({quality:92,chromaSubsampling:'4:4:4'}).toBuffer());
 }
 // Glass is pale on both reviewed atlases. Separate it from the metal
 // housing before switching on the lights, including in standalone GLBs.
 for(const name of ['Bell sconce','Carriage lantern','Walnut ceiling fan','Recessed downlight']){
  const mat=materials.find(m=>m.getName()===name);
  const {data,info}=await sharp(mat.getBaseColorTexture().getImage()).removeAlpha().raw()
    .toBuffer({resolveWithObject:true});
  for(let i=0;i<data.length;i+=3){
   // The fan blades and brass must stay dark. The cool centre of
   // the downlight is blue relative to the neutral white trim.
   const low=Math.min(data[i],data[i+1],data[i+2]);
   const glass=name==='Recessed downlight'?clamp((data[i+2]-data[i]-3)/19):
    name==='Walnut ceiling fan'?clamp((low-138)/68):clamp((low-104)/94);
   data[i]=data[i+1]=data[i+2]=Math.round(255*glass*glass);
  }
  const raw={width:info.width,height:info.height,channels:3};
  const mask=doc.createTexture(name+' diffuser').setMimeType('image/png')
   .setImage(await sharp(data,{raw}).resize(256,256).png().toBuffer());
  mat.setEmissiveTexture(mask).setEmissiveFactor([.32,.23,.13]);
  if(mat.getNormalTexture())mat.setNormalScale(.45);
 }
 await paint(doc,car,profiles.find(p=>p.name==='Azure SUV'));
 // The clapboard map is a generated siding profile, not a color map.
 const siding=materials.find(m=>m.getName()==='Clapboard');
 siding.setBaseColorFactor([...profiles.find(r=>r.name==='Clapboard').linearRGB,1]);
 // Match the unshifted aerial reference and the Cycles survey projection.
 const cameras=approved.cameras.map((v,i)=>data.review.views[i]?.name==='Site overview'?{...v,twoPoint:false}:v);
 if(cameras.length!==data.review.views.length||cameras.some(c=>!(c.horizontal>1&&c.horizontal<160)))throw Error('Camera mismatch');
 data.translation={count:report.converted,channels:report.materials.map(({name,applied,kept})=>({name,applied,kept})),cameras};
}
