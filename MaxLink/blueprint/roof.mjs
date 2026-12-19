// Repair the frozen public mesh in the measured inch coordinate system.
// Replace whole faces in their existing batches so layer controls still work.
import * as T from 'three';
const inch=.0254;
function patch(doc,name,boxes,add,aprons=false){
 const p=doc.getRoot().listNodes().find(n=>n.getName()===name).getMesh().listPrimitives()[0];
 const a=p.getAttribute('POSITION'),b=p.getAttribute('NORMAL'),t=p.getAttribute('TEXCOORD_0');
 const indices=p.getIndices(),old=indices.getArray(),pos=[],norm=[],uv=[],tri=[],used=new Map();
 const hits=boxes.map(()=>0);
 let removed=0;
 for(let i=0;i<old.length;i+=3){
  const ids=old.subarray(i,i+3);
  if(aprons&&ids.every(j=>{
   const [x,h,n]=a.getElement(j,[]).map(v=>v/inch);
   return (Math.abs(h)<.001||Math.abs(h-36)<.001)&&
    (x>=-178&&x<=-176.7&&-n>197&&-n<478||x>=-172.01&&x<-141&&-n>483.4&&-n<484.8);
  })){removed++;continue;}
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
 if(aprons&&removed!==9*12)throw Error('Check sunroom aprons '+removed);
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
// Slide both ends of the west clapboard lap behind the chimney. Preserve
// the chart layout, vertex order and vertical board spacing of the bake.
function chimneyLap(doc){
 const p=doc.getRoot().listNodes().find(n=>n.getName()==='Shell siding').getMesh().listPrimitives()[0];
 const pos=p.getAttribute('POSITION'),uv=p.getAttribute('TEXCOORD_0'),idx=p.getIndices().getArray();
 const ends=new Map();
 for(let i=0;i<idx.length;i+=3){
  const ids=idx.subarray(i,i+3);
  if(!ids.every(j=>{
   const [x,y]=pos.getElement(j,[]);
   return x/inch>=-194.751&&x/inch<=-193.999&&y/inch>=119.99&&y/inch<=240.01;
  }))continue;
  for(const j of ids){
   const n=-pos.getElement(j,[])[2]/inch;
   if(Math.abs(n-125.237)<.002)ends.set(j,109.2);
   if(Math.abs(n-126.737)<.002)ends.set(j,111);
  }
 }
 if(ends.size!==24)throw Error('Check chimney siding lap '+ends.size);
 for(const [j,n] of ends){
  const [x,y,z]=pos.getElement(j,[]),[u,v]=uv.getElement(j,[]);
  pos.setElement(j,[x,y,-n*inch]);
  if(Math.abs(u+z/inch/48)<.001)uv.setElement(j,[n/48,v]);
 }
}
// The measured window frames are slightly splayed. The nine aprons were
// classified as trim in the snapshot. Remove the individual infills and
// wrap continuous courses around the west and north faces of the sunroom.
function sunroom(doc){
 const root=doc.getRoot(),buffer=root.listBuffers()[0];
 const material=root.listNodes().find(n=>n.getName()==='Shell siding').getMesh().listPrimitives()[0].getMaterial();
 const pos=[],normal=[],uv=[],indices=[];
 // End each run inside a corner board. Keep the height phase of the main
 // siding map and leave the independently baked interior plaster intact.
 for(const [bottom,top] of [[5.8,34.45],[101.2,115.4]]){
  const h=(top+bottom)/2;
  for(const g of [box(-177.85,340.75,h,2.5,286.5,top-bottom),
                   box(-158.5,484.25,h,40.8,2.5,top-bottom)]){
   const v=g.toNonIndexed().attributes;
   for(let i=0;i<v.position.count;i++){
    const x=v.position.getX(i),y=v.position.getY(i),z=v.position.getZ(i);
    indices.push(indices.length);
    pos.push(x*inch,y*inch,z*inch);
    normal.push(...v.normal.array.subarray(i*3,i*3+3));
    uv.push((Math.abs(v.normal.getX(i))>.5?-z:x)/48,-y/48);
   }
  }
 }
 const p=doc.createPrimitive().setMaterial(material);
 for(const [key,size,array] of [['POSITION',3,pos],['NORMAL',3,normal],['TEXCOORD_0',2,uv]])
  p.setAttribute(key,doc.createAccessor().setBuffer(buffer).setType('VEC'+size).setArray(Float32Array.from(array)));
 p.setIndices(doc.createAccessor().setBuffer(buffer).setType('SCALAR').setArray(Uint16Array.from(indices)));
 root.listScenes()[0].addChild(doc.createNode('Shell sunroom siding')
  .setMesh(doc.createMesh('Sunroom clapboard').addPrimitive(p)));
}

// The snapshot stored sloping drain segments as axis-aligned bounds.
// Recover each centreline from the two pipe collars. Keep the original
// vertical runs and use the same metal material for the bends.
function drains(doc){
 const boxes=[],pipes=[];
 const p=doc.getRoot().listNodes().find(n=>n.getName()==='Joinery metal').getMesh().listPrimitives()[0];
 const pos=p.getAttribute('POSITION'),ids=p.getIndices().getArray();
 const bounds=[];
 for(let i=0;i+36<=ids.length;i+=36){
  const corners=Array.from(ids.slice(i,i+36),j=>{
   const [x,y,z]=pos.getElement(j,[]);return [x/inch,-z/inch,y/inch];
  });
  const extreme=fn=>[0,1,2].map(k=>fn(...corners.map(v=>v[k])));
  bounds.push([...extreme(Math.min),...extreme(Math.max)]);
 }
 function locate(a,b){
  const found=bounds.filter(box=>a.every((w,k)=>Math.abs(box[k]+box[k+3]-w-b[k])<.03)&&box[5]-box[2]>6);
  if(found.length!==1)throw Error('Check downspout offset '+a);
  boxes.push(found[0]);
 }
 const bend=(a,b)=>{
  const v=([x,n,h])=>new T.Vector3(x,h,-n);
  const start=v(a),end=v(b),delta=end.clone().sub(start),mid=start.lerp(end,.5);
  const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.clone().normalize());
  pipes.push(new T.CylinderGeometry(1.46,1.46,delta.length()+.55,16)
   .applyQuaternion(q).translate(mid.x,mid.y,mid.z));
 };
 for(const [x,n,h,u,v,z] of [
  [-202,-15.6,234.6,-196.4,6.5,222.06],[202,-15.6,234.6,196.4,6.5,222.06],
  [-202,211.6,234.6,-196.4,189,221.79],[-113.6,491,234.6,-100.4,481,225.49],
  [-153.6,779,109.8,-134.4,768.5,97.76],[169.6,779,109.8,154.6,768.5,99.73],
  [-193.6,486,113.9,-179.6,481,105.72],[194.6,485,217.05,181.8,484.5,210]
 ]){
  // Narrow selection around the diagonal only. Exclude the collars.
  const a=[x,n,h],b=[u,v,z];
  locate(a,b);
  // The west return now has a corner board. Set both elbows and
  // the straight leg clear of its face, leaving the gutter fixed.
  const setback=u===-179.6?2.65:0;
  bend(a,[u-setback,v,z]);
  const high=u===196.4||u===-100.4;
  const joint=[u,v,high?(u>0?153.5:158.5):-23];
  const end=[u+Math.sign(u)*3.536,v+(high?0:Math.sign(v-50)*3.536),joint[2]-5];
  locate(joint,end);
  joint[0]-=setback;end[0]-=setback;
  bend(joint,end);
 }
 let moved=0;
 for(let j=0;j<pos.getCount();j++){
  const [x,y,z]=pos.getElement(j,[]);
  if(Math.abs(x/inch+179.6)>1.51||Math.abs(-z/inch-481)>1.47||y/inch>107.23)continue;
  pos.setElement(j,[x-2.65*inch,y,z]);moved++;
 }
 if(moved!==72)throw Error('Check west downspout '+moved);
 patch(doc,'Joinery metal',boxes,pipes);
}

// Only lower the buried top edge. At x=-138.763 the garage roof is
// 119.85 in high. The original 120 in wall cap broke through the metal.
// Preserve vertex order, chart boundaries and the exposed lap spacing.
export function fitGarage(doc){
 for(const name of ['Shell siding','Joinery siding']){
  const p=doc.getRoot().listNodes().find(n=>n.getName()===name).getMesh().listPrimitives()[0];
  const pos=p.getAttribute('POSITION'),uv=p.getAttribute('TEXCOORD_0'),idx=p.getIndices().getArray();
  let count=0;
  // Include the two rear returns, leaving the triangular gable faces intact.
  for(let k=0;k+36<=idx.length;k+=6){
   const ids=new Set(idx.slice(k,k+36));
   if(ids.size!==24)continue;
   const corners=Array.from(ids,j=>pos.getElement(j,[]));
   const spans=corners.map(([x])=>Math.abs(x/inch-8));
   const end=corners.every(([,,z])=>-z/inch>771.9&&-z/inch<772.7)&&Math.max(...spans)>146.7;
   if((!end&&Math.min(...spans)<145.9)||Math.max(...spans)>146.8||
      corners.some(([,h,z])=>-z/inch<475||-z/inch>773||h/inch>120.001))continue;
   const cap=Array.from(ids).filter(j=>Math.abs(pos.getElement(j,[])[1]/inch-120)<.002);
   if(cap.length!==12)continue;
   for(const j of cap){
    const [x,,z]=pos.getElement(j,[]);
    pos.setElement(j,[x,119.35*inch,z]);
    uv.setElement(j,[uv.getElement(j,[])[0],-119.35/48]);
   }
   count++;k+=30;
  }
  if(count!==(name==='Shell siding'?8:4))throw Error('Check garage caps '+name+' '+count);
 }
}
export function roof(doc){
 sunroom(doc);
 drains(doc);
 chimneyLap(doc);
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
  box(183.1,242,110,22.2,92,1.8),
  box(186,242,115,16,92,8.25),
  box(193.95,242,127.55,1.4,92,27.35),
  section(275.8,1.2,[[194,109.5],[282.9,109.5],[282.9,111.25],[194,140.95]]),
  section(288,1,[[194,140.35],[283,110.65],[283,116.25],[194,145.95]]),
  section(276,1,[[178,109],[195,109],[195,119.1],[178,119.1]]),
  box(-192.4,-44.5,113,.8,89,6),
  // Return the horizontal soffit into the re-entrant corners of the T.
  box(0,-6,232,388,12,1.4),
  ...[-1,1].map(s=>box(s*145.75,202,232,96.5,12,1.4)),
  box(-184,340,114.8,12,300,1.2),
  // Sill, skirt and head returns to the corner of the sunroom.
  ...[[2.75,7.5],[35,2],[101.25,1.25]].flatMap(([h,r])=>[
   box(-178.3,340.75,h,3.5,286.9,r),box(-158.6,484.5,h,41.2,3,r)]),
  box(-178.2,483.4,57,4.2,5.5,116),
  // Cover the exposed lap edges between the splayed window casings.
  ...[229.5,265.4,301.4,337.4,373.4,409.4,445.4].map((n,i)=>
   box(-178.45,n,68.35,2.2,i%2?6.75:5.5,65.1)),
  // Close the projecting rake underneath, all the way back to the wall.
  // Above the garage the two pitches diverge. Return the end board down
  // to the lower roof instead of leaving a wedge beyond the gable wall.
  section(484.4,5.75,[[-190,114.36],[-98,145.06],[-98,143.86],[-190,113.16]]),
  section(484.85,6.1,[[-151.5,114.0],[-98,136.27],[-98,145.25],[-151.5,127.4]]),
  box(-98.3,487.65,140,1.1,6.5,10.2),
  // West lean-to, with a 1:3 closure tucked under the end fascia.
  section(483.5,1.5,[[-178,110],[-98,110],[-98,145.2],[-178,118.5]]),
  // Raked garage soffits follow the 5:12 pitch at both gable ends.
  ...[484,772].flatMap(n=>[-1,1].map(s=>section(n,n===484?1:12,
   [[8,174.55],[8+s*158,108.72],[8+s*158,107.62],[8,173.45]]))),
  // Box the exposed ends of the rear wing and garage soffits.
  box(-103.6,351,232,12.8,286,1.4),box(104,491.5,232,12,9,1.4),
  box(-144,635,109.2,12,298,1.25),box(160,636,109.2,12,296,1.25)
 ],true);
 // Turn zinc up the two chimney cheeks and lap it over the standing seam.
 patch(doc,'Joinery roof',[],[-1,1].map(s=>section(193.7,12.35,
  [[15,338.5],[15.25,338.5],[15.25,335],[18.25,332],[18.25,331.5],[14.9,334.85]]
   .map(([n,h])=>[s*n,h])).rotateY(Math.PI/2).translate(0,0,-98)));
 const cylinder=(top,base,lo,hi)=>new T.CylinderGeometry(top,base,hi-lo,32).translate(-6,(lo+hi)/2,-462.5);
 // Fold flashing over the lower 5:12 pitch where it meets the return.
 const apron=(lo,hi)=>[[-150.6,114.92+lo],[-98,136.84+lo],[-98,136.84+hi],[-150.6,114.92+hi]];
 const fittings=[section(490.8,4,apron(-.1,.24)),section(490.84,.35,apron(.1,3.2)),cylinder(5,5,338,382),cylinder(6.2,6.2,381.5,382.5),
  cylinder(8.5,8.5,384,384.55),cylinder(.8,8.5,384.55,388),cylinder(5.5,7,348,351)];
 for(const sign of [-1,1])fittings.push(box(-6+sign*4.9,462.5,383,.6,1.8,2.6));
 patch(doc,'Joinery metal',[
  [-11,457.5,338,-1,467.5,382],[-14.5,454,384,2.5,471,388],[-12.2,456.3,381.5,.2,468.7,382.5]
 ],fittings);
}
