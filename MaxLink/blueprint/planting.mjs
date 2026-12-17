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
   rgb.push(Math.min(1,c.r*k),Math.min(1,c.g*k),Math.min(1,c.b*k));uv.push(u,v);
   return pos.length/3-1;
  }
  // Keep the shadow core well inside the silhouette.
  const core=new T.IcosahedronGeometry(1,2).attributes.position;
  for(let j=0;j<core.count;j++){
   const n=vec().fromBufferAttribute(core,j);
   const radius=.222+.018*Math.sin(12*n.x+6*n.z);
   const p=vec(n.x*radius,cap*(.34+.34*n.y),n.z*radius);
   idx.push(vertex(p,n,base,.24+Math.max(0,n.y)*.4));
  }
  function spray(p,right,up,n,c,k,u,v){
   const i=pos.length/3;
   for(const [dx,dy] of [[-1,0],[1,0],[1,1],[-1,1]]){
    const point=p.clone().addScaledVector(right,dx).addScaledVector(up,dy);
    vertex(point,n,c,k*(dy?1:.68),u+(dx>0?.499:.001),v+(dy?.001:.499));
   }
   // The front face must agree with the supplied normal. Otherwise
   // two-sided lighting inverts the outward-facing leaves and florets.
   if(right.clone().cross(up).dot(n)>0)idx.push(i,i+1,i+2,i,i+2,i+3);
   else idx.push(i,i+2,i+1,i,i+3,i+2);
  }
  // Each shoot grows outwards from a common woody root. Vary the
  // rotation of the leaves about the stem, including across the crown.
  const shoots=spikes?100:petal?74:96;
  const wood=new T.Color(0x55402e);
  for(let j=0;j<shoots;j++){
   const a=j*2.39996+.64*random(),r=Math.sqrt((j+random())/shoots);
   const u=Math.cos(a),v=Math.sin(a),radius=r*(.31+.096*random());
   const top=cap*(.32+.53*Math.sqrt(1-r*r))*(.77+.31*random());
   const end=vec(u*radius,top,v*radius),dir=vec(u*r,.48+random()*.42,v*r).normalize();
   const i=vertex(vec(u*.052,-.02,v*.052),dir,wood,.48);
   vertex(vec(u*.052-v*.016,-.02,v*.052+u*.016),dir,wood,.63);
   vertex(end,dir,tip,.8);idx.push(i,i+1,i+2);
   for(let l=0;l<4;l++){
    const t=.51+l*.145+random()*.08;
    const p=end.clone().multiplyScalar(t);
    const b=a+l*2.4+.55*random(),x=Math.cos(b),z=Math.sin(b);
    const axis=vec(.048*u*r+x*.072,.135+random()*.125,.048*v*r+z*.072);
    if(spikes)axis.y*=.73;
    const size=(spikes?.049:petal?.082:.065)*(.72+.56*random());
    const right=vec(-z,.52*random()-.26,x).multiplyScalar(size);
    const n=vec(u*r+.24*x,.55+random()*.42,v*r+.24*z).normalize();
    const c=base.clone().lerp(tip,random()*.65);
    spray(p,right,axis,n,c,(.36+t*.69)*(.74+.35*random()),petal&&!spikes?.5:0,0);
   }
  }
  // Offset flower heads from the leaf tips. Short overlapping discs form
  // a dome on hydrangeas, while lavender and sage have vertical racemes.
  if(petal){
   const count=spikes?57:13;
   for(let j=0;j<count;j++){
    const a=j*2.4+random()*.5,u=Math.cos(a),v=Math.sin(a),r=Math.sqrt((j+.4)/count);
    const y=(spikes?.89:.84)-r*r*(spikes?.22:.27)+random()*.15;
    const p=vec(u*r*.35,y,v*r*.35),n=vec(u*.42,1,v*.42).normalize();
    const i=vertex(p.clone().multiplyScalar(.36),n,base,.6);
    vertex(p.clone().multiplyScalar(.36).add(vec(-v*.009,0,u*.009)),n,base,.67);
    vertex(p,n,tip,.9);idx.push(i,i+1,i+2);
    const c=petal.clone().lerp(tip,spikes?0:.12*random()).multiplyScalar(.92+.38*random());
    if(spikes){
     const w=(kind==='sage'?.023:.014)*(.72+random()*.65),h=.14+.13*random();
     for(const b of [a,a+Math.PI/2]){
      spray(p.clone().add(vec(0,-h*.9,0)),vec(-Math.sin(b)*w,0,Math.cos(b)*w),
        vec(u*.03,h,v*.03),n,c,1.1,0,.5);
     }
    }else{
     const w=.081+.038*random();
     for(let k=0;k<4;k++){
      const b=a+k*Math.PI/2,x=Math.cos(b),z=Math.sin(b);
      const normal=vec(x,.8,z).normalize();
      spray(p.clone().add(vec(x*w*.77,-w*.9,z*w*.77)),vec(-z*w*.84,0,x*w*.84),
       vec(-x*w*.48,w*1.7,-z*w*.48),normal,c,1.08,0,.5);
     }
     spray(p.clone().add(vec(0,w*.65,-w)),vec(w,0,0),vec(0,0,w*2),vec(0,1,0),c,1.06,0,.5);
    }
   }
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

// Four cutout sprays share one texture. Keep a margin around the quadrants
// and bake a central rib and two gently different faces into each leaf.
export async function treeAtlas(doc){
 let seed=22319;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const svg=['<svg xmlns="http://www.w3.org/2000/svg" width="768" height="768" viewBox="0 0 1024 1024">'];
 for(let kind=0;kind<4;kind++){
  const pine=kind===2,narrow=kind===1;
  svg.push('<g transform="translate('+(kind%2*512)+' '+(kind>>1)*512+')">');
  svg.push('<path d="M252 496 Q270 240 237 42" fill="none" stroke="#998161" stroke-width="8"/>');
  const count=pine?17:10;
  for(let i=0;i<count;i++)for(const side of [-1,1]){
   const t=i/count,len=(200-112*t*t)*(.76+random()*.3);
   const tilt=side*(54-27*t+random()*35);
   const y=452-(pine?373:313)*t-33*random();
   svg.push('<g transform="translate('+(254-12*t*t)+' '+y+') rotate('+tilt+')">',
     '<path d="M0 0V-'+len+'" stroke="#aa9369" stroke-width="4"/>');
   for(let j=0;j<(pine?13:7);j++){
    const at=(.14+.84*j/(pine?13:7))*len;
    const angle=(j%2?1:-1)*(pine?31:52)*(random()*.44+.73);
    const w=pine?4.3:narrow?14:20,l=(pine?53:narrow?66:59)*(.68+random()*.61);
    const v=Math.round(156+52*t+45*random());
    const hue=val=>'rgb('+val+','+Math.min(255,val+5)+','+(val-12)+')';
    svg.push('<g transform="translate(0 '+(-at)+') rotate('+angle+')">',
      '<path d="M0 0 Q'+(-w*1.58)+' '+(-l*.6)+' 0 '+(-l)+' Q'+(w*1.58)+' '+(-l*.64)+' 0 0" fill="'+hue(v)+'"/>',
      '<path d="M0 0 Q'+(w*1.58)+' '+(-l*.64)+' 0 '+(-l)+'" fill="'+hue(v-38)+'"/>');
    if(!pine)svg.push('<path d="M0 1V-'+(l*.93)+'" stroke="#f1efcb" stroke-width="1.6"/>');
    svg.push('</g>');
   }
   svg.push('</g>');
  }
  // A few small highlights break up the dogwood crown.
  if(kind===3)for(let j=0;j<13;j++){
   const x=110+random()*288,y=92+random()*314;
   svg.push('<g transform="translate('+x+' '+y+') rotate('+(random()*90)+')">');
   for(let k=0;k<4;k++)svg.push('<ellipse rx="9" ry="13" cy="-10" transform="rotate('+(90*k)+')" fill="#fff1ee"/>');
   svg.push('<circle r="4" fill="#bd8b42"/></g>');
  }
  svg.push('</g>');
 }
 const image=await sharp(Buffer.from(svg.join('')+'</svg>')).png().toBuffer();
 return doc.createTexture('Orchard sprays').setMimeType('image/png').setImage(image);
}
