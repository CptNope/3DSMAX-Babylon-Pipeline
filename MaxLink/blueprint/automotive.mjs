// Cut the approved one-piece SUV in local inches (+Z toward the hood).
// Retain the original curved surfaces, splitting triangles at the window
// perimeters. A material change alone leaves opaque bodywork behind glass.
export function cabin(doc,body,{mesh,box,finish,rod,rail,gasket}){
 const keys=['POSITION','TEXCOORD_0','NORMAL','TANGENT'],attrs=keys.map(k=>body.getAttribute(k));
 const source=body.getIndices().getArray(),vertices=[],indices=[],cache=new Map();
 const front=[],rear=[];
 const point=i=>{
  if(!cache.has(i)){
   const v=attrs.flatMap(a=>a.getElement(i,[]));
   for(let k=0;k<3;k++)v[k]/=.0254;
   cache.set(i,v);
  }
  return cache.get(i);
 };
 function split(poly,dist){
  const inside=[],outside=[];
  for(let i=0;i<poly.length;i++){
   const a=poly[i],b=poly[(i+1)%poly.length],u=dist(a),v=dist(b);
   if(u>=0)inside.push(a);
   if(u<=0)outside.push(a);
   if(u*v<0){
    const t=u/(u-v),p=a.map((x,k)=>x+t*(b[k]-x));
    inside.push(p);outside.push(p);
   }
  }
  return [inside,outside];
 }
 const apertures=[];
 for(const s of [-1,1]){
  const side=([x,y])=>s*x+.38*(y-50)-31;
  apertures.push([front,[side,([x])=>35.3-s*x,([,y,z])=>y-49.5+.017*z,([,y])=>66.3-y,
   ([,y,z])=>z+6.4+.18*(y-50),([,y,z])=>34.5-z-1.26*(y-50),([,y,z])=>31-z-.42*(y-50)]]);
  apertures.push([rear,[side,([,y,z])=>y-49.6+.041*z,([,y,z])=>66.9-y+.035*z,
   ([,y,z])=>-11.6-z-.18*(y-50),([,y,z])=>z+66-.94*(y-52),([,y,z])=>z+60-2.3*(y-61)]]);
  rail.push(rod([s*33.85,50.1,29],[s*35.7,50.1,-8],.44),
    rod([s*35.7,50.1,-8],[s*34.5,52.45,-65],.44));
 }
 apertures.push([front,[([,y])=>y-51.75,([,y])=>66.9-y,([,y,z])=>z+1.65*(y-52)-36,
  ...[-1,1].map(s=>([x,y])=>29.8-.38*(y-52)-s*x)]]);
 apertures.push([rear,[([,y])=>y-49,([,y])=>63-y,([,,z])=>-74-z,
  ...[-1,1].map(s=>([x,y])=>25.4-.39*(y-49)-s*x)]]);
 function emit(poly,dest){
  for(let j=2;j<poly.length;j++){
   const tri=[poly[0],poly[j-1],poly[j]];
   if(dest){
    for(const p of tri)dest.push(p);
   }else for(const v of tri){
    if(v.index===undefined){v.index=vertices.length;vertices.push(v);}
    indices.push(v.index);
   }
  }
 }
 for(let i=0;i<source.length;i+=3){
  let bodyParts=[[point(source[i]),point(source[i+1]),point(source[i+2])]];
  if(bodyParts[0].some(p=>p[1]>48)&&bodyParts[0].some(p=>p[1]<68)){
   for(const [dest,planes] of apertures){
    const next=[];
    for(let poly of bodyParts){
     if(planes.some(f=>poly.every(p=>f(p)<=0))){next.push(poly);continue;}
     for(const f of planes){
      const [inside,outside]=split(poly,f);
      if(outside.length>=3)next.push(outside);
      poly=inside;
      if(poly.length<3)break;
     }
     emit(poly,dest);
    }
    bodyParts=next;
   }
  }
  for(const poly of bodyParts)emit(poly);
 }
 const unit=(v,start)=>{
  const a=v.slice(start,start+3),len=Math.hypot(...a);
  if(len<1e-6)throw Error('Degenerate vehicle normal');
  return a.map(n=>n/len);
 };
 for(const v of vertices){
  v.splice(5,3,...unit(v,5));v.splice(8,3,...unit(v,8));v[11]=v[11]<0?-1:1;
 }
 for(const [j,a] of attrs.entries()){
  const start=[0,3,5,8][j],size=a.getElementSize();
  a.setArray(Float32Array.from(vertices.flatMap(v=>v.slice(start,start+size)),n=>j===0?n*.0254:n));
 }
 body.getIndices().setArray((vertices.length<65536?Uint16Array:Uint32Array).from(indices));
 function pane(name,points,alpha){
  if(!points.length)throw Error('Missing '+name);
  const material=finish(name,0x172132,.085).setAlphaMode('BLEND').setDoubleSided(true);
  // Preserve the authored tint when the HDR viewer swaps generic glass.
  material.setExtras({maxLinkGlass:'light'}).setBaseColorFactor([.005,.007,.014,alpha]);
  const p=doc.createPrimitive().setMaterial(material);
  const accessor=(type,values)=>doc.createAccessor().setBuffer(attrs[0].getBuffer()).setType(type).setArray(values);
  p.setAttribute('POSITION',accessor('VEC3',Float32Array.from(points.flatMap(v=>v.slice(0,3)),n=>n*.0254)));
  p.setAttribute('NORMAL',accessor('VEC3',Float32Array.from(points.flatMap(v=>unit(v,5)))));
  p.setIndices(accessor('SCALAR',Uint32Array.from(points,(_,i)=>i)));
  return doc.createMesh(name).addPrimitive(p);
 }
 // Close the cabin on all opaque sides. Leave uninterrupted sightlines
 // across the front seats and through the windscreen above the dash.
 const seats=[];
 for(const s of [-1,1]){
  for(const z of [-43,-4]){
   seats.push(box(19,24,5,0,0,0,2).rotateX(-.18).translate(s*14,38,z),
     box(10,7.4,4.6,s*14,54.6,z-2.4,1.8));
   for(const dx of [-3,3])rail.push(rod([s*14+dx,49,z-2],[s*14+dx,53,z-2],.27));
  }
  gasket.push(box(2.5,19,89,s*32,39.8,-16,1),
    box(3.8,22,5.6,0,0,0,.5).rotateZ(s*.33).translate(s*30,56,-10));
 }
 gasket.push(box(61,14,109,0,29,-18),box(57,7,18,0,45,31,1.5),
  box(49,2.5,79,0,68,-25,1),box(55,10,19,0,42,-68,1));
 return [pane('Cabin glass',front,.31),pane('Privacy glass',rear,.94),
  mesh(finish('Seat leather',0x403b37,.73),...seats)];
}
