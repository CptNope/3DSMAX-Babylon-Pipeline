// Original geometry for the Blueprint interiors. Dimensions are in inches.
// Model each part in Y-up coordinates with +Z facing the viewer.
import {leafAtlas,treeAtlas} from './planting.mjs';
import {grounds} from './grounds.mjs';
import {carriage} from './carriage.mjs';
import {cabin} from './automotive.mjs';
import {wetroom} from './wetroom.mjs';
import fs from 'node:fs';
import sharp from 'sharp';
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import * as MikkTSpace from 'three/examples/jsm/libs/mikktspace.module.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const inch=.0254, V=(...p)=>new T.Vector3(...p);
const box=(w,h,d,x,y,z,r=0)=> (r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d)).translate(x,y,z);
const round=(top,bottom,h,x,y,z,n=24)=>new T.CylinderGeometry(top,bottom,h,n).translate(x,y,z);
function rod(a,b,r,s=r,sides=12){
 const v=V(...b).sub(V(...a)),c=V(...a).lerp(V(...b),.5);
 return new T.CylinderGeometry(s,r,v.length(),sides,1,sides<8).applyQuaternion(
  new T.Quaternion().setFromUnitVectors(V(0,1,0),v.normalize())).translate(...c.toArray());
}
const curve=(points,r)=>new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>V(...p))),32,r,10);
const half=Math.PI/2;

export async function detail(doc,objects,placed){
 await MikkTSpace.ready;
 const root=doc.getRoot(),scene=root.listScenes()[0],buffer=root.listBuffers()[0];
 const props=root.listNodes().filter(n=>n.getName()==='Prop');
 const finish=(name,rgb,rough=.68,metal=0)=>doc.createMaterial(name)
   .setBaseColorFactor([...new T.Color(rgb).toArray(),1]).setMetallicFactor(metal).setRoughnessFactor(rough);
 const mat=name=>root.listMaterials().find(m=>m.getName()===name);
 const oak=mat('oak_veneer_01'),cream=finish('Ivory canvas',0xf5ead7,.92);
 const nut=oak.clone().setName('Oiled walnut').setBaseColorFactor([.53,.26,.15,1]);
 const golden=mat('wooden_floor_02').clone().setName('Maple boards').setBaseColorFactor([.98,.85,.59,1]);
 const espresso=oak.clone().setName('Dark walnut').setBaseColorFactor([.103,.052,.034,1]);
 const steel=finish('Polished nickel',0xd8d6cd,.22,.75),basin=finish('Fireclay',0xf7f4ea,.26);
 const quartz=finish('Warm quartz',0xf4efe2,.5),iron=mat('Cast iron'),ink=finish('Soapstone',0x3b3939,.87);
 const wool=finish('Oatmeal wool',0xb6a899,.95),flax=finish('Stonewashed flax',0xaba090,.96);
 const linen=mat('rough_linen');
 for(const f of [wool,flax,cream])f.setBaseColorTexture(linen.getBaseColorTexture());
 function mesh(material,...geos){
  const g=mergeGeometries(geos.map(g=>g.index?g.toNonIndexed():g));
  const pos=g.attributes.position,uv=g.attributes.uv,n=g.attributes.normal;
  for(let i=0;i<pos.count;i++){
   const tile=[cream,flax,wool,linen].includes(material)||material.getName()==='Ivory voile'?11:material===golden?51:39;
   uv.setXY(i,(Math.abs(n.getX(i))>.7?pos.getZ(i):pos.getX(i))/tile,
    (Math.abs(n.getY(i))>.7?pos.getZ(i):-pos.getY(i))/tile);
  }
  g.scale(inch,inch,inch);
  const p=doc.createPrimitive().setMaterial(material);
  for(const [key,a] of [['POSITION',pos],['TEXCOORD_0',uv],['NORMAL',n]]){
   p.setAttribute(key,doc.createAccessor().setType(a.itemSize===3?'VEC3':'VEC2').setBuffer(buffer).setArray(a.array));
  }
  p.setIndices(doc.createAccessor().setType('SCALAR').setBuffer(buffer).setArray(
    (pos.count<65536?Uint16Array:Uint32Array).from({length:pos.count},(_,i)=>i)));
  return doc.createMesh(material.getName()).addPrimitive(p);
 }
 function place(label,x,north,base,a,...parts){
  const item=objects.get(label);
  if(!item||placed.has(label)||item.props.length>parts.length)throw Error('Check '+label);
  placed.add(label);
  parts.forEach((m,i)=>{
   let node=props[item.props[i]];
   if(!node){
    node=doc.createNode('Prop');scene.addChild(node);
    item.props.push(props.length);props.push(node);
   }
   node.setMesh(m).setTranslation([inch*x,inch*base,-inch*north]).setScale([1,1,1])
    .setRotation([0,Math.sin(a/2),0,Math.cos(a/2)]);
  });
  return props[item.props[0]];
 }
 // Hard, flat faces show small reconstruction errors in a reflection.
 // Preserve the generated cooker grates, oven, door glass and appliance
 // shells. Recess the uneven controls and doors behind machined fronts.
 function fitHardware(id,body,[,,,,w,d,h]){
  const p=body.getAttribute('POSITION'),a=p.getArray();
  if(id==='suv'){
   // Local inches about the middle of the four tire contacts, +Z to hood.
   // Rail mounts follow the curved roof rather than a box around the car.
   const rail=[],gasket=[];
   for(const side of [-1,1]){
    const x=22*side;
    rail.push(curve([[x,68,-78],[x,71.9,-70],[x,74.5,-47],
      [x,74.9,-22],[x,74,-1],[x,71.9,16],[x,67.7,22]],.58));
    for(const [z,y] of [[-69,70.8],[-20,73],[15,70.4]])
     gasket.push(box(1.7,3,4.6,x,y,z,.58));
   }
   // Neutral registration panel. No real registration number or brand.
   gasket.push(box(15.3,7.6,2.15,0,34.6,-97.12,.53));
   const plate=mesh(finish('Plate enamel',0xccd3d2,.46),box(13.8,6.35,.23,0,34.6,-98.25,.11));
   for(const x of [-5.5,5.5])for(const y of [32.2,37])
    gasket.push(rod([x,y,-98.33],[x,y,-98.49],.17));
   rail.push(box(20,.68,.68,0,39.6,-96.95,.28));
   const glazing=cabin(doc,body,{mesh,box,finish,rod,rail,gasket});
   return [mesh(finish('Satin roof rails',0xbfc1c4,.25,.71),...rail),
    mesh(finish('Rubber trim',0x18191e,.78),...gasket),plate,...glazing];
  }
  if(id==='dresser'){
   // A recessed dark carcass behind paired, bevelled drawer fronts.
   // Keep the generated top, sides and feet in both delivery copies.
   for(let i=0;i<a.length;i+=3){
    if(a[i+1]>2*inch&&a[i+1]<(h-1.3)*inch&&Math.abs(a[i])<(w/2-.42)*inch)
     a[i+2]=Math.min(a[i+2],(d/2-1.05)*inch);
   }
   const fronts=oak.clone().setName('Oak drawer fronts').setBaseColorFactor([.88,.52,.28,1]);
   const drawer=[],step=(h-4)/4;
   for(let j=0;j<4;j++)for(const side of [-1,1]){
    drawer.push(box(w/2-.82,step-.19,1.04,side*(w/4-.28),2.65+step*(j+.5),d/2-.31,.13));
   }
   const front=mesh(fronts,...drawer);
   const uv=front.listPrimitives()[0].getAttribute('TEXCOORD_0').getArray();
   for(let i=0;i<uv.length;i+=2)[uv[i],uv[i+1]]=[-uv[i+1],uv[i]];
   const faces=[front,mesh(espresso,box(w-.94,h-3.9,.48,0,h/2+.66,d/2-.77))];
   // Compute after rotating the UVs. These two non-indexed surfaces
   // carry normal maps into the downloadable library assembly as well.
   for(const face of faces){
    const prim=face.listPrimitives()[0],array=name=>prim.getAttribute(name).getArray();
    const frame=MikkTSpace.generateTangents(array('POSITION'),array('NORMAL'),array('TEXCOORD_0'));
    for(let i=3;i<frame.length;i+=4)frame[i]*=-1;
    prim.setAttribute('TANGENT',doc.createAccessor().setBuffer(buffer).setType('VEC4').setArray(frame));
   }
   return faces;
  }
  if(id==='towel'){
   // Keep the folds at the front. Tuck the stray back flap under the
   // towel and replace its distorted mounting points with nickel posts.
   for(let j=2;j<a.length;j+=3){
    const z=a[j]/inch;
    if(z<-.72)a[j]=(-.72+.02*(z+.72))*inch;
   }
   const y=h-1.8;
   const mounts=[rod([-6.54,y,0],[6.54,y,0],.36)];
   for(const x of [-6.25,6.25]){
    mounts.push(rod([x,y,-d/2],[x,y,.22],.39),
      round(.94,.94,.28,0,0,0).rotateX(half).translate(x,y,-d/2+.12));
   }
   return [mesh(steel,...mounts)];
  }
  const trim=mat('Stainless'),black=finish(id==='range'?'Enamel dials':'Graphite gasket',0x282727,.41,.3);
  const plates=[],hardware=[];
  if(id==='range'){
   for(let i=0;i<a.length;i+=3){
    const y=a[i+1]/inch;
    if(y>28.25&&y<33.8)a[i+2]=Math.min(a[i+2],10.97*inch);
   }
   plates.push(box(w-.08,5.91,.94,0,31.12,11.36,.19));
   for(const x of [-9,-4.5,0,4.5,9]){
    // Nickel bezels, black cylindrical grips and pale position marks.
    plates.push(round(1.38,1.38,.26,0,0,0,32).rotateX(half).translate(x,31,11.92),
     box(.092,.6,.08,x,31.58,13.19,.03),box(.09,.31,.07,x,32.67,11.85,.03));
    hardware.push(round(1.07,1.15,1.13,0,0,0,32).rotateX(half).translate(x,31,12.61));
   }
   for(let j=-6;j<=6;j++)hardware.push(box(1.16,.13,.07,j*1.54,33.41,11.84,.035));
  }else{
   // Preserve the toe kick. Set the body behind the two full-width slabs.
   for(let i=0;i<a.length;i+=3)a[i+2]=Math.min(a[i+2],10.67*inch);
   hardware.push(box(w-.53,h-3.5,.7,0,(h+2.9)/2,10.83,.12));
   for(const [bottom,top,y] of [[2.57,28.05,25.6],[28.36,h-.09,30.84]]){
    plates.push(box(w-.13,top-bottom,1.6,0,(bottom+top)/2,11.86,.31),
     rod([-10.9,y,13.42],[10.9,y,13.42],.37));
    for(const x of [-10.4,10.4])plates.push(rod([x,y,12.54],[x,y,13.42],.31));
   }
  }
  return [mesh(trim,...plates),mesh(black,...hardware)];
 }
 // Curtains follow the measured rod spans. The gathered top feeds into
 // broader folds at the sill, with a relaxed weighted hem just above the floor.
 linen.setDoubleSided(true);
 const sheer=linen.clone().setName('Ivory voile').setDoubleSided(true)
   .setAlphaMode('BLEND').setBaseColorFactor([1,.94,.85,.64]).setRoughnessFactor(.96);
 const railFinish=finish('Blackened bronze',0x4a382a,.37,.68);
 function drape(span,height,side,coverage){
  const cycles=Math.max(4,Math.round(span*coverage/3.2));
  const panel=new T.PlaneGeometry(1,1,cycles*8,16),pos=panel.attributes.position;
  for(let i=0;i<pos.count;i++){
   const t=.5-pos.getY(i),u=pos.getX(i)+.5;
   const phase=2*Math.PI*cycles*u+.31*Math.sin(7*u+side)*t+.4*side;
   const taper=1+.06*t-.052*Math.sin(t*Math.PI);
   const x=side*(span*.5-span*coverage*u*taper);
   const y=(height-1.1)*(1-t)+.33*t*t*(1+Math.cos(phase));
   const z=(.68+.48*t)*Math.sin(phase)+.21*Math.sin(2*phase)+.29*t*Math.sin(5*u);
   pos.setXYZ(i,x,y,z);
  }
  panel.computeVertexNormals();
  return panel;
 }
 function curtain(span,h,fabric=sheer,coverage=.39){
  const panels=mesh(fabric,drape(span,h,-1,coverage),drape(span,h,1,coverage));
  const radius=span*.5+.8;
  const bars=[rod([-radius,h-.75,0],[radius,h-.75,0],.38)];
  for(const sign of [-1,1]){
   const x=sign*(radius-1.8);
   bars.push(rod([x,h-.75,-3.8],[x,h-.75,0],.29),
    new T.SphereGeometry(.74,12,8).translate(sign*radius,h-.75,0));
  }
  return [panels,mesh(railFinish,...bars)];
 }
 const wide=curtain(74.54,95.13),narrow=curtain(35.78,95.1);
 place('Decor Curtains',-114,10.5,1,Math.PI,...wide);
 place('Decor Curtains 2',-114,10.5,126,Math.PI,...wide);
 place('Decor Curtains 3',114,10.5,126,Math.PI,...wide);
 place('Decor Curtains 4',-87.5,341.5,126,half,...narrow);
 place('Decor Curtains 5',-87.5,428,126,half,...narrow);
 place('Downstairs bath Curtain Win',89.6,427.9,36.5,-half,...curtain(35,44.1));
 // Use opaque linen for the two sides of the downstairs shower.
 place('Downstairs bath Curtain A',61.6,468.85,3,half,...curtain(16.5,77.6,linen,.47));
 place('Downstairs bath Curtain B',76.7,447.6,3,0,...curtain(29,77.6,linen,.47));
 // Three earlier fan lights were separate placeholder meshes. The new
 // fan includes its globe, so leave their ranges out of the repacked GLB.
 for(const label of ['Light · FanFamily','Light · FanMain','Light · FanStair']){
  if(!objects.delete(label))throw Error('Missing fan light '+label);
 }
 // Max names the paper holders after the adjacent toilets.
 for(const bath of ['Downstairs bath','Hall bath']){
  const old=bath+' Toilet',label=bath+' Paper holder',item=objects.get(old);
  objects.delete(old);
  objects.set(label,{...item,label});
 }
 // Close the strip of visible sky between the fascia and porch ceiling.
 // These returns follow the measured front, east and west overhangs.
 scene.addChild(doc.createNode('Joinery soffit').setMesh(mesh(mat('Painted casings'),
    box(475,1.5,9,45.5,110,84.5),box(9,1.5,368,278.5,110,-104),
    box(12,1.5,80,-186,110,40))));
 // The entry lights share the surveyed wall plate and a centered pivot.
 // Separate clear tapered panes from the bronze cage. Only the bulb emits.
 const bronze=finish('Carriage lantern',0xffffff,.36,.31);
 const clear=finish('Lantern panes',0xfff6e9,.14).setAlphaMode('BLEND')
   .setDoubleSided(true).setBaseColorFactor([1,.94,.84,.085]);
 const centerZ=1.55,sections=6;
 const body=[
   rod([0,-1.6,-5],[0,-1.6,-4.25],2.13,1.86,24),
   curve([[0,-1.6,-4.5],[0,-2.2,-3],[0,-3.2,.5],[0,-2.2,centerZ]],.38),
   round(1.03,.62,1.15,0,-1.95,centerZ),
   round(2.34,1.1,1.02,0,-1.03,centerZ,sections),
   round(2.51,2.51,.32,0,-.47,centerZ,sections),
   round(3.59,3.59,.35,0,5.27,centerZ,sections),
   round(.84,3.61,1.89,0,6.36,centerZ,sections),
   round(.87,.87,.32,0,7.38,centerZ),
   round(.11,.46,1.06,0,8,centerZ),
   round(.76,.88,1.93,0,.54,centerZ)
 ];
 for(let j=0;j<sections;j++){
  const a=2*Math.PI*j/sections;
  body.push(rod([2.37*Math.sin(a),-.4,centerZ+2.37*Math.cos(a)],
    [3.18*Math.sin(a),5.24,centerZ+3.18*Math.cos(a)],.117,.133,6));
 }
 const globe=new T.SphereGeometry(1,18,12).scale(1.17,1.5,1.17).translate(0,2.82,centerZ);
 const cage=mesh(bronze,...body,globe);
 const pane=mesh(clear,new T.CylinderGeometry(3.1,2.3,5.63,sections,1,true).translate(0,2.42,centerZ));
 // Use two constant swatches so the existing diffuser extraction and
 // day/night controls work on this fixture as well as the garage lights.
 const pixels=Buffer.alloc(64*16*3);
 for(let j=0;j<64*16;j++)pixels.set(j%64<32?[46,35,27]:[255,238,195],j*3);
 bronze.setBaseColorTexture(doc.createTexture('Lantern bronze and opal').setMimeType('image/png')
    .setImage(await sharp(pixels,{raw:{width:64,height:16,channels:3}}).png().toBuffer()));
 const lampUV=cage.listPrimitives()[0].getAttribute('TEXCOORD_0');
 for(let i=0;i<lampUV.getCount();i++)
  lampUV.setElement(i,[i<lampUV.getCount()-globe.index.count ? .25 : .75,.5]);
 for(const [name,x] of [['Outdoor lamp',-28],['Outdoor lamp 2',28]])
  place(name,x,-5.68,71.35,0,cage,pane);
 // Shallow barn lights under the garage eave. Reuse the carriage light's
 // two swatches, keeping the shade dark and only the lower lens luminous.
 const lens=round(4.65,4.43,.27,0,.12,2.8,32);
 const barn=mesh(bronze,rod([0,4.1,-8.4],[0,4.1,-7.6],2.23,2,24),
   curve([[0,4,-7.7],[0,5.75,-3.2],[0,6.1,1.8],[0,4,2.8]],.39),
   round(1.02,1.66,2.84,0,3.19,2.8),round(1.71,5.2,1.52,0,1.11,2.8,32),
   round(5.22,5.23,.36,0,.38,2.8,32),lens);
 const bellUV=barn.listPrimitives()[0].getAttribute('TEXCOORD_0');
 for(let i=0;i<bellUV.getCount();i++)bellUV.setElement(i,[i<bellUV.getCount()-lens.index.count ? .25 : .75,.5]);
 for(const [i,n] of [578,638,698].entries())place('Outdoor lamp '+(6+i),162.95,n,94,half,barn);
 // Steam-bent open backs and pale drop-in seats.
 const rail=new T.Shape();
 rail.absarc(0,0,10.25,.14,Math.PI-.14,false);
 rail.absarc(0,0,9.48,Math.PI-.14,.14,true);rail.closePath();
 const back=new T.ExtrudeGeometry(rail,{depth:2.8,bevelThickness:.12,bevelSize:.12,bevelSegments:2,curveSegments:20})
  .rotateX(-half).translate(0,27.55,-.7);
 const chair=[back,box(17.9,1.8,17.7,0,15.75,0,.8)];
 for(const s of [-1,1]){
  chair.push(rod([s*9,0,8.8],[s*7.8,16,7.4],.56,.9),
    rod([s*8.7,0,-9.6],[s*7.9,17,-7.5],.57,1),rod([s*7.9,16,-7.5],[s*9.76,29,-3.3],1,.68));
 }
 // Rounded drop-in cushion with a continuous welt, still one editable seat.
 const path=[];
 for(const [x,z,a] of [[7.7,7.6,0],[-7.7,7.6,half],[-7.7,-7.6,2*half],[7.7,-7.6,3*half]]){
  for(let j=0;j<=6;j++)path.push(V(x+1.27*Math.cos(a+j*half/6),17.79,z+1.27*Math.sin(a+j*half/6)));
 }
 const welt=new T.TubeGeometry(new T.CatmullRomCurve3(path,true),72,.083,5,true);
 const frame=mesh(nut,...chair),seat=mesh(cream,box(18,2.35,17.8,0,17.65,0,1.1),welt);
 for(let i=0;i<5;i++){
  const t=i*Math.PI*.4+.12,reach=[32,33,31,35,34][i];
  place('Dining Chair'+(i?' '+(i+1):''),158.4+reach*Math.cos(t),67.6+reach*Math.sin(t),0,
   t-half+[.06,-.08,.035,-.16,.15][i],frame,seat);
 }
 const legs=[];
 for(const s of [-1,1])for(const z of [-1,1])legs.push(rod([s*14.6,0,z*14.6],[s*11.4,28,z*11.4],.8,1.4));
 place('Dining Table',158.4,67.6,0,0,mesh(golden,round(23.8,23.8,1.32,0,28.35,0,80)),mesh(nut,...legs));
 const stack=[box(40,1.8,25.6,0,18.35,0,.22),box(39.4,.45,25,0,17.32,0,.09),
   box(39.6,1.35,25.2,0,4.4,0,.18)];
 for(const x of [-18.6,18.6])for(const z of [-11.4,11.4])stack.push(box(2.6,17.4,2.6,x,8.7,z,.14));
 const coffee=mesh(espresso,...stack);
 place('Living Table',-110,112,.77,half,coffee);place('Family Table',-4,235,0,0,coffee);
 // Loose pillows have their own finish and move with the catalog sofa.
 const cushion=cream.clone().setName('Linen cushions');
 const throws=mesh(cushion,...[-1,1].map(s=>sham(15.5,14.4,6.2,s)
   .rotateX(-.38).rotateZ(-.16*s).rotateY(-.39*s).translate(26.9*s,24.1,3.35)));
 // Two thrown ceramic forms complete the five-piece dresser group.
 // Turn the lip and hollow the neck so the opening survives a high angle.
 function vessel(x,z,r,h){
  const profile=[[0,0],[.73,0],[.94,.05],[1,.25],[.9,.60],[.52,.74],[.44,.9],[.47,.98],
   [.43,1],[.35,.99],[.33,.78],[.71,.57],[.80,.21],[0,.13]];
  return new T.LatheGeometry(profile.map(([u,v])=>new T.Vector2(u*r,v*h)),24).translate(x,0,z);
 }
 const ceramics=[mesh(finish('Chalk stoneware',0xd9d1c6,.63),vessel(3.4,6.35,2.38,9.4)),
  mesh(finish('Ash glaze',0x736962,.44),vessel(-2.85,6.4,2.52,7.65))];
 // The primary bed faces east. The padded headboard spans the north-south wall.
 const head=mesh(wool,box(63,12,86,0,8,0,1.8),
   ...[-21,0,21].flatMap(x=>[23,44].map(y=>box(20.9,21.25,5,x,y,-41,2))));
 // Compress the fill toward a narrow sewn edge. Ripple the upper seam
 // and pull the corners forward as on a stuffed rectangular cushion.
 function sham(w,h,depth,lean){
  const g=new T.BoxGeometry(2,2,2,14,12,2),p=g.attributes.position;
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
   const edge=Math.abs(x*y),fill=Math.sqrt(Math.max(0,(1-x*x)*(1-y*y)));
   const crease=.11*Math.sin(13*x+2*y+lean)*y*y+.08*Math.sin(11*y+lean)*x*x;
   p.setXYZ(i,x*w*.5*(.95+.05*y*y-.045*edge**8),
     y*h*.5*(.89+.11*x*x-.04*edge**8)+crease,
     z*(.13+depth*.49*fill**.82)+.85*edge**3+crease+.22*Math.sin(x*3+lean)*y);
  }
  g.computeVertexNormals();
  return g;
 }
 // Bedroom 2 has its own low platform and wall-mounted lights. The other
 // guest bed and the original generated models remain in the library.
 const guestWood=nut.clone().setName('Walnut bed frame').setBaseColorFactor([.34,.15,.074,1]);
 const guestCloth=cream.clone().setName('Cotton ticking').setBaseColorFactor([.94,.89,.78,1]);
 const platform=mesh(guestWood,box(63,4.25,78.7,0,7.2,0,.42),
   box(63,22,2,0,20,-38.36,.52),box(60,5.6,75,0,2.8,0,.26));
 const quilt=new RoundedBoxGeometry(61.8,8.6,76.1,9,2.25).translate(0,13.55,.72);
 const cover=quilt.attributes.position;
 for(let i=0;i<cover.count;i++){
  const x=cover.getX(i),z=cover.getZ(i),y=cover.getY(i);
  const crease=.13*Math.sin(.55*x+.19*z)+.08*Math.sin(.79*z-.42*x);
  const fold=.36*Math.exp(-(((z+15+.4*Math.sin(x*.2))/1.9)**2));
  cover.setY(i,y+Math.max(0,(y-13.55)/4.3)*(crease+fold));
 }
 quilt.computeVertexNormals();
 const bedding=mesh(guestCloth,quilt,...[-1,1].map(s=>sham(27,18,7.6,s)
   .rotateX(-1.48).rotateY(s*.04).translate(s*13.95,19.65,-26.6)));
 place('Bedroom 2 Bed',-146.2,97.9,120,half,platform,bedding);
 const enamel=finish('Black enamel',0x292322,.36,.51);
 const bulb=finish('Reading opal',0xfff2dc,.42).setEmissiveFactor([.87,.69,.44]);
 const shade=new T.CylinderGeometry(1.17,5.15,7.25,32,1,true).translate(0,24.5,6);
 enamel.setDoubleSided(true);
 const arm=mesh(enamel,shade,round(.99,.99,1.8,0,29,6),round(.35,.35,31,0,16,-9.35),
   ...[4,30].map(y=>rod([0,y,-10],[0,y,-8.3],.91)),
   rod([0,30,-9.35],[3.3,33,-2],.29),rod([3.3,33,-2],[0,30,6],.29),
   round(.74,.74,1.55,3.3,33,-2),round(.55,.55,1.2,0,1,-9.35));
 const diffuser=mesh(bulb,round(4.65,4.65,.14,0,21.29,6));
 for(const [label,north] of [['Bedroom 2 Lamp',69.4],['Bedroom 2 Lamp 2',129]])
  place(label,-177.8,north,150.9,half,arm,diffuser);
 const sheets=mesh(cream,box(62,8,80,0,17,1,3),...[-1,1].map(s=>
   sham(29,20,8,s).rotateX(-.22).rotateZ(.045*s).translate(s*14.5,30,-31)));
 // Roll the fabric over the sides and foot. Blend the two drops at
 // the corners and gather the hem, keeping the fabric clear of the floor.
 const duvet=new T.PlaneGeometry(1,1,100,64),cloth=duvet.attributes.position;
 for(let i=0;i<cloth.count;i++){
  const x=cloth.getX(i)*92,z=-3+(.5-cloth.getY(i))*58;
  const dx=Math.sign(x)*Math.max(0,Math.abs(x)-30),dz=Math.max(0,z-40);
  const d=Math.hypot(dx,dz),t=Math.min(half,d/3);
  const fold=Math.sin(.62*x+.53*z)+.45*Math.sin(1.31*x-.8*z);
  // Gather toward the two corners. The vertical folds open up at
  // the hem and the fabric pools slightly where the drops meet.
  const drop=Math.min(1,d/18),corner=2*Math.abs(dx*dz)/(d*d||1);
  const u=x-dx+z-dz+.09*d+1.3*Math.sin(x*.18+z*.12);
  const pleat=.68*Math.sin(u*.79)+.24*Math.sin(u*1.43)+.18*Math.sin(u*1.92);
  const radius=3.45*Math.sin(t)+drop*(1.07+pleat+.93*corner);
  const y=21.6+3*Math.cos(t)-Math.max(0,d-3*half)*(1-.045*corner)
     +.105*fold+.14*Math.sin(.35*z+.12*x)+.53*Math.exp(-((z-1)**2)/6)+drop*.26*pleat;
  cloth.setXYZ(i,x-dx+radius*dx/(d||1),y,z-dz+radius*dz/(d||1));
 }
 duvet.computeVertexNormals();
 // Accent and shams have tapered corners and independent lean.
 const accent=sham(15,13,5.5,.6).rotateX(-.37).rotateZ(.09).rotateY(-.12).translate(-1,26,-13.8);
 const shams=[-1,1].map(s=>sham(20,16,7,s).rotateX(-.26).rotateY(-s*.08)
    .rotateZ(s*.065).translate(s*10.9,28,-21.6));
 // A second textile follows the foot and rounded corners of the duvet.
 const runner=new T.PlaneGeometry(1,1,62,30),rp=runner.attributes.position;
 for(let i=0;i<rp.count;i++){
  const x=rp.getX(i)*88,z=12+(.5-rp.getY(i))*24;
  const d=Math.max(0,Math.abs(x)-30),t=Math.min(half,d/4.1),fold=Math.sin(x*.63+z*.49);
  const edge=.46*Math.exp(-((z-14)**2)/.85)+.23*Math.exp(-((z-37.4)**2)/.45);
  const y=21.67+4.05*Math.cos(t)-Math.max(0,d-6.44)+fold*.124+edge;
  rp.setXYZ(i,Math.sign(x)*(Math.min(30,Math.abs(x))+4.25*Math.sin(t)+d*.035*(1+fold)),y,z+.25*fold);
 }
 runner.computeVertexNormals();
 const folded=sham(18,14,5,.3).rotateX(-1.49).rotateY(-.42).translate(11,28.1,23);
 const throwCloth=flax.clone().setName('Sage coverlet').setDoubleSided(true);
 const blanket=mesh(flax.setDoubleSided(true),duvet,accent,...shams);
 place('Main Bed',-47.8,382.8,120,half,head,sheets,blanket,mesh(throwCloth,runner,folded));

 // An editable row for each new group. All of these share the same selection
 // and visibility behavior as the generated furnishings.
 function add(label,...args){
  objects.set(label,{label,parts:[],props:[]});
  place(label,...args);
 }
 await carriage(doc,{mesh,box,add,finish});
 // A recessed mortar bed closes the light leaks between the two rings of
 // arch bricks. Stop at the spring line so the firebox stays open.
 const pointing=finish('Arch mortar',0x86695b,.95);
 for(const [name,cx,cz,base,radius,angle] of [
  ['Living',-186.51,-98,22,18,half],['Primary',.2,-473.52,142.12,15.07,0]]){
  const ring=new T.RingGeometry(1,2,40,1,0,Math.PI),pos=ring.attributes.position;
  for(let i=0;i<pos.count;i++){
   const x=pos.getX(i),y=pos.getY(i),r=Math.hypot(x,y);
   pos.setXYZ(i,x/r*(radius-.46+4.65*(r-1)),y/r*(10.18+4.72*(r-1)),0);
  }
  ring.computeVertexNormals();
  scene.addChild(doc.createNode('Fireplace pointing '+name).setMesh(mesh(pointing,
    ring.rotateY(angle).translate(cx,base,cz))));
 }
 // Remove only the legacy raised iron plate. The stove feet already
 // land on the brickwork, which should continue up to the firebox.
 const ironPart=root.listNodes().find(n=>n.getName()==='Fireplace iron').getMesh().listPrimitives()[0];
 const ironPos=ironPart.getAttribute('POSITION'),ironIndex=ironPart.getIndices(),ironFaces=ironIndex.getArray();
 const pad=i=>{
  const [x,y,z]=ironPos.getElement(i,[]).map(v=>v/inch);
  return x>=-186.51&&x<=-159.49&&y>.06&&y<1.28&&z>=-126.01&&z<=-69.99;
 };
 const rest=[];
 for(let i=0;i<ironFaces.length;i+=3){
  const tri=ironFaces.subarray(i,i+3);
  if(!tri.every(pad))rest.push(...tri);
 }
 if(ironFaces.length-rest.length!==324)throw Error('Check stove hearth '+(ironFaces.length-rest.length));
 ironIndex.setArray(new ironFaces.constructor(rest));
 const slate=[];
 for(let x=0;x<3;x++)for(let j=0;j<4;j++)
  slate.push(box(14.34,.32,19.8,7.24+14.51*x,.16,19.98*(j-1.5),.09));
 add('Living Hearth tiles',-187.65,98,.126,0,mesh(mat('brick_wall_001').clone().setName('Hearth brick'),...slate),
   mesh(ink,box(43.52,.31,.6,21.76,.155,-40.24),box(43.52,.31,.6,21.76,.155,40.24)));
 add('Living Flue',-187,98,.45,0,mesh(iron,rod([0,15,0],[10,15,0],2.55),
  rod([0,15,0],[1.05,15,0],4)));
 // Cut out the old boxed worktop and diagonal backsplash. The unchanged
 // side splashes and cabinetry end on either side of the new basin.
 function removeBox(key,b){
  const node=root.listNodes().find(n=>n.getName()==='Joinery '+key);
  const p=node.getMesh().listPrimitives()[0],xyz=p.getAttribute('POSITION').getArray();
  const idx=p.getIndices(),arr=idx.getArray(),keep=[];
  function corner(j){
   const v=[xyz[j*3],-xyz[j*3+2],xyz[j*3+1]];
   return v.every((n,i)=>Math.min(Math.abs(n/inch-b[i]),Math.abs(n/inch-b[i+3]))<.005);
  }
  for(let i=0;i<arr.length;i+=3){
   if(!corner(arr[i])||!corner(arr[i+1])||!corner(arr[i+2]))keep.push(arr[i],arr[i+1],arr[i+2]);
  }
  if(keep.length!==arr.length-36)throw Error('Unexpected joinery bounds '+b);
  idx.setArray(new arr.constructor(keep));
 }
 removeBox('marble',[96.8,194.7,34.5,171.8,269.8,36]);
 removeBox('marble',[125.895,223.658,36,171.963,269.726,44.5]);
 removeBox('fir',[126.183,223.946,26.44,154.528,252.291,34.5]);
 // The corner faces southwest. Convert bounding boxes to the two measured
 // spans along and across the diagonal without changing the baked shell.
 const sizes=JSON.parse(fs.readFileSync(new URL('corner.json',import.meta.url)));
 // The kitchen faces -45 degrees. The other bays and the west gallery
 // have individual bearings, including small departures from square.
 const bays=JSON.parse(fs.readFileSync(new URL('windows.json',import.meta.url)));
 for(const [key,rows] of Object.entries(bays))sizes[key].push(...rows);
 for(const [key,boxes] of Object.entries(sizes)){
  const node=root.listNodes().find(n=>n.getName()==='Joinery '+key);
  const p=node.getMesh().listPrimitives()[0],pos=p.getAttribute('POSITION').getArray();
  const normals=p.getAttribute('NORMAL').getArray();
  for(const [x0,y0,z0,x1,y1,z1,w,d,angle=-45] of boxes){
   const c=Math.cos(angle*Math.PI/180),s=Math.sin(angle*Math.PI/180);
   const idx=p.getIndices().getArray(),corners=new Set();
   for(let i=0;i<pos.length;i+=3){
    const x=pos[i]/inch,y=-pos[i+2]/inch,z=pos[i+1]/inch;
    if(Math.min(Math.abs(x-x0),Math.abs(x-x1))<.002&&
       Math.min(Math.abs(y-y0),Math.abs(y-y1))<.002&&
       Math.min(Math.abs(z-z0),Math.abs(z-z1))<.002)corners.add(i/3);
   }
   const hits=new Set();
   for(let i=0;i<idx.length;i+=3){
    if(corners.has(idx[i])&&corners.has(idx[i+1])&&corners.has(idx[i+2]))
     hits.add(idx[i]).add(idx[i+1]).add(idx[i+2]);
   }
   const found=hits.size;
   for(const j of hits){
    const i=j*3,x=pos[i]/inch,y=-pos[i+2]/inch;
    const u=(x>(x0+x1)/2?.5:-.5)*w,v=(y>(y0+y1)/2?.5:-.5)*d;
    pos[i]=inch*((x0+x1)/2+c*u-s*v);
    pos[i+2]=-inch*((y0+y1)/2+s*u+c*v);
    const a=normals[i],b=normals[i+2];
    normals[i]=c*a+s*b;normals[i+2]=-s*a+c*b;
   }
   if(found!==24)throw Error('Check angled joinery '+key+' '+found+' '+[x0,y0,z0]);
  }
 }
 // Follow the diagonal window wall. A square outside corner sticks
 // through both sashes and forms a visible triangle above the porch.
 const polygon=[[96.8,269.8],[126.2,269.8],[171.8,224.2],[171.8,194.7],
  [155.63,194.7],[155.63,206.44],[108.61,253.46],[96.8,253.46]];
 const shape=new T.Shape(polygon.map(p=>new T.Vector2(...p)));
 const opening=[];
 for(const i of [0,1,2,3])for(let j=0;j<=6;j++){
  const a=(i+j/6)*half,u=(i===0||i===3?10:-10)+2*Math.cos(a),v=(i<2?6:-6)+2*Math.sin(a);
  opening.push(new T.Vector2(140.35+(u+v)*Math.SQRT1_2,238.12+(v-u)*Math.SQRT1_2));
 }
 shape.holes.push(new T.Path(opening));
 const deck=new T.ExtrudeGeometry(shape,{bevelEnabled:false,depth:1.5}).rotateX(-half).translate(0,34.5,0);
 const splash=box(64.4,8.5,.72,0,0,0).rotateY(-Math.PI/4).translate(148.93,40.25,-246.69);
 add('Kitchen Corner counter',0,0,0,0,mesh(quartz,deck,splash));
 const sink=mesh(basin,box(26,1,18,0,27.6,0,.4),...[-1,1].flatMap(s=>[
  box(25.9,8,1.3,0,31.6,s*8.45,.5),box(1.35,8,17.9,s*12.43,31.6,0,.5)]));
 function handles(y,z,spacing){
  return [-spacing,spacing].flatMap(x=>[
   round(.89,1.11,.32,x,y+.16,z),round(.62,.84,1.4,x,y+1,z),
   round(.32,.35,1.33,x,y+2.24,z),round(.55,.59,.49,x,y+2.96,z),
   rod([x-1.37,y+2.92,z],[x+1.37,y+2.92,z],.19),
   rod([x,y+2.92,z-1.37],[x,y+2.92,z+1.37],.19)
  ]);
 }
 const tap=mesh(steel,...handles(36,-10.05,4.32),round(1.15,1.3,3,0,37.5,-10.05),round(1.6,1.6,.1,0,28.2,0),
  curve([[0,38,-10],[0,44,-10],[0,47.4,-8],[0,47.7,-4],[0,46,-2],[0,44.6,-2]],.58),
  round(.86,.78,1.9,0,44.3,-2),rod([-4.32,37.19,-10.05],[4.32,37.19,-10.05],.28));
 add('Kitchen Sink and tap',140.35,238.12,0,-Math.PI/4,sink,tap);
 wetroom({add,mesh,box,rod,curve,round,steel,finish,cream});
 // Bath schedule. Loop the same washstand profile and diverter kit through
 // the measured bathrooms with the fittings facing into each room.
 const china=mesh(basin,new T.LatheGeometry([[.01,0],[.56,.24],[.8,1],[.92,2.4],[1,3.4],
   [1,3.8],[.94,3.8],[.88,3.52],[.81,2.65],[.64,1.67],[.39,1.2],[.01,1.2]]
    .map(([r,y])=>new T.Vector2(r,y)),32).scale(9,1,6.5));
 const fittings=mesh(steel,round(.91,.91,.19,0,1.28,0),
   curve([[0,0,-8],[0,8,-8],[0,9,-6],[0,8.6,-4],[0,7.4,-3]],.48),
   round(1,1.22,1,0,.5,-8),...handles(0,-8,3.6));
 add('Hall bath Basin and tap',106.2,140.8,156.22,Math.PI,china,fittings);
 add('Main bath Basin and tap',43.25,297.4,156.22,0,china,fittings);
 const flush=mesh(steel,box(8.8,5.4,.36,0,0,.16,.16),
   ...[-1,1].map(s=>round(1.23,1.23,.18,0,0,0,32).rotateX(half).translate(s*1.62,0,.41)));
 const seals=mesh(iron,...[-1,1].map(s=>round(1.34,1.34,.09,0,0,0,32).rotateX(half).translate(s*1.62,0,.36)));
 add('Main bath Flush plate',76,309.18,155,0,flush,seals);
 for(const label of ['Hall bath Towel','Hall bath Shower fittings','Downstairs bath Shower fittings']){
  objects.set(label,{label,parts:[],props:[]});
 }
 grounds(doc,objects,{mesh,add,place,atlas:await leafAtlas(doc),sprays:await treeAtlas(doc),finish,rod,box,removeBox,mat});
 return {throws,ceramics,fitHardware};

}
