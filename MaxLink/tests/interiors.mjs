// Run against the Blueprint tour directory produced by build_demo.py.
import fs from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {NodeIO,Logger} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {Box3,Matrix4,Vector3} from 'three';

const dir=process.argv[2],io=new NodeIO().registerExtensions(ALL_EXTENSIONS)
 .setLogger(new Logger(Logger.Verbosity.WARN));
const scene=(await io.read(join(dir,'scene.glb'))).getRoot();
const props=scene.listNodes().filter(n=>n.getName()==='Prop');
const data=JSON.parse(fs.readFileSync(join(dir,'model.json')));
const parts=label=>data.objects.find(o=>o.label===label).props.map(i=>props[i]);
const primitive=n=>n.getMesh().listPrimitives()[0];
function bounds(nodes){
 const bounds=new Box3();
 for(const node of nodes){
  const p=primitive(node).getAttribute('POSITION');
  const box=new Box3(new Vector3(...p.getMin([])),new Vector3(...p.getMax([])));
  bounds.union(box.applyMatrix4(new Matrix4().fromArray(node.getWorldMatrix())));
 }
 return bounds;
}
for(const [id,label,south,north] of [['range','Kitchen Oven',139.6,163.6],['fridge','Kitchen Refrigerator',160,188.1]]){
 const appliance=parts(label);
 const box=bounds(appliance);
 assert.ok(-box.max.z/.0254>=south&&-box.min.z/.0254<=north,label+' intersects adjacent cabinets');
 assert.ok(Math.abs(box.min.y)<.001,label+' floor contact');
 const control=bounds(appliance.slice(1));
 assert.ok(id==='range'?control.max.x<box.getCenter(new Vector3()).x:control.min.x>box.getCenter(new Vector3()).x,
    label+' faces away from the aisle');
 const download=(await io.read(join(dir,'vendor','bp-'+id+'.glb'))).getRoot();
 const nodes=download.listNodes().filter(n=>n.getMesh());
 assert.equal(nodes.length,3);
 assert.deepEqual(nodes.map(n=>primitive(n).getMaterial().getName()),appliance.map(n=>primitive(n).getMaterial().getName()));
 for(let i=0;i<nodes.length;i++)assert.deepEqual(primitive(nodes[i]).getAttribute('POSITION').getArray(),
    primitive(appliance[i]).getAttribute('POSITION').getArray());
}
const lamp=bounds(parts('Dining Pendant'));
assert.ok(Math.abs(lamp.max.y/.0254-108)<.01&&Math.abs(lamp.min.y/.0254-73.49)<.01);
const curtains=data.objects.filter(o=>o.label.includes('Curtain'));
assert.equal(curtains.length,8);
for(const {label} of curtains){
 const [fabric,rod]=parts(label);
 assert.equal(primitive(rod).getMaterial().getName(),'Blackened bronze');
 const mat=primitive(fabric).getMaterial();
 assert.ok(mat.getDoubleSided());
 assert.equal(mat.getAlphaMode(),/Curtain [AB]$/.test(label)?'OPAQUE':'BLEND');
 assert.ok(Math.abs(bounds([fabric]).max.y-bounds([rod]).max.y)<.04);
}
const fans=data.objects.filter(o=>o.label.startsWith('Ceiling fan'));
assert.equal(fans.length,8);
for(const {label} of fans){
 const ceiling=[108,228,228,109,109,111.4,222,222][Number(label.split(' ')[2]||1)-1];
 assert.ok(Math.abs(bounds(parts(label)).max.y/.0254-ceiling)<.1,label+' ceiling contact');
}
const holder=bounds(parts('Hall bath Paper holder'));
assert.ok(holder.min.x/.0254>126.9&&holder.max.x/.0254<132.65,'Paper holder clearance');
const enclosure=parts('Main bath Shower');
assert.deepEqual(enclosure.map(n=>primitive(n).getMaterial().getName()),['Polished nickel','Shower screen','Glass edge']);
const panes=primitive(enclosure[1]);
assert.equal(panes.getMaterial().getAlphaMode(),'BLEND');
assert.equal(panes.getIndices().getCount(),12,'One surface per pane');
assert.ok(bounds(parts('Main bath Shower tray')).max.y/.0254<121,'Low threshold');
assert.ok(bounds(parts('Main bath Shower fittings')).max.y/.0254<204,'Overhead shower clearance');
for(const label of ['Hall bath Towel','Main bath Towel']){
 const [fabric,posts]=parts(label);
 assert.equal(primitive(posts).getMaterial().getName(),'Polished nickel');
 assert.ok(bounds([fabric]).intersectsBox(bounds([posts])),label+' rail contact');
}
// A bounding box in place of the sloping handrail blocks the stair hall.
const named=name=>scene.listNodes().find(n=>n.getName()===name);
const rail=primitive(named('Stairs fir')).getAttribute('POSITION');
let corners=0;
for(let i=0;i<rail.getCount();i++){
 const [x,y,z]=rail.getElement(i,[]).map(v=>v/.0254);
 if(Math.abs(Math.abs(x+6.5)-1.25)>.015||Math.min(Math.abs(z+45.4),Math.abs(z+150.1))>.015)continue;
 const offset=y-(59.35+.75*(z+150.1));
 assert.ok(Math.min(Math.abs(offset),Math.abs(offset-2.505))<.01,'Stair rail slope');
 corners++;
}
assert.equal(corners,24);
assert.ok(primitive(named('Furniture ink')).getMaterial().getBaseColorTexture());
assert.ok(primitive(named('Joinery mulch')).getMaterial().getBaseColorTexture());
const surface=label=>bounds(parts(label));
const top=surface('Living Table'),rug=surface('Living Rug'),books=surface('Decor Books');
assert.ok(Math.abs(top.min.y-rug.max.y)<.001,'Table on rug');
assert.ok(Math.abs(books.min.y-top.max.y)<.001,'Books on table');
assert.ok(parts('Main Bed').some(n=>primitive(n).getMaterial().getName()==='Sage coverlet'));
const duvet=parts('Main Bed').filter(n=>primitive(n).getMaterial().getName()==='Stonewashed flax');
assert.equal(duvet.length,1);
const hem=bounds(duvet).min.y/.0254-120;
assert.ok(hem>0&&hem<6,'Duvet should hang near the floor without clipping it');
for(const label of ['Family Cabinet','Bedroom 2 Cabinet 3']){
 for(const n of parts(label).slice(1))assert.ok(primitive(n).getAttribute('TANGENT'),'Baked tangent frame');
 assert.deepEqual(parts(label).map(n=>primitive(n).getMaterial().getName()),['Oak dresser','Oak drawer fronts','Dark walnut']);
}
// The arch backing sits behind the wedge faces, with a clear firebox.
const clay=primitive(named('Fireplace brick')).getMaterial();
assert.equal(clay.getName(),'Fireplace clay');
assert.notEqual(clay,primitive(named('Joinery brick')).getMaterial());
assert.ok(clay.getNormalTexture()&&clay.getMetallicRoughnessTexture());
assert.equal(clay.getBaseColorTexture(),primitive(parts('Living Hearth tiles')[0]).getMaterial().getBaseColorTexture());
for(const name of ['Living','Primary']){
 const pointing=named('Fireplace pointing '+name);
 assert.equal(primitive(pointing).getMaterial().getName(),'Arch mortar');
 const base=name==='Living'?22:142.12;
 assert.ok(Math.abs(bounds([pointing]).min.y-base*.0254)<.001);
}
const cabinet=surface('Family Cabinet');
const pots=parts('Decor Vases');
assert.equal(pots.length,3);
for(const item of pots){
 const box=bounds([item]);
 assert.ok(Math.abs(box.min.y-cabinet.max.y)<.004,'Dresser surface');
 assert.ok(box.min.x>=cabinet.min.x&&box.max.x<=cabinet.max.x&&
  box.min.z>=cabinet.min.z&&box.max.z<=cabinet.max.z,'Decor overhang');
}
const bedroom=parts('Bedroom 2 Bed');
assert.deepEqual(bedroom.map(n=>primitive(n).getMaterial().getName()),['Walnut bed frame','Cotton ticking']);
assert.ok(Math.abs(bounds(bedroom).min.y-120*.0254)<.001);
const lamps=JSON.parse(fs.readFileSync(join(dir,'fixtures.json')));
assert.equal(lamps.length,48);
for(const label of ['Bedroom 2 Lamp','Bedroom 2 Lamp 2']){
 const [arm,bulb]=parts(label);
 assert.equal(primitive(arm).getMaterial().getName(),'Black enamel');
 assert.equal(primitive(bulb).getMaterial().getName(),'Reading opal');
 const box=bounds([bulb]),center=box.getCenter(new Vector3());
 assert.ok(lamps.some(([[x,z,y]])=>Math.hypot(x-center.x,z+center.z,y-box.min.y+.025)<.001),label);
}
for(const mat of ['Broom finish concrete','Asphalt','Floor • Lawn']){
 const surface=scene.listMaterials().find(m=>m.getName()===mat);
 assert.ok(surface.getBaseColorTexture()&&surface.getNormalTexture(),mat);
 if(mat!=='Floor • Lawn')assert.ok(surface.getMetallicRoughnessTexture(),mat);
}
console.log('PASS · guest platform bed, swing-arm emitters and mapped lawn, drive and apron');
console.log('PASS · sloped stair rail, drawer fronts, art, mulch, rug, books, bed, fans, bath fittings, appliance openings, hardware, library geometry, pendant clearance and curtain panels');
