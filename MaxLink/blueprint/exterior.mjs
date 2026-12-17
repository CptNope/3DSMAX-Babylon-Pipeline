import sharp from 'sharp';
import {roof} from './roof.mjs';

// The compact base GLB predates the measured exterior. Correct it before
// baking, so the app, offline renderer and walking surfaces agree.
export function exterior(doc){
 roof(doc);
 const root=doc.getRoot();
 const find=name=>root.listNodes().find(n=>n.getName()===name);
 const primitive=name=>find(name).getMesh().listPrimitives()[0];
 const inch=.0254;
 // Max has grass between the south fence and the brick path. The
 // supplemental strip crossed two paving slabs and hid their joints.
 const crossing=find('Floor • Walk stone');
 if(crossing)crossing.dispose();

 // On six upper windows the siding infill rose six inches into the glass.
 // Stop it at the underside of the sill instead.
 const siding=primitive('Joinery siding').getAttribute('POSITION').getArray();
 let corrected=0;
 for(let i=1;i<siding.length;i+=3){
  if(Math.abs(siding[i]/inch-162)<.002){
   siding[i]=156*inch;
   corrected++;
  }
 }
 if(corrected!==6*12)throw Error('Upper window apron count '+corrected);
 const p=primitive('Joinery siding');
 const uv=p.getAttribute('TEXCOORD_0').getArray();
 for(let i=0;i<p.getAttribute('POSITION').getCount();i++)uv[i*2+1]=-siding[3*i+1]/(48*inch);

 // Replace the rectangular return at the inside corner with its measured
 // triangular chamfer. Keep shared material UVs aligned to the deck boards.
 const deck=primitive('Floor • Veranda floor');
 const xyz=deck.getAttribute('POSITION').getArray(),norm=deck.getAttribute('NORMAL').getArray();
 const tex=deck.getAttribute('TEXCOORD_0').getArray();
 const idx=deck.getIndices(),arr=idx.getArray(),keep=[];
 let changed=0;
 for(let i=0;i<xyz.length;i+=3){
  const x=xyz[i]/inch,y=-xyz[i+2]/inch;
  if(Math.abs(x-191.5)>.002||Math.abs(y-290)>.002)continue;
  if(norm[i]>.99){xyz[i]=178*inch;tex[i/3*2]=1.78;}
  else{xyz[i+2]=-276*inch;tex[i/3*2+1]=-2.76;}
  changed++;
 }
 if(changed!==6)throw Error('Porch return '+changed);
 for(let j=0;j<norm.length;j+=3){
  if(norm[j]>.99&&Math.abs(xyz[j+1]/inch+1.75)<.76&&
   (Math.abs(xyz[j]/inch-191.5)<.002||Math.abs(xyz[j]/inch-178)<.002&&Math.abs(xyz[j+2]/inch+290)<.002)){
   const h=Math.hypot(14,13.5);
   norm[j]=14/h;norm[j+2]=-13.5/h;
  }
 }
 for(let i=0;i<arr.length;i+=3){
  const a=arr[i],b=arr[i+1],c=arr[i+2];
  const same=(a,b)=>xyz[3*a]===xyz[3*b]&&xyz[3*a+1]===xyz[3*b+1]&&xyz[3*a+2]===xyz[3*b+2];
  if(!same(a,b)&&!same(b,c)&&!same(a,c))keep.push(a,b,c);
 }
 idx.setArray(new arr.constructor(keep));
}

// The wall brick has a large, dark rustic pattern. Paving uses an
// eight-by-four inch running bond with tighter, nearly flush joints.
export async function paving(doc){
 const size=512,raw={width:size,height:size,channels:3};
 const rgb=Buffer.alloc(size*size*3),relief=new Float32Array(size*size);
 const normal=Buffer.alloc(rgb.length);
 let state=775;
 const random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
 const clay=Array.from({length:32},()=>{
  const shade=112+25*random();
  return [shade,shade*.59+8*random(),shade*.44+6*random()];
 });
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const row=y>>6,u=(x+64*(row%2))%size;
  const tint=clay[row*4+(u>>7)];
  const dist=Math.min(u%128,127-u%128,y%64,63-y%64);
  const joint=Math.min(1,Math.max(0,(dist-1.2+random()*.85)/1.7));
  const grain=16*(random()-.5)+3*Math.sin(x*.27+Math.cos(y*.41))+3*Math.sin(.12*y+x*.16);
  const i=size*y+x;
  relief[i]=joint*.68+.06*random()+grain*.003;
  for(let k=0;k<3;k++)rgb[i*3+k]=grain+tint[k]*joint+(1-joint)*(104-9*k);
 }
 const height=(x,y)=>relief[((y+size)%size)*size+(x+size)%size];
 for(let i=0;i<relief.length;i++){
  const x=i%size,y=Math.floor(i/size);
  const u=height(x-1,y)-height(x+1,y),v=height(x,y+1)-height(x,y-1);
  const f=127/Math.hypot(u,v,1);
  normal[3*i]=128+u*f;normal[3*i+1]=128+v*f;normal[3*i+2]=128+f;
 }
 const texture=async a=>doc.createTexture().setMimeType('image/jpeg')
   .setImage(await sharp(a,{raw}).jpeg({quality:89,chromaSubsampling:'4:4:4'}).toBuffer());
 const material=doc.createMaterial('Terracotta pavers').setBaseColorFactor([.54,.5,.48,1]).setMetallicFactor(0).setRoughnessFactor(.91)
  .setBaseColorTexture(await texture(rgb)).setNormalTexture(await texture(normal)).setNormalScale(.74);
 for(const node of doc.getRoot().listNodes()){
  const name=node.getName();
  if(!['Steps brick','Floor • Veranda brick'].includes(name))continue;
  const p=node.getMesh().listPrimitives()[0],uv=p.getAttribute('TEXCOORD_0').getArray();
  p.setMaterial(material);
  for(let i=0;i<uv.length;i++)uv[i]*=75/32;
 }
}
