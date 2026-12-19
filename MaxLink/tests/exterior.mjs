// Run against a built Blueprint tour. Test the exported triangles, independently
// of which material the browser happens to show at a single camera position.
import fs from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {NodeIO,Logger} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {Ray,Vector3 as V} from 'three';

const file=name=>join(process.argv[2],name);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).setLogger(new Logger(Logger.Verbosity.WARN));
const root=(await io.read(file('scene.glb'))).getRoot();
const data=JSON.parse(fs.readFileSync(file('model.json')));
const nodes=root.listNodes(),inch=.0254;
const mesh=name=>nodes.find(n=>n.getName()===name).getMesh().listPrimitives()[0];
// A different completion order for image encoders must not change the
// published texture order or a saved project's source hash.
const finishes=['Zinc finish','Fold profile','Patinated zinc','Oil and pores','Edge glued maple','Quartz aggregate'];
assert.deepEqual(root.listTextures().map(t=>t.getName()).filter(n=>finishes.includes(n)),finishes);
// The ridge of each fold follows the fall line, including on side pitches.
const zinc=mesh('Shell roof'),slopes=new Set();
assert.ok(zinc.getMaterial().getNormalTexture()&&zinc.getMaterial().getMetallicRoughnessTexture());
for(let i=0;i<zinc.getAttribute('POSITION').getCount();i++){
 const [nx,ny,nz]=zinc.getAttribute('NORMAL').getElement(i,[]);
 if(ny<=.5)continue;
 const [x,,z]=zinc.getAttribute('POSITION').getElement(i,[]);
 const [u,v]=zinc.getAttribute('TEXCOORD_0').getElement(i,[]);
 const side=Math.abs(nx)>Math.abs(nz);
 assert.ok(Number.isFinite(v)&&Math.abs(u*(64*inch)-(side?z:x))<1e-5);
 slopes.add(side);
}
assert.equal(slopes.size,2);
const materials=['Terracotta pavers','Broom finish concrete','Warm quartz'];
const baked=data.bakedLight.receivers.map(r=>r.name);
for(const label of ['Joinery siding','Joinery plaster','Floor • Veranda floor','Steps floor',
 'Floor • Veranda brick','Steps brick','Joinery brick'])assert.ok(baked.includes(label),label);
assert.equal(fs.statSync(file('light-uv.bin')).size,data.bakedLight.vertices*8);
const beams=nodes.filter(n=>n.getMesh()&&/^(Floor • (Walk|Veranda)|Steps )/.test(n.getName()));
function under(x,y){
 const r=new Ray(new V(x*inch,0,-y*inch),new V(0,-1,0));
 const hits=[];
 for(const n of beams){
  const p=n.getMesh().listPrimitives()[0],pos=p.getAttribute('POSITION').getArray(),idx=p.getIndices().getArray();
  const pt=i=>new V().fromArray(pos,3*idx[i]);
  for(let i=0;i<idx.length;i+=3){
   if(r.intersectTriangle(pt(i),pt(i+1),pt(i+2),true,new V()))hits.push(p.getMaterial().getName());
  }
 }
 return [...new Set(hits)];
}
for(const [x,y] of [[0,-125],[0,-145],[145,-145],[340,-133],[342,3],[342,410],[250,337],[413,112]])
 assert.deepEqual(under(x,y),[materials[0]],'Brick walk '+[x,y]);
assert.deepEqual(under(-2,-191),[],'Grass south of walk');
assert.deepEqual(under(29,830),[materials[1]],'Garage walk');
const deck=nodes.find(n=>n.getMesh()?.getName()===materials[2]).getMesh().listPrimitives()[0];
const pos=deck.getAttribute('POSITION').getArray();
// In Max the back edge runs from (126.2,269.8) to (171.8,224.2).
// The narrow backsplash above it terminates at (171.963,224.19).
for(let i=0;i<pos.length;i+=3){
 const limit=pos[i+1]/inch<35.99?396:396.153;
 assert.ok((pos[i]-pos[i+2])/inch<=limit+.001,'Counter extends through diagonal wall');
}
const glass=mesh('Joinery glass').getAttribute('POSITION').getArray();
for(const [x,y,sign] of [[207.44,34.273,1],[207.44,101.7,-1]]){
 const out=[];
 for(let i=0;i<glass.length;i+=3){
  const dx=glass[i]/inch-x,dy=-glass[i+2]/inch-y;
  if(Math.abs(dx)<10&&Math.abs(dy)<10&&glass[i+1]<2.4)out.push((dx-sign*dy)/Math.SQRT2);
 }
 assert.equal(out.length,24,'Bay pane');
 assert.ok(Math.max(...out)-Math.min(...out)<.3,'Glass boxed across the bay');
}
console.log('PASS · counter clearance, bay glass, brick walk, grass, concrete and lighting coverage');

// Replacement shrubs must remain individually selectable under Landscape.
// Confirm the centres of both paths remain clear at walking height.
const props=nodes.filter(n=>n.getName()==='Prop');
const shrubs=data.objects.filter(o=>/^Yard (Boxwood|Hydrangea|French|Plectranthus)/.test(o.label));
assert.equal(shrubs.length,44);
const types=new Set();
for(const o of shrubs){
 assert.equal(o.props.length,1);
 const n=props[o.props[0]],m=n.getMesh();
 types.add(m);
 const material=m.listPrimitives()[0].getMaterial();
 assert.equal(material.getAlphaMode(),'MASK');
 assert.ok(material.getBaseColorTexture(),o.label+' cutout');
 assert.ok(data.audit.layers.Landscape.includes(nodes.indexOf(n)),o.label);
 const [x,y,z]=n.getTranslation().map(a=>a/inch);
 assert.ok(Math.abs(y+29.6)<.01);
 const radius=Math.max(...n.getScale())*.53/inch;
 if(z>80&&z<150)assert.ok(Math.abs(x)-radius>20,'Entry clearance '+o.label);
 if(x>250&&z<120)assert.ok(342-x>radius,'Side path '+o.label);
}
assert.equal(types.size,6);
const canopy=mesh('Canopy'),leafPos=canopy.getAttribute('POSITION').getArray(),cards=canopy.getIndices().getArray();
for(let i=0;i<cards.length;i+=6){
 const j=3*cards[i],k=3*cards[i+2],mid=c=>(leafPos[j+c]+leafPos[k+c])*.5;
 assert.ok(mid(1)>.68||mid(0)<-6||mid(0)>7.5||mid(2)<1.8||mid(2)>3.6,'Duplicate porch foliage');
}
// Trees retain their surveyed pivots and share one cutout atlas.
const orchard=JSON.parse(fs.readFileSync(new URL('../blueprint/orchard.json',import.meta.url)));
const seen=new Map(),crowns=new Set();
for(const [kind,x,north,width,height] of orchard){
 const count=(seen.get(kind)||0)+1;seen.set(kind,count);
 const row=data.objects.find(o=>o.label==='Yard '+kind+' '+count);
 const [bark,leaves]=row.props.map(i=>props[i]);
 assert.deepEqual(bark.getWorldMatrix(),leaves.getWorldMatrix());
 const [px,py,pz]=leaves.getTranslation();
 assert.ok(Math.hypot(px/inch-x,py/inch+30,pz/inch+north)<.001);
 const crown=leaves.getMesh().listPrimitives()[0];
 crowns.add(crown.getMaterial().getBaseColorTexture());
 assert.equal(crown.getMaterial().getAlphaMode(),'MASK');
 assert.deepEqual(leaves.getScale(),[width/100,height/100,width/100]);
}
assert.equal(crowns.size,1);
const vehicle=data.objects.find(o=>o.label==='Yard Blue SUV').props.map(i=>props[i]);
const parts=vehicle.map(n=>n.getMesh().listPrimitives()[0]);
assert.deepEqual(parts.map(p=>p.getMaterial().getName()),['Azure SUV','Satin roof rails','Rubber trim','Plate enamel',
 'Cabin glass','Privacy glass','Seat leather']);
for(const m of parts.slice(4,6).map(p=>p.getMaterial())){
 assert.equal(m.getAlphaMode(),'BLEND');
 assert.equal(m.getExtras().maxLinkGlass,'light','Keep authored glass in HDR');
}
assert.ok(parts[4].getMaterial().getBaseColorFactor()[3]<parts[5].getMaterial().getBaseColorFactor()[3]);
// distance() works in local space. A transverse ray must encounter
// the correct glazing without a second, solid skin at the same point.
for(const [z,pane] of [[7,4],[-27,5]]){
 const ray=new Ray(new V(50*inch,57*inch,z*inch),new V(-1,0,0));
 assert.equal(distance(ray,[vehicle[0]]),Infinity);
 assert.ok(distance(ray,[vehicle[pane]])<21*inch);
}
const leaves=data.objects.filter(o=>o.label.startsWith('Garage ')&&o.label.endsWith(' leaf'));
assert.equal(leaves.length,4);
for(const leaf of leaves){
 const [panel,frame]=leaf.props.map(i=>props[i]);
 assert.deepEqual(panel.getWorldMatrix(),frame.getWorldMatrix());
 const ray=new Ray(new V(0,20*inch,5*inch),new V(0,0,-1));
 assert.ok(distance(ray,[panel])-distance(ray,[frame])>1.65*inch,'Raised X brace');
 const upper=new Ray(new V(0,67*inch,5*inch),new V(0,0,-1));
 assert.equal(distance(upper,[frame]),Infinity);
 assert.ok(distance(upper,[panel])<4*inch);
}
const standalone=await io.read(file('vendor/bp-suv.glb'));
const library=standalone.getRoot().listNodes();
assert.equal(library.length,vehicle.length);
for(const [i,node] of vehicle.entries()){
 assert.deepEqual(node.getWorldMatrix(),vehicle[0].getWorldMatrix());
 const model=library[i].getMesh().listPrimitives()[0];
 assert.deepEqual(model.getAttribute('POSITION').getArray(),parts[i].getAttribute('POSITION').getArray());
}
const suv=parts[0].getMaterial();
assert.equal(suv.getMetallicRoughnessTexture(),suv.getOcclusionTexture());
const coat=suv.getExtension('KHR_materials_clearcoat');
assert.ok(coat.getClearcoatTexture()&&coat.getClearcoatRoughnessFactor()>0);
assert.ok(suv.getNormalScale()<.5);
console.log('PASS · orchard positions, vehicle assembly, bodywork mask and library copy');
const lights=data.objects.filter(o=>o.label.startsWith('Outdoor lamp'));
assert.equal(lights.length,8);
for(const label of ['Outdoor lamp','Outdoor lamp 2']){
 const parts=lights.find(o=>o.label===label).props.map(i=>props[i]);
 assert.equal(parts.length,2);
 const [cage,panes]=parts.map(p=>p.getMesh().listPrimitives()[0]);
 assert.deepEqual(parts[0].getWorldMatrix(),parts[1].getWorldMatrix());
 assert.equal(cage.getMaterial().getName(),'Carriage lantern');
 assert.equal(panes.getMaterial().getName(),'Lantern panes');
 assert.equal(panes.getMaterial().getAlphaMode(),'BLEND');
 assert.ok(panes.getMaterial().getBaseColorFactor()[3]<.15);
 assert.equal(cage.getAttribute('TEXCOORD_0').getMin([])[0],.25);
 assert.equal(cage.getAttribute('TEXCOORD_0').getMax([])[0],.75);
}
assert.deepEqual(data.translation.cameras.flatMap((v,i)=>v.twoPoint===false?[i]:[]),[9]);
const cladding=nodes.filter(n=>/^(Shell|Joinery) siding$/.test(n.getName()));
function distance(ray,list){
 let nearest=Infinity;
 for(const n of list){
  const p=n.getMesh().listPrimitives()[0],a=p.getAttribute('POSITION').getArray(),idx=p.getIndices().getArray();
  const pt=i=>new V().fromArray(a,idx[i]*3);
  for(let i=0;i<idx.length;i+=3){
   const hit=ray.intersectTriangle(pt(i),pt(i+1),pt(i+2),false,new V());
   if(hit)nearest=Math.min(nearest,hit.distanceTo(ray.origin));
  }
 }
 return nearest;
}
for(const o of lights){
 const n=props[o.props[0]],p=n.getMesh().listPrimitives()[0],a=p.getAttribute('POSITION');
 const matrix=n.getWorldMatrix(),back=new V(-matrix[8],-matrix[9],-matrix[10]).normalize();
 const mid=new V(...a.getMin([])).lerp(new V(...a.getMax([])),.5);
 const height=(a.getMax([])[1]-a.getMin([])[1])*matrix[5];
 const origin=new V(...n.getTranslation());
 origin.y+=mid.y*matrix[5];
 const contact=distance(new Ray(origin,back),cladding);
 const rear=-a.getMin([])[2]*Math.hypot(matrix[8],matrix[10]);
 assert.ok(contact<=rear+.002&&contact>rear-.015,'Mounting plate '+o.label);
 assert.ok(p.getMaterial().getEmissiveTexture(),'Diffuser mask '+o.label);
 const roof=distance(new Ray(origin.clone().addScaledVector(back,-.075),new V(0,1,0)),
    nodes.filter(node=>node.getName()==='Shell roof'));
 assert.ok(roof>height/2+inch,'Roof clips fixture '+o.label);
}
console.log('PASS · planting, paths and exterior light mounts');

// The west porch hip falls to 116 inches at the outer edge. At the
// upper porch return, the infill board must stay under the sloped zinc.
const roofNodes=nodes.filter(n=>n.getName()==='Shell roof');
const trimNodes=nodes.filter(n=>n.getName()==='Joinery trim');
const ray=(x,n,h,d)=>new Ray(new V(x*inch,h*inch,-n*inch),new V(...d));
for(const x of [-191,-179,-161]){
 const h=200-distance(ray(x,-12,200,[0,-1,0]),roofNodes)/inch;
 assert(Math.abs(h-(116+(x+192)*29.7/89))<.01,'West hip gradient '+x);
}
for(const x of [116,134,150,168,175]){
 const top=244-.25*(x-106);
 const hit=distance(ray(x,481.65,310,[0,-1,0]),trimNodes);
 assert(hit<Infinity&&310-hit/inch<=top-.5,'End panel breaks the roof at '+x);
 assert(distance(ray(x,483,219,[0,0,1]),trimNodes)<2*inch,'Open end panel '+x);
}
for(const x of [198,225,254,274]){
 const y=110+(283-x)*.25;
 assert(distance(ray(x,286,y,[0,0,1]),trimNodes)<11*inch,'Porch return '+x);
}
const crown=distance(ray(171,479,270,[0,-1,0]),trimNodes);
assert(crown/inch>44,'Upper crown above the zinc');
const steel=nodes.filter(n=>n.getName()==='Joinery metal');
assert(distance(ray(-6,462.5,405,[0,-1,0]),steel)<18*inch,'Flue cap');
assert(distance(ray(-1.5,467,375,[0,-1,0]),steel)>20*inch,'Square flue corner');
console.log('PASS · west hip, rear sloped panel, porch returns and round flue');

// Sweep every sunroom bay, including the narrow piers. The trim must
// stop short of the siding, and the courses must wrap onto the return.
const sunroom=nodes.filter(n=>n.getName()==='Shell sunroom siding');
assert.equal(sunroom.length,1);
const panels=mesh('Shell sunroom siding');
assert.equal(panels.getMaterial(),mesh('Shell siding').getMaterial());
assert(data.audit.layers['Walls and siding'].includes(nodes.indexOf(sunroom[0])));
for(let i=0;i<panels.getAttribute('POSITION').getCount();i++){
 const h=panels.getAttribute('POSITION').getElement(i,[])[1]/inch;
 assert(Math.abs(panels.getAttribute('TEXCOORD_0').getElement(i,[])[1]*48+h)<.001);
}
for(const h of [9,23,32,104,108]){
 for(let n=204;n<477;n+=3){
  const r=ray(-215,n,h,[1,0,0]),d=distance(r,sunroom);
  assert(Math.abs(d/inch-35.9)<.01&&d<distance(r,trimNodes),'West siding '+[n,h]);
 }
 const r=ray(-157,511,h,[0,0,1]);
 assert(distance(r,sunroom)<distance(r,trimNodes),'North return '+h);
}
for(const n of [212,247,284,319,356,391,428,463]){
 assert.equal(distance(ray(-215,n,68,[1,0,0]),sunroom),Infinity,'Blocked sash '+n);
}
// The shed should have no exposed roof underside or line of sight
// through the wedge at the lower 5:12 pitch.
for(const x of [-185,-174,-162,-151,-143,-126,-110,-100]){
 const surface=119.3+(x+190)*30.7/92;
 // At the outer end only, the soffit should hide the underside of the metal.
 const lower=115+1/6+(x+150)*5/12;
 if(x< -151.5){
  const r=ray(x,487,110,[0,1,0]);
  assert(distance(r,trimNodes)<distance(r,roofNodes),'Sunroom soffit '+x);
 }
 if(x>=-150){
  for(let h=lower+.25;h<surface-.3;h+=.5)
   assert(distance(ray(x,494,h,[0,0,1]),trimNodes)<5*inch,'Roof return '+[x,h]);
 }
}
const pipe=ray(-215,481,48,[1,0,0]);
assert(distance(pipe,steel)+2*inch<distance(pipe,trimNodes),'Downspout buried in corner board');
assert(distance(ray(-186.6,494,109.81,[0,0,1]),steel)<12*inch,'Disconnected bend');
assert(distance(ray(-186.6,494,105,[0,0,1]),steel)>15*inch,'Boxed gutter bend');
// Test the full garage, including the short rear returns that could
// otherwise leave a bright dot at the end of a standing seam.
const caps=new Set();
for(const name of ['Joinery siding','Shell siding','Joinery trim','Shell plaster']){
 const pos=mesh(name).getAttribute('POSITION');
 for(let i=0;i<pos.getCount();i++){
  const [x,h,z]=pos.getElement(i,[]).map(v=>v/inch);
  // The upper house eaves also project over the first 12 inches.
  if(-z<=492||-z>=784||x< -150||x>166||h>220)continue;
  assert(h<181-Math.abs(x-8)*5/12,'Garage penetration '+[name,x,-z,h]);
  if(Math.abs(h-119.35)<.01)caps.add(name+Math.sign(x));
 }
}
assert.equal(caps.size,4);
for(const n of [229.5,265.4,301.4,337.4,373.4,409.4,445.4]){
 const r=ray(-215,n,60,[1,0,0]);
 assert(distance(r,trimNodes)<36*inch,'Exposed siding between sashes '+n);
}
console.log('PASS · continuous sunroom siding, clear windows, roof intersection and gutter bend');
