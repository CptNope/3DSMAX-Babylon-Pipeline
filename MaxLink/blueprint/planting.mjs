// Measured shrub positions and envelopes in inches. Generate six shared
// meshes with folded leaf blades and florets instead of opaque sphere clusters.
import fs from 'node:fs';
import * as T from 'three';
import sharp from 'sharp';

// One greyscale atlas for all plantings. Vertex colour supplies the
// species, sun-facing tips and shaded centres. Keep a solid patch for stems.
export async function leafAtlas(doc){
 let state=4659;
 const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
 let svg='<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">'+
   '<rect x="432" y="432" width="72" height="72" fill="#fff"/>';
 const gray=x=>'rgb('+[x,x,x].join(',')+')';
 for(const [cx,width,count] of [[128,18,8],[384,32,4]]){
  svg+='<path d="M'+cx+' 248v-195" stroke="#aaa" stroke-width="6"/>';
  for(let i=0;i<count;i++)for(const side of [-1,1]){
   const y=235-156*i/count-11*rand();
   const angle=side*(54-27*i/count+18*rand());
   const l=67+rand()*46,w=width*(1.1+.4*rand());
   const shade=158+Math.floor(64*i/count+32*rand());
   svg+='<g transform="translate('+cx+' '+y+') rotate('+angle+')">'+
    '<path d="M0 0 Q'+(-w*1.65)+' '+(-l*.63)+' 0 '+(-l)+' Q'+(w*1.65)+' '+(-l*.63)+' 0 0" fill="'+gray(shade)+'"/>'+
    '<path d="M0 0 Q'+(w*1.65)+' '+(-l*.63)+' 0 '+(-l)+'" fill="'+gray(shade-28)+'"/>'+
    '<path d="M0 2V'+(-l*.89)+'" stroke="#eee" stroke-width="1.6"/></g>';
  }
 }
 for(let i=0;i<48;i++){
  const r=Math.sqrt(i/48)*99,t=i*2.4,cx=128+r*Math.cos(t),cy=384+r*Math.sin(t);
  const shade=174+Math.floor(81*rand());
  svg+='<g transform="translate('+cx+' '+cy+') rotate('+(rand()*90)+')">';
  for(let j=0;j<4;j++)svg+='<ellipse rx="8" ry="11" cy="-8" transform="rotate('+(j*90)+')" fill="'+gray(shade-j*8)+'"/>';
  svg+='<circle r="3" fill="#93886a"/></g>';
 }
 const png=await sharp(Buffer.from(svg+'</svg>')).png().toBuffer();
 return doc.createTexture('Border foliage').setMimeType('image/png').setImage(png);
}

const vec=(...args)=>new T.Vector3(...args),inch=.0254;
const palette={
 box:[0x45602e,0x759342],round:[0x456637,0x92ab4f],
 ivory:[0x325331,0x619049,0xfff3d6],pink:[0x38592c,0x699241,0xe6adc0],
 lavender:[0x465c49,0x87977d,0x9973ca],sage:[0x2f5030,0x647a3d,0xc598da]
};
export function planting(doc,place,finish,atlas){
 // The base canopy also contains billboard shrubs in front of the porch.
 // Retire both triangles of each low card together so editing a border
 // never leaves a second plant behind. Retain the taller tree crowns.
 const canopy=doc.getRoot().listNodes().find(n=>n.getName()==='Canopy').getMesh().listPrimitives()[0];
 const positions=canopy.getAttribute('POSITION').getArray(),indices=canopy.getIndices();
 const old=indices.getArray(),keep=[];
 for(let i=0;i<old.length;i+=6){
  const j=old[i],k=j*3;
  if(old[i+2]!==j+2||old[i+3]!==j||old[i+5]!==j+3)throw Error('Expected paired canopy triangles');
  const x=(positions[k]+positions[k+6])/2,y=(positions[k+1]+positions[k+7])/2,z=(positions[k+2]+positions[k+8])/2;
  if(y<.68&&x>-6&&x<7.5&&z>1.8&&z<3.6)continue;
  keep.push(...old.subarray(i,i+6));
 }
 indices.setArray(new old.constructor(keep));
 const rows=JSON.parse(fs.readFileSync(new URL('shrubs.json',import.meta.url)));
 const root=doc.getRoot(),buffer=root.listBuffers()[0],cache=new Map(),counts=new Map();
 let state=34917;
 const random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
 function make(kind){
  if(cache.has(kind))return cache.get(kind);
  const pos=[],norm=[],rgb=[],uv=[],idx=[];
  const [base,tip,petal]=palette[kind].map(hex=>new T.Color(hex));
  const spikes=kind==='lavender'||kind==='sage',cap=spikes?.53:petal?.79:.94;
  function vertex(p,n,c,k,u=.91,v=.91){
   pos.push(...p.toArray());norm.push(...n.toArray());
   rgb.push(c.r*k,c.g*k,c.b*k);uv.push(u,v);
   return pos.length/3-1;
  }
  // A dark irregular core screens the stems when seen from below.
  const core=new T.IcosahedronGeometry(1,2).attributes.position;
  for(let j=0;j<core.count;j++){
   const n=vec().fromBufferAttribute(core,j);
   const radius=.325+.022*Math.sin(12*n.x+6*n.z);
   const p=vec(n.x*radius,cap*(.4+.398*n.y),n.z*radius);
   idx.push(vertex(p,n,base,.24+Math.max(0,n.y)*.4));
  }
  function spray(p,right,up,n,c,k,u,v){
   const i=pos.length/3;
   for(const [dx,dy] of [[-1,0],[1,0],[1,1],[-1,1]]){
    const point=p.clone().addScaledVector(right,dx).addScaledVector(up,dy);
    vertex(point,n,c,k*(dy?1:.68),u+(dx>0?.499:.001),v+(dy?.001:.499));
   }
   idx.push(i,i+1,i+2,i,i+2,i+3);
  }
  const leaves=petal?286:410;
  for(let j=0;j<leaves;j++){
   const a=j*2.39996+.28*random(),t=(j+.5)/leaves*1.76-.76,r=Math.sqrt(1-t*t);
   const u=Math.cos(a),v=Math.sin(a),n=vec(u*r,t+.32,v*r).normalize();
   const rad=.32+random()*.057;
   const p=vec(u*r*rad,cap*(.37+rad*t),v*r*rad);
   const b=a-.85+random()*1.7;
   const right=vec(-Math.sin(b),random()*.52-.26,Math.cos(b)).multiplyScalar(.095+.04*random());
   const axis=vec(u*(.1+t*.048),.13+.09*random(),v*(.1+t*.048));
   spray(p,right,axis,n,base.clone().lerp(tip,random()*.88),(.73+.40*random())*(.82+.41*t),
    petal&&kind!=='lavender'?.5:0,0);
  }
  if(petal)for(let j=0;j<(spikes?44:11);j++){
   const a=j*2.4,u=Math.cos(a),v=Math.sin(a),r=Math.sqrt((j+.4)/(spikes?44:11));
   const y=(spikes?.96:.87)-r*r*(spikes?.27:.24)+random()*.07;
   const p=vec(u*r*.36,y,v*r*.36);
   if(spikes){
    const s=p.clone().multiplyScalar(.37),n=vec(u,.55,v).normalize();
    const i=vertex(s,n,base,.6);
    vertex(s.clone().add(vec(-v*.011,0,u*.011)),n,base,.67);
    vertex(p,n,tip,.89);idx.push(i,i+1,i+2);
   }
   const w=spikes?.037:.129,h=spikes?.20:.19;
   for(const angle of [a,a+Math.PI/2]){
    const x=Math.cos(angle),z=Math.sin(angle);
    const n=vec(x,.86,z).normalize();
    spray(p.clone().add(vec(0,-h*(spikes?.86:.35),0)),vec(-z*w,0,x*w),
      vec(-x*h*.36,h,-z*h*.36),n,petal,.84+.14*random(),0,.5);
   }
   if(!spikes)spray(p.clone().add(vec(0,.05,-w)),vec(w,0,0),vec(0,.02,w*2),
    vec(0,1,0),petal,.98,0,.5);
  }
  const tag='Border '+kind;
  const primitive=doc.createPrimitive().setMaterial(finish(tag,0xffffff,.94).setDoubleSided(true)
    .setBaseColorTexture(atlas).setAlphaMode('MASK').setAlphaCutoff(.45));
  for(const [key,a,size] of [['POSITION',pos,3],['NORMAL',norm,3],['COLOR_0',rgb,3],['TEXCOORD_0',uv,2]])
   primitive.setAttribute(key,doc.createAccessor().setBuffer(buffer).setType('VEC'+size).setArray(Float32Array.from(a)));
  primitive.setIndices(doc.createAccessor().setBuffer(buffer).setType('SCALAR').setArray(Uint16Array.from(idx)));
  const shrub=doc.createMesh(tag).addPrimitive(primitive);
  cache.set(kind,shrub);
  return shrub;
 }
 for(const [group,kind,x,north,z,width,depth,height] of rows){
  const id=(counts.get(group)||0)+1;counts.set(group,id);
  const label='Yard '+group+(id>1?' '+id:'');
  const shrub=make(kind);
  const node=place(label,x,north,z,random()*Math.PI*2,shrub);
  node.setScale([width*inch,height*inch,depth*inch]);
 }
}
