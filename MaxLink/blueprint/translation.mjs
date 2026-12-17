// Reuse the pipeline's VRayMtl translator. Only scalar inputs appear in the
// reviewed export. Original maps and material trees stay in the authoring file.
import fs from 'node:fs';
import sharp from 'sharp';
import {translate} from '../materials.mjs';
const approved=JSON.parse(fs.readFileSync(new URL('finishes.json',import.meta.url)));
const clamp=x=>Math.min(1,Math.max(0,x));

async function paint(doc,mat,record){
 // The generated SUV has a single atlas. Derive coverage from its blue pigment
 // so the body clearcoat does not turn tires, wheel rims or seats glossy.
 const map=mat.getBaseColorTexture();
 const {data,info}=await sharp(map.getImage()).removeAlpha().raw().toBuffer({resolveWithObject:true});
 const mask=Buffer.alloc(info.width*info.height);
 for(let i=0;i<mask.length;i++){
  const r=data[3*i],g=data[3*i+1],b=data[3*i+2];
  const coverage=clamp((b-Math.max(r,g)-3)/14)*clamp((b-8)/16);
  mask[i]=Math.round(coverage*255);
  // Retain panel lines and luminance variation around the paint sample.
  for(let c=0;c<3;c++){
   const target=255*Math.pow(record.linearRGB[c],1/2.2);
   const k=i*3+c;
   data[k]=Math.min(255,Math.round(data[k]*(1-coverage*.87)+target*coverage*(.85+b/108)));
  }
 }
 const raw={width:info.width,height:info.height,channels:3};
 map.setImage(await sharp(data,{raw}).jpeg({quality:91,chromaSubsampling:'4:4:4'}).toBuffer());
 const coverage=doc.createTexture('Bodywork mask').setMimeType('image/png').setImage(
  await sharp(mask,{raw:{...raw,channels:1}}).resize(512,512).greyscale().png().toBuffer());
 mat.getExtension('KHR_materials_clearcoat').setClearcoatTexture(coverage);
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
 for(const name of ['Bell sconce','Carriage lantern','Walnut ceiling fan','Brass reading light','Recessed downlight']){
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
  mat.setEmissiveTexture(mask).setEmissiveFactor([.32,.23,.13]).setNormalScale(.45);
 }
 await paint(doc,car,profiles.find(p=>p.name==='Azure SUV'));
 // The clapboard map is a generated siding profile, not a color map.
 const siding=materials.find(m=>m.getName()==='Clapboard');
 siding.setBaseColorFactor([...profiles.find(r=>r.name==='Clapboard').linearRGB,1]);
 const cameras=approved.cameras;
 if(cameras.length!==data.review.views.length||cameras.some(c=>!(c.horizontal>1&&c.horizontal<160)))throw Error('Camera mismatch');
 data.translation={count:report.converted,channels:report.materials.map(({name,applied,kept})=>({name,applied,kept})),cameras};
}
