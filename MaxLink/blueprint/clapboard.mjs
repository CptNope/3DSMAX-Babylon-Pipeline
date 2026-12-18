// The snapshot stores each straight window/door infill as a six-face box.
// Match its large vertical faces to the adjacent wall strips in model space.
// The angled bay and splayed porch frames have their own measured cuts.
import fs from 'node:fs';
import sharp from 'sharp';

const inch=.0254;
function faces(p){
 const pos=p.getAttribute('POSITION'),norm=p.getAttribute('NORMAL'),idx=p.getIndices().getArray(),out=[];
 for(let k=0;k<idx.length;k+=6){
  const ids=[...new Set(idx.slice(k,k+6))];
  const n=norm.getElement(ids[0],[]);
  const depth=[0,2].find(axis=>Math.abs(n[axis])===1);
  if(depth===undefined||ids.length!==4)continue;
  const axis=2-depth,points=ids.map(i=>pos.getElement(i,[]));
  const range=d=>[Math.min(...points.map(v=>v[d])),Math.max(...points.map(v=>v[d]))];
  const [lo,hi]=range(axis),[floor,top]=range(1),[plane,end]=range(depth);
  if(plane!==end||hi-lo<2*inch||top-floor<5*inch)continue;
  out.push({ids,corners:points.map(v=>[v[axis],v[1]]),axis,depth,sign:n[depth],plane,lo,hi,floor,top,box:Math.floor(k/36)});
 }
 return out;
}
function matches(panel,walls){
 return walls.filter(w=>panel.axis===w.axis&&panel.sign===w.sign&&
  Math.abs(panel.plane-w.plane)<.1*inch&&Math.min(w.top,panel.top)-Math.max(w.floor,panel.floor)>inch&&
  Math.min(w.hi,panel.hi)-Math.max(w.lo,panel.lo)>.01*inch);
}
export function fitClapboard(shell,joinery){
 const walls=faces(shell),panels=faces(joinery),seams=[];
 const pos=joinery.getAttribute('POSITION'),uv=joinery.getAttribute('TEXCOORD_0');
 const indices=joinery.getIndices().getArray();
 for(const panel of panels){
  const adjacent=matches(panel,walls);
  if(adjacent.length!==2)throw Error('Check clapboard jambs '+panel.box);
  const [left,right]=adjacent.sort((a,b)=>a.lo-b.lo);
  if(left.plane!==right.plane||left.hi>=right.lo||left.hi-panel.lo>inch||panel.hi-right.lo>inch)
   throw Error('Check wall opening '+panel.box);
  seams.push({panel,wall:left,side:1},{panel,wall:right,side:-1});
  // Move each end on all six faces, including hidden returns. Never split
  // a vertex, change the atlas layout or move the fixed walls.
  const start=panel.box*36,ids=new Set(indices.slice(start,start+36));
  if(ids.size!==24)throw Error('Unexpected clapboard topology');
  for(const i of ids){
   const v=pos.getElement(i,[]),d=panel.depth,a=panel.axis;
   if(v[d]!==panel.plane)continue;
   v[d]=left.plane;
   v[a]=v[a]<(panel.lo+panel.hi)/2?left.hi:right.lo;
   pos.setElement(i,v);
   if(panel.ids.includes(i))uv.setElement(i,[(a===2?-1:1)*v[a]/(48*inch),-v[1]/(48*inch)]);
  }
 }
 if(seams.length!==172||faces(joinery).some(p=>matches(p,walls).length))
  throw Error('Check Blueprint window and door siding overlaps');
 return seams;
}

// The original bake contains false occlusion where two co-planar panels
// occupied the same space. Reconstruct the narrow band between their clean
// samples at equal world heights. Work in the published copy only.
function chart(face,start,uv,size,side){
 const corner=(right,top)=>{
  const j=face.corners.findIndex(([x,y])=>x===(right?face.hi:face.lo)&&y===(top?face.top:face.floor));
  if(j<0)throw Error('Nonrectangular clapboard chart');
  const i=2*(start+face.ids[j]);
  return [Math.floor(uv[i]*size),Math.floor(uv[i+1]*size)];
 };
 const origin=corner(side>0,false);
 const delta=p=>p.map((v,k)=>v-origin[k]);
 const x=delta(corner(side<0,false)),y=delta(corner(side>0,true));
 if(x[0]*x[1]||y[0]*y[1]||x[0]*y[0]+x[1]*y[1])throw Error('Check siding chart orientation');
 const rows=Math.hypot(...y),width=Math.hypot(...x);
 if(rows<2||width<2)throw Error('Check siding chart size');
 const base=3*(size*origin[1]+origin[0]);
 const stride=v=>3*(size*Math.sign(v[1])+Math.sign(v[0]));
 const across=stride(x),up=stride(y);
 return {rows,band:Math.min(5,Math.floor(width/2)),
  height:r=>face.floor+(face.top-face.floor)*r/rows,
  row:h=>rows*(h-face.floor)/(face.top-face.floor),
  offset:(r,c)=>base+r*up+c*across};
}
function bridge(source,dest,a,b,bottom,top){
 for(let i=0;i<=a.rows;i++){
  const h=a.height(i);
  if(h<bottom||h>top)continue;
  const row=Math.max(0,Math.min(b.rows,b.row(h))),j=Math.floor(row),t=row-j;
  const own=a.offset(i,a.band),near=b.offset(j,b.band),far=b.offset(Math.min(b.rows,j+1),b.band);
  // Leave a short transition at the sill and head, where contact is real.
  const weight=Math.min(1,Math.min(h-bottom,top-h)/(4*inch));
  for(let c=0;c<a.band;c++){
   const k=a.offset(i,c),w=.5*(1-c/a.band);
   for(let ch=0;ch<3;ch++){
    const other=source[near+ch]*(1-t)+source[far+ch]*t;
    const value=source[own+ch]*(1-w)+other*w;
    dest[k+ch]=Math.round(source[k+ch]*(1-weight)+value*weight);
   }
  }
 }
}
export async function blendClapboard(seams,info,file){
 const uv=new Float32Array(Uint8Array.from(fs.readFileSync(file('light-uv.bin'))).buffer);
 const start=name=>info.receivers.find(r=>r.name===name).start;
 for(const [name,key] of [['light.png','bytes'],['evening.webp','eveningBytes']]){
  const path=file(name);
  const {data,info:raw}=await sharp(fs.readFileSync(path)).raw().toBuffer({resolveWithObject:true});
  if(raw.width!==info.size||raw.height!==info.size||raw.channels!==3)throw Error('Check atlas '+name);
  const result=Buffer.from(data);
  for(const {panel,wall,side} of seams){
   const a=chart(panel,start('Joinery siding'),uv,info.size,-side);
   const b=chart(wall,start('Shell siding'),uv,info.size,side);
   const bottom=Math.max(panel.floor,wall.floor),top=Math.min(panel.top,wall.top);
   bridge(data,result,a,b,bottom,top);
   bridge(data,result,b,a,bottom,top);
  }
  const image=sharp(result,{raw});
  const bytes=await (key==='bytes'?image.png():image.webp({lossless:true})).toBuffer();
  fs.writeFileSync(path,bytes);
  info[key]=bytes.length;
 }
}

// The outer faces of straight jambs sat exactly on the siding. Bring the
// frame an eighth of an inch forward, leaving the glass and opening fixed.
export function revealJambs(shell,trim){
 const walls=faces(shell);
 const pos=trim.getAttribute('POSITION'),idx=trim.getIndices().getArray();
 let count=0;
 for(let k=0;k+36<=idx.length;k+=6){
  const ids=new Set(idx.slice(k,k+36));
  if(ids.size!==24)continue;
  const points=Array.from(ids,i=>pos.getElement(i,[]));
  const min=[0,1,2].map(d=>Math.min(...points.map(v=>v[d])));
  const max=[0,1,2].map(d=>Math.max(...points.map(v=>v[d])));
  const span=d=>(max[d]-min[d])/inch;
  const axis=span(0)<span(2)?0:2,depth=2-axis;
  if(Math.abs(span(axis)-1.5)>.002||span(1)<40||span(depth)<7.7||span(depth)>7.9)continue;
  const wall=walls.find(w=>w.axis===axis&&Math.abs(w.plane-(w.sign>0?max:min)[depth])<.001*inch&&
   Math.min(w.hi,max[axis])-Math.max(w.lo,min[axis])>.2*inch&&
   Math.min(w.top,max[1])-Math.max(w.floor,min[1])>10*inch);
  if(!wall)continue;
  for(const i of ids){
   const v=pos.getElement(i,[]);
   if(Math.abs(v[depth]-wall.plane)>.001*inch)continue;
   v[depth]+=wall.sign*inch/8;
   pos.setElement(i,v);
  }
  count++;k+=30;
 }
 if(count!==34)throw Error('Check window jambs '+count);
}
