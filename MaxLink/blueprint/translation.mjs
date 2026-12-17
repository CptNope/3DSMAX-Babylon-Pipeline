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
 await paint(doc,car,profiles.find(p=>p.name==='Azure SUV'));
 // The clapboard map is a generated siding profile, not a color map.
 const siding=materials.find(m=>m.getName()==='Clapboard');
 siding.setBaseColorFactor([...profiles.find(r=>r.name==='Clapboard').linearRGB,1]);
 const cameras=approved.cameras;
 if(cameras.length!==data.review.views.length||cameras.some(c=>!(c.horizontal>1&&c.horizontal<160)))throw Error('Camera mismatch');
 data.translation={count:report.converted,channels:report.materials.map(({name,applied,kept})=>({name,applied,kept})),cameras};
}
