// Repair the frozen public mesh in the measured inch coordinate system.
// Replace whole faces in their existing batches so layer controls still work.
import * as T from 'three';
const inch=.0254;
function patch(doc,name,boxes,add){
 const p=doc.getRoot().listNodes().find(n=>n.getName()===name).getMesh().listPrimitives()[0];
 const a=p.getAttribute('POSITION'),b=p.getAttribute('NORMAL'),t=p.getAttribute('TEXCOORD_0');
 const indices=p.getIndices(),old=indices.getArray(),pos=[],norm=[],uv=[],tri=[],used=new Map();
 const hits=boxes.map(()=>0);
 for(let i=0;i<old.length;i+=3){
  const ids=old.subarray(i,i+3);
  const match=boxes.findIndex(bounds=>ids.every(j=>{
   const [x,y,z]=a.getElement(j,[]);
   return [x,-z,y].every((v,k)=>Math.min(Math.abs(v/inch-bounds[k]),Math.abs(v/inch-bounds[k+3]))<.005);
  }));
  if(match>=0){hits[match]++;continue;}
  for(const j of ids){
   if(!used.has(j)){
    used.set(j,pos.length/3);
    pos.push(...a.getElement(j,[]));norm.push(...b.getElement(j,[]));uv.push(...t.getElement(j,[]));
   }
   tri.push(used.get(j));
  }
 }
 if(hits.some(n=>n!==12))throw Error('Check envelope '+name+' '+hits);
 for(const shape of add){
  const g=shape.index?shape.toNonIndexed():shape;
  const v=g.attributes.position;
  for(let i=0;i<v.count;i++){
   tri.push(pos.length/3);
   pos.push(v.getX(i)*inch,v.getY(i)*inch,v.getZ(i)*inch);
   norm.push(...g.attributes.normal.array.subarray(i*3,i*3+3));
   uv.push(v.getX(i)/48,-v.getY(i)/48);
  }
 }
 a.setArray(Float32Array.from(pos));b.setArray(Float32Array.from(norm));t.setArray(Float32Array.from(uv));
 indices.setArray((pos.length/3>65535?Uint32Array:Uint16Array).from(tri));
}
const box=(x,n,h,w,d,r)=>new T.BoxGeometry(w,r,d).translate(x,h,-n);
function section(n,depth,profile){
 const shape=new T.Shape(profile.map(p=>new T.Vector2(...p)));
 return new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false}).translate(0,0,-n-depth);
}
export function roof(doc){
 const p=doc.getRoot().listNodes().find(n=>n.getName()==='Shell roof').getMesh().listPrimitives()[0];
 const a=p.getAttribute('POSITION'),normal=p.getAttribute('NORMAL'),idx=p.getIndices().getArray();
 // The short west hip pitches east, while the adjoining front plane pitches north.
 const moved=new Set();
 for(let i=0;i<a.getCount();i++){
  const [x,y,z]=a.getElement(i,[]);
  if(Math.abs(x/inch+192)<.002&&Math.abs(z)<.00001&&y/inch>140&&y/inch<146){
   a.setElement(i,[x,(y/inch>143?116:111)*inch,z]);moved.add(i);
  }
 }
 const vertex=j=>new T.Vector3().fromArray(a.getArray(),3*j);
 for(let i=0;i<idx.length;i+=3){
  const ids=idx.subarray(i,i+3);
  if(!ids.some(k=>moved.has(k)))continue;
  const [v,b,c]=Array.from(ids,vertex);
  const n=b.sub(v).cross(c.sub(v)).normalize().toArray();
  for(const k of ids)normal.setElement(k,n);
 }
 // Five-sided end board follows the 1:4 upper roof, not the bounding box.
 // Return the eaves across exposed ceiling edges and close the gap at the balcony.
 patch(doc,'Joinery trim',[
  [98,481.3,217,178,482,242.4],[170.02,476.73,226.5,172.32,481.17,228],
  [171.12,476.73,224.4,172.32,481.17,226.6]
 ],[
  box(171.1,478.95,221.4,2.2,4.44,1.2),
  // Raked soffits cover the exposed metal underside of the three gables.
  ...[-1,1].flatMap(sign=>[section(484,12,[[0,341.55],[110*sign,231.55],
    [110*sign,230.4],[0,340.4]]),
   ...[-1,1].map(side=>section(0,12,[[0,341.55],[110*sign,231.55],
    [110*sign,230.4],[0,340.4]]).rotateY(Math.PI/2).translate(side>0?206:-194,0,-98))]),
  section(481.3,.7,[[98,217],[178,217],[178,224.4],[106,242.4],[98,242.4]]),
  box(174.98,339,219.62,6,286,5.26),
  box(138,479,116.12,80,6,8),
  box(178.4,339,116.12,.8,286,8.2),
  box(279,281.95,109.75,8,11.9,1.5),
  box(234.5,281.98,109.75,80.9,11.96,1.5),
  box(186.1,242,110,16.2,92,1.8),
  box(186,242,115,16,92,8.25),
  box(193.95,242,127.55,1.4,92,27.35),
  section(275.8,1.2,[[194,109.5],[282.9,109.5],[282.9,111.25],[194,140.95]]),
  section(288,1,[[194,140.35],[283,110.65],[283,116.25],[194,145.95]]),
  section(276,1,[[178,109],[195,109],[195,119.1],[178,119.1]]),
  box(-192.4,-44.5,113,.8,89,6),
  // Box the exposed ends of the rear wing and garage soffits.
  box(-103.6,351,232,12.8,286,1.4),box(104,491.5,232,12,9,1.4),
  box(-144,635,109.2,12,298,1.25),box(160,636,109.2,12,296,1.25)
 ]);
 const cylinder=(top,base,lo,hi)=>new T.CylinderGeometry(top,base,hi-lo,32).translate(-6,(lo+hi)/2,-462.5);
 const fittings=[cylinder(5,5,338,382),cylinder(6.2,6.2,381.5,382.5),
  cylinder(8.5,8.5,384,384.55),cylinder(.8,8.5,384.55,388),cylinder(5.5,7,348,351)];
 for(const sign of [-1,1])fittings.push(box(-6+sign*4.9,462.5,383,.6,1.8,2.6));
 patch(doc,'Joinery metal',[
  [-11,457.5,338,-1,467.5,382],[-14.5,454,384,2.5,471,388],[-12.2,456.3,381.5,.2,468.7,382.5]
 ],fittings);
}
