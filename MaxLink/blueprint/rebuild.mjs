/** Blueprint-specific reconstruction from measured profiles and CC0 props.
 * Dimensions are inches east, north, up. Only the generated GLB is published. */
import fs from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {gunzipSync,gzipSync} from 'node:zlib';
import {NodeIO,Logger} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {prune} from '@gltf-transform/functions';
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import sharp from 'sharp';
import validator from 'gltf-validator';

const [folder,studio]=process.argv.slice(2);
const file=name=>join(folder,name), read=name=>JSON.parse(fs.readFileSync(file(name)));
const hash=b=>createHash('sha256').update(b).digest('hex');
const seed=gunzipSync(fs.readFileSync(file('seed.gz')));
if(hash(seed)!=='9424293b5964356b654d49d047306b35a08a670cc24b9bcc48a160c50a1bbe84')throw Error('Expected the approved asset seed');
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).setLogger(new Logger(Logger.Verbosity.WARN));
const doc=await io.readBinary(seed),root=doc.getRoot(),scene=root.listScenes()[0],buffer=root.listBuffers()[0];
const nodes=root.listNodes(),mat=root.listMaterials();
const schedule=read('plan.json'),batches=new Map(),motion=new Map(),lights=[];
const unit=.0254,vec=(x,y,z)=>new T.Vector3(x,y,z);
const world=([x,y,z])=>[x*unit,z*unit,-y*unit];
const rgb=hex=>new T.Color(hex).toArray();
function finish(name,hex,rough=.76,metal=0){
 return doc.createMaterial(name).setBaseColorFactor([...rgb(hex),1]).setRoughnessFactor(rough).setMetallicFactor(metal);
}
const M={plaster:finish('Lime plaster',0xc6beb3),trim:finish('Painted casings',0xf6f2e6),cab:finish('Millwork',0xf0ebde),
 siding:finish('Clapboard',0x9d9893),roof:finish('Zinc roof',0x646567,.44,.4),ceiling:finish('Ceilings',0xf9f5ed),
 metal:finish('Stainless',0xaaada9,.32,.71),iron:finish('Cast iron',0x252528,.54,.52),stone:mat[51],brass:mat[57],
 oak:mat[1],glass:mat[8],floor:mat[11],brick:mat[10],marble:mat[25],flax:mat[9],quilt:mat[21],lamp:mat[20],ember:mat[24],
 fir:mat[1].clone().setName('Stained fir').setBaseColorFactor([.55,.31,.17,1]),tile:finish('Porcelain',0xe4e0d7),
 mulch:finish('Earth',0x513827),rug:finish('Persian wool',0x975740),ink:finish('Ink',0x344544),paper:finish('Paper',0xebe2c9),
 upholstery:finish('Armchair wool',0xc9b59c),velvet:finish('Juniper',0x55685f),fence:finish('Painted pickets',0xe9e5db)};
M.floor.setBaseColorFactor([.65,.5,.34,1]);
mat[46].setBaseColorFactor([.23,.126,.094,1]);
M.sage=finish('Boxwood',0x465932);
M.leaf=finish('Laurel',0x7b8755);
M.bloom=finish('Hydrangea',0xe2d4ca);
M.rattan=finish('Rattan',0xb07b4f);
M.slate=finish('Slate',0x19181a);
M.brick.setBaseColorFactor([.54,.32,.24,1]);
M.lamp.setBaseColorFactor([1,.87,.7,1]);
const cloth=M.flax.getBaseColorTexture();
M.upholstery.setBaseColorTexture(cloth).setBaseColorFactor([.83,.62,.4,1]);
M.velvet.setBaseColorTexture(cloth).setBaseColorFactor([.23,.29,.18,1]);
async function pattern(m,fn){
 const data=Buffer.alloc(256*256*3);
 for(let y=0;y<256;y++)for(let x=0;x<256;x++){
  const c=fn(x,y);
  for(let k=0;k<3;k++)data[(y*256+x)*3+k]=Math.max(0,Math.min(255,c[k]));
 }
 m.setBaseColorTexture(doc.createTexture().setMimeType('image/png').setImage(await sharp(data,{raw:{width:256,height:256,channels:3}}).png().toBuffer()));
}
await pattern(M.siding,(x,y)=>{const t=y%32,f=t===0?133:t<6?177+12*t:251-.3*t;return [f,f,f]});
await pattern(M.roof,(x,y)=>{const v=x%64,n=v===0?137:v<4?250:208;return [n,n,n]});
await pattern(M.rug,(x,y)=>{
 const u=Math.abs(x%128-64),v=Math.abs(y%128-64),d=u+v,a=Math.abs(u-v);
 const c=d<8||d>109?[56,72,71]:Math.abs(d-26)<4||Math.abs(d-48)<3||a<3&&d<55?[232,194,140]:
 Math.abs(d-64)<6?[43,63,73]:d<32?[162,66,42]:[175,100,73];
 return c.map(t=>t+((x*67+y*37+x*y)%31)-15);
});
M.rug.setBaseColorFactor([1,1,1,1]);
await pattern(M.upholstery,(x,y)=>{
 const c=(x%10<5?1:0)+(y%10<5?1:0),v=[246,166,64][c];return [v,v,v];
});
M.upholstery.setBaseColorFactor([.98,.97,.92,1]);
const widths={floor:100,oak:42,fir:46,brick:75,marble:75,siding:48,roof:64,rug:34,quilt:24,flax:24,upholstery:15,velvet:15};
// Keep one draw per finish, but retain contiguous vertex spans for object edits.
const objects=[];
let item;
function emit(geo,key,group='Joinery',matrix=null,door=''){
 const id=[group,key,door].join('/'),batch=batches.get(id)||{key,group,door,p:[],n:[],uv:[],i:[]};
 batches.set(id,batch);
 const start=batch.p.length/3;
 if(matrix)geo.applyMatrix4(matrix);
 const pos=geo.getAttribute('position'),norm=geo.getAttribute('normal'),lookup=new Map(),index=[];
 for(let i=0;i<pos.count;i++){
  const p=vec().fromBufferAttribute(pos,i),n=vec().fromBufferAttribute(norm,i);
  const code=[p.x,p.y,p.z,n.x,n.y,n.z].join(',');
  if(lookup.has(code)){index.push(lookup.get(code));continue;}
  index.push(batch.p.length/3);lookup.set(code,batch.p.length/3);
  batch.p.push(...world(p.toArray()));batch.n.push(n.x,n.z,-n.y);
  const s=widths[key]||35,top=Math.abs(n.z)>.72;
  batch.uv.push((Math.abs(n.x)>.72?p.y:p.x)/s,-(top&&key!=='siding'?p.y:p.z)/s);
 }
 for(let i=0;i<(geo.index?.count??pos.count);i++)batch.i.push(index[geo.index?.getX(i)??i]);
 if(item&&group==='Furniture'){
  const span=item.parts.find(a=>a[0]===key);
  if(span)span[2]=batch.p.length/3;
  else item.parts.push([key,start,batch.p.length/3]);
 }
 geo.dispose();
}
const box=(x,y,z,w,d,h,r=0)=> (r?new RoundedBoxGeometry(w,d,h,1,r):new T.BoxGeometry(w,d,h)).translate(x,y,z);
const cyl=(x,y,z,w,h,t=w)=>new T.CylinderGeometry(t,w,h,24).rotateX(Math.PI/2).translate(x,y,z);
function profile([axis,[a,b],loops]){
 const sorted=loops.map(r=>r.map(([x,y])=>new T.Vector2(x,y))).sort((x,y)=>Math.abs(T.ShapeUtils.area(y))-Math.abs(T.ShapeUtils.area(x)));
 const shape=new T.Shape(sorted[0]);
 for(const ring of sorted.slice(1))shape.holes.push(new T.Path(ring));
 const geo=new T.ExtrudeGeometry(shape,{depth:b-a,bevelEnabled:false}).translate(0,0,a);
 if(axis===0)geo.applyMatrix4(new T.Matrix4().set(0,0,1,0,1,0,0,0,0,1,0,0,0,0,0,1));
 if(axis===1)geo.applyMatrix4(new T.Matrix4().set(0,1,0,0,0,0,1,0,1,0,0,0,0,0,0,1));
 return geo;
}
const classify=m=>/glass/i.test(m)?'glass':/clapboard/i.test(m)?'siding':/wall paint/i.test(m)?'plaster':
 /wooden_floor/i.test(m)?'floor':/brick/i.test(m)?'brick':/roof_metal/i.test(m)?'roof':
 /brushed|chrome|stainless|mirror|galvani/i.test(m)?'metal':/fir/i.test(m)?'fir':
 /iron|bronze|vent|slate/i.test(m)?'iron':/counter/i.test(m)?'marble':/cabinet/i.test(m)?'cab':
 /ceiling/i.test(m)?'ceiling':/concrete|asphalt/i.test(m)?'stone':/tile/i.test(m)?'tile':/mulch/i.test(m)?'mulch':'trim';
function moving(name){
 const hit=name.match(/^(BP_Door5_F\d_\d+|BP_Door_\d+|BP_Gate_[SEN]|CL_FD)(?:_|$)/);
 return hit&&!/Casing|Sill|Jamb/.test(name)?hit[1]:'';
}
const measurements=b=>[(b[0]+b[3])/2,(b[1]+b[4])/2,(b[2]+b[5])/2,b[3]-b[0],b[4]-b[1],b[5]-b[2]];
for(const [name,b,m,outline] of schedule){
 if(!/^(BP_|CL_FD_)/.test(name)||/Lawn|HexFloor|RidgeCap_Hip/.test(name))continue;
 const [x,y,z,w,d,h]=measurements(b);
 if(Math.min(w,d,h)<.001)continue;
 const id=moving(name);
 let key=classify(m);
 let group=id?'Panel':/^BP_Fence/.test(name)?'Fence':/Stair/.test(name)?'Stairs':
 /Steps|Stoop|Garage_Step/.test(name)?'Steps':/Floor_House/.test(name)?'Walkable_Start • Ground floor':
 /F2_Floor_0/.test(name)?'Floor • Second floor':/Garage_Slab/.test(name)?'Floor • Garage':
 /Porch_Deck|Path_|BP_Walk_/.test(name)?'Floor • Veranda':
 /Wall_|Siding|Gable|Roof_|Ceil/.test(name)?'Shell':/Hearth/.test(name)?'Fireplace':'Joinery';
 if(group==='Fence'||id.startsWith('BP_Gate'))key=key==='iron'?'iron':'fence';
 if(/Stair_Tread/.test(name))key='oak';
 if(id){
  if(!motion.has(id))motion.set(id,[]);
  motion.get(id).push(b);
 }
 let geo;
 if(/^BP_Fix_F2_wall_2[45]$/.test(name)){
  // Restore the clear opening behind the dressing-room and bathroom doors.
  for(const [lo,hi] of [[b[1],238.9],[268.9,b[4]]])
   emit(box(x,(lo+hi)/2,z,w,hi-lo,h),key,group);
  emit(box(x,253.9,218,w,30,32),key,group);
  continue;
 }
 if(name.startsWith('BP_Roof_Porch_')){
  const side=name.at(-1),ax=side==='E'?0:1;
  const shape=new T.Shape((side==='E'?[[283,-89],[283,288],[194,288],[194,0]]:side==='W'?[[-192,-89],[-103,0],[-192,0]]:[[-192,-89],[283,-89],[194,0],[-103,0]]).map(v=>new T.Vector2(...v)));
  geo=new T.ExtrudeGeometry(shape,{depth:5,bevelEnabled:false});
  const pos=geo.attributes.position;
  for(let i=0;i<pos.count;i++)pos.setZ(i,pos.getZ(i)+111+(ax?pos.getY(i)+89:283-pos.getX(i))*29.7/89);
  geo.computeVertexNormals();
 }else if(/_Picket/.test(name)){
  const a=Math.max(w,d)/2;
  geo=profile([1,[-Math.min(w,d)/2,Math.min(w,d)/2],[[[-h/2,-a],[-h/2,a],[h/2-3,a],[h/2,0],[h/2-3,-a]]]]).rotateZ(d>w?Math.PI/2:0).translate(x,y,z);
 }else if(/_knob$|_ball/.test(name))geo=new T.SphereGeometry(1,10,7).scale(w/2,d/2,h/2).translate(x,y,z);
 else if(outline)geo=profile(outline);
 else geo=box(x,y,z,w,d,h);
 emit(geo,key,group,null,id);
 if(/^BP_Door5_F\d_\d+$/.test(name)){
  for(let j=-2;j<=2;j++)emit(box(x,y,z+j*14,w>d?w-7:w+.6,w>d?d+.6:d-7,10.6,.25),key,group,null,id);
 }
}
// Reuse only the CC0 furnishings, textures and original procedural garden.
const props=[];
function prop(indices,b,rotation=0,kind="Prop"){
 const [x,y,z,w,d,h]=measurements(b),box=new T.Box3();
 const turn=new T.Matrix4().makeRotationY(rotation);
 const parts=indices.map(i=>{
  const mesh=nodes[i].getMesh(),matrix=turn.clone().multiply(new T.Matrix4().fromArray(nodes[i].getWorldMatrix()));
  for(const p of mesh.listPrimitives()){
   const a=p.getAttribute("POSITION");
   for(let j=0;j<a.getCount();j++)box.expandByPoint(vec().fromArray(a.getArray(),3*j).applyMatrix4(matrix));
  }
  return {mesh,matrix};
 });
 const scale=vec(w*unit,h*unit,d*unit).divide(box.getSize(vec())),ctr=box.getCenter(vec());
 const t=new T.Matrix4().makeTranslation(...world([x,y,z])).scale(scale).multiply(new T.Matrix4().makeTranslation(-ctr.x,-ctr.y,-ctr.z));
 for(const {mesh,matrix} of parts){
  item.props.push(props.length);
  props.push(doc.createNode(kind).setMesh(mesh).setMatrix(t.clone().multiply(matrix).toArray()));
 }
}
const plant=[208,209,210,211];
for(const [name,b] of schedule){
 if(!name.startsWith('FUR_'))continue;
 const label=name.slice(4).replace(/_\d+$/,'').replaceAll('_',' ').replace(/AI\b/g,'')
  .replace('Dining5','Dining').replace('Marcel','Cabinet').replace('Bed3 Tyler','Bedroom 3 Bed')
  .replace('Sansevieria','Snake plant').replace('KitchenE','Kitchen').replace('Armchair','armchair')
  .replace(/^Lt /,'Light · ').replace('Fan Fan','Ceiling fan').replace('Bed2w','Bedroom 2')
  .replace('Bed2','Bedroom 2').replace('Bed3','Bedroom 3').replace('BathMain','Main bath')
  .replace('BathHall','Hall bath').replace('Bath1','Downstairs bath').replace('Ext Lamp','Outdoor lamp')
  .replace('Toilet2pc','Toilet').replace('LogBasket','Log basket').replace('Wall','Wall art');
 item={label,parts:[],props:[]};
 objects.push(item);
 const [x,y,z,w,d,h]=measurements(b),base=b[2],top=b[5];
 const place=(g,key)=>emit(g,key,'Furniture');
 const block=(key,...args)=>place(box(...args),key);
 const rod=(key,...args)=>place(cyl(...args),key);
 const frame=(angle=0)=>new T.Matrix4().makeRotationZ(angle).setPosition(x,y,base);
 if(/Yard_(Boxwood|French|Plectranthus|Hydrangea)/.test(name)){
  for(let i=0;i<13;i++){
   const t=i*2.4,r=Math.sqrt(i/13),a=x+w*.32*Math.cos(t)*r,j=y+d*.32*Math.sin(t)*r;
   const v=z+h*(.14-.27*r*r);
   place(new T.SphereGeometry(1,8,6).scale(w*.22,d*.22,h*.35).translate(a,j,v),i%4?'sage':'leaf');
   if(name.includes('Hydrangea')&&i%2)place(new T.IcosahedronGeometry(w*.066,1).translate(a,j,v+.32*h),'bloom');
  }
 }else if(/LogBasket/.test(name)){
  rod('rattan',x,y,base+5,10,10,13);
  for(let i=0;i<7;i++){
   place(new T.TorusGeometry(10+i*.49,.45,5,28).translate(x,y,base+1+i*1.5),'oak');
   place(cyl(0,0,0,2.2,15).rotateY(1.5).rotateZ(i*1.6).translate(x+3*Math.cos(i),y+4*Math.sin(i),base+9+i*.8),'fir');
  }
 }else if(/_Sofa_/.test(name))prop([189,190],b,w<d?-Math.PI/2:0);
 else if(/(Living|Family)_Table/.test(name))prop([193],b,w<d?0:Math.PI/2);
 else if(/Living_Plant/.test(name))prop(plant,b);
 else if(/Sansevieria/.test(name)){
  rod('tile',x,y,base+6,5,12,7);
  for(let i=0;i<19;i++){
   const t=i*2.4,r=1+i*.22;
   place(new T.SphereGeometry(1,6,7).scale(1.3,.37,8+i*.31).rotateY(r*.08).rotateZ(t).translate(x+Math.cos(t)*r,y+Math.sin(t)*r,base+19+i*.26),i%2?'leaf':'sage');
  }
 }
 else if(/Dining5_Chair/.test(name)){
  const angle=Math.atan2(158.4-x,y-67.6);
  prop([196],b.map((v,i)=>v+[-3*Math.sin(angle),3*Math.cos(angle),0][i%3]),angle+Math.PI);
 }
 else if(/Dining_Table/.test(name)){
  rod('oak',x,y,top-1,w/2,2);rod('fir',x,y,z,5,h-2,3);rod('fir',x,y,base+1,15,2,11);
 }else if(/_Rug/.test(name))block('rug',x,y,z,w,d,h);
 else if(/Armchair|Porch_(Chair|Rocker)/.test(name)){
  const porch=name.includes('Porch'),angle=porch?Math.PI:name.includes('Living')?-.14:name.includes('Main')?2.46:1.2;
  const make=(key,...v)=>emit(box(...v),key,'Furniture',frame(angle));
  const fabric=porch?'velvet':'upholstery';
  for(const a of [-1,1])for(const j of [-1,1])make('fir',13*a,12*j,5,2.2,2.2,10,.45);
  make('fir',0,0,10,31,29,3,.7);
  make(fabric,0,-1,15,27,26,7,2.5);
  make(fabric,0,-12,24,29,8,21,3);
  make(fabric,0,-9,26,25,6,20,2.8);
  for(const a of [-1,1]){
   make(fabric,14*a,0,17,5,30,13,2);
   make('oak',14*a,1,24,5.2,30,1.2,.5);
  }
  make('quilt',0,-3,22,17,5,9,2);
 }else if(/_Bed_|Bed3_Tyler/.test(name)){
  const l=Math.max(w,d),s=Math.min(w,d),turn=w>d?Math.PI/2:0;
  const make=(key,...v)=>emit(box(...v),key,'Furniture',frame(turn));
  make('oak',0,0,7,s-2,l-2,12,1);
  make('fir',0,l/2-1.6,h/2,s,3,h,1);
  for(let i=-5;i<=5;i++)make('oak',i*s/11,l/2-3.5,h/2,s/11-.22,.9,h-2,.25);
  make('paper',0,-1,17,s,l-4,10,3);
  make('quilt',0,-l*.139,21,s+1.7,l*.72,6,2.7);
  make('flax',0,-l*.307,24.7,s+2,l*.19,2,1);
  for(const a of [-1,1]){
   make('paper',s*.238*a,l*.329,26,s*.45,l*.197,9,4.2);
   make('upholstery',s*.226*a,l*.23,28,s*.35,8,11,3);
  }
 }else if(/Marcel/.test(name)){
  block('oak',x,y,z,w,d,h,1);
  for(let a=0;a<2;a++){
   block('fir',x+w/2,y,base+h*(.27+.46*a),1,d-1.7,h*.43,.45);
   block('brass',x+w/2+1,y,base+h*(.27+.46*a),1,4,.6);
  }
 }else if(/Lamp|_Lt_|Pendant/.test(name)){
  const ceil=/Light[12]|_Lt_|Pendant/.test(name),a=ceil?base+3:top-Math.min(h*.22,6);
  const r=Math.max(3,Math.min(10,(w+d)*.23));
  rod('brass',x,y,z,.55,h);rod('iron',x,y,ceil?top-.45:base+.5,r*.57,1);
  rod('lamp',x,y,a,r,ceil?4:Math.min(h*.45,12),r*.85);
  lights.push({xyz:[x*unit,y*unit,(a-(ceil?4:0))*unit],watts:ceil?19:14,size:.15,rgb:[1,.56,.27]});
 }else if(/Woodstove|GasStove/.test(name)){
  const main=name.includes('Main');
  block('iron',x,y,z+2,w,d,h-4,1.3);
  for(const i of [-1,1])for(const j of [-1,1])rod('iron',x+i*w*.4,y+j*d*.4,base+2,1.15,4,.82);
  block('iron',x,y,top-.6,w+1,d+1,1.6,.45);
  const face=(key,lift,width,height,depth)=>block(key,x+(main?0:w/2+depth),y-(main?d/2+depth:0),z+lift,main?width:1,main?1:width,height,.45);
  face('iron',1,14,11,.35);face('ink',1,11,8,.95);face('ember',-1,9,1.5,1.5);
  face('metal',7,7,.55,1.1);
  rod('iron',x,y,top+6,2.9,13);
 }else if(/Washing/.test(name)){
  block('paper',b[3]-7,y,z,14,d,h,1.2);
  place(cyl(0,0,0,9,1.3).rotateY(Math.PI/2).translate(b[3]-14,y,z),'iron');
 }else if(/Refrigerator|Oven/.test(name)){
  block('metal',x,y,z,w,d,h,1);
  if(/Oven/.test(name)){
   block('iron',x-w*.5,y,z,.65,d-4,h-12,.3);
   for(const dy of [-7,-2,2,7])block('brass',x-w*.5-1,y,top-3,1.8,1.7,1.7,.4);
   for(const dx of [-5,5])for(const dy of [-5,5])rod('iron',x+dx,y+dy,top+.25,4,.5);
  }else if(/Refrigerator/.test(name)){
   for(const dir of [-1,1])block('iron',x,y-d*.5,z+dir*4,1.2,1.8,h*.33,.5);
  }
 }else if(/_Wall_/.test(name)){
  const horizontal=w>d;
  block('fir',x,y,z,w,d,h);
  block('paper',x-(horizontal?0:w*.5),y-(horizontal?d*.5:0),z,horizontal?w*.92:.25,horizontal ? .25 : d*.92,h*.93);
  block('ink',x-(horizontal?0:w*.5+.21),y-(horizontal?d*.5+.21:0),z-1,horizontal?w*.64:.25,horizontal ? .25 : d*.64,h*.46);
 }else if(/Curtain/.test(name)){
  for(const a of [-1,1])for(let j=0;j<8;j++){
   const f=a*(.5-j*.029);
   block('flax',x+(w>d?f*w:Math.sin(j)*1.4),y+(w>d?Math.sin(j)*1.4:f*d),z,w>d?w*.04:1.5,w>d?1.5:d*.04,h,.6);
  }
 }else if(/TubAI|Toilet|SinkAI/.test(name)){
  block('tile',x,y,z,w,d,h,Math.min(w,d,h)*.29);
  block('metal',x,y,top-.35,w*.76,d*.74,.9,.42);
 }else if(/_Fan_/.test(name)){
  rod('iron',x,y,z,1,h);
  rod('lamp',x,y,base+2,5,4);
  for(let a=0;a<5;a++)emit(box(w*.25,0,6,w*.42,5,.7,.3),'fir','Furniture',frame(2*Math.PI*a/5));
 }else if(/_Books/.test(name)){
  for(let i=0;i<3;i++)block(['paper','ink','fir'][i],x+i*.4,y,base+i*1.1+.6,10,7,1);
 }else if(/_Vases|_Bowl/.test(name))rod('tile',x,y,z,w*.37,h,w*.24);
}
item=null;
// Connect the south gate to the entrance, retaining the measured east path.
emit(box(-2,-196,-29.62,43,142,.66),'stone','Floor • Walk');
for(const side of [1.67,3.2]){

 const x=-4.47/unit,y=side/unit;
 emit(box(x-2,y,79,6,1.5,1.5),'iron','Furniture');
 emit(cyl(x,y,77,3.2,4,1.7),'lamp','Furniture');
 lights.push({xyz:[-4.4,side,1.91],watts:22,size:.11,rgb:[1,.56,.26]});
}
// Firebox opening and raised hearth in front of the masonry.
const arch=[[1,81],[1,115],[20,115]];
for(let k=1;k<=18;k++)arch.push([20+11*Math.sin(k*Math.PI/18),98+17*Math.cos(k*Math.PI/18)]);
emit(profile([0,[-186,-185.6],[arch.map(([h,n])=>[n,h])]]),'slate','Fireplace');
emit(box(-173,98,.67,27,56,1.2,.4),'iron','Fireplace');
const attr=(a,t)=>doc.createAccessor().setType(t).setBuffer(buffer).setArray(a);
const receivers=[],doors=[];
for(const [id,rows] of motion){
 const bounds=[0,1,2].map(i=>Math.min(...rows.map(r=>r[i]))).concat([3,4,5].map(i=>Math.max(...rows.map(r=>r[i]))));
 const [x,y,z,w,d,h]=measurements(bounds);
 const hinge=[x,y,z],axis=w>d?0:1;
 hinge[axis]=bounds[axis+(id==='BP_Gate_N'?3:0)];
 doors.push({id:'D'+doors.length,gate:id.startsWith('BP_Gate'),center:world([x,y,z]),hinge:world(hinge),axis,
  height:h*unit,width:Math.max(w,d)*unit});
}
const ids=[...motion.keys()];
for(const node of scene.listChildren())scene.removeChild(node);
for(const node of props)scene.addChild(node);
for(const i of [212,214,215]){
 const node=nodes[i];
 node.setName(['Floor • Lawn','Path','Trunks','Canopy'][i-212]);
 if(i>212){
  // Clear the east approach and its sight line to the veranda.
  const prim=node.getMesh().listPrimitives()[0],p=prim.getAttribute('POSITION').getArray();
  const indices=prim.getIndices().getArray(),left=[];
  for(let k=0;k<indices.length;k+=3){
   const j=indices[k]*3;
   if(Math.hypot(p[j]-11,p[j+2]-3)<5||Math.hypot(p[j]-9.7,p[j+2]+5.1)<4)continue;
   left.push(...indices.slice(k,k+3));
  }
  prim.getIndices().setArray(new indices.constructor(left));
 }
 scene.addChild(node);
}
for(const {key,group,door,p,n,uv,i} of batches.values()){
 const m=M[key];
 if(!m)throw Error(key);
 const label=door?'Swing '+doors[ids.indexOf(door)].id+' '+key:group.startsWith('Walkable')||group==='Floor • Second floor'?group:group+' '+key;
 const prim=doc.createPrimitive().setMaterial(m).setAttribute('POSITION',attr(Float32Array.from(p),'VEC3'))
 .setAttribute('NORMAL',attr(Float32Array.from(n),'VEC3')).setAttribute('TEXCOORD_0',attr(Float32Array.from(uv),'VEC2'))
 .setIndices(attr(p.length/3<65535?Uint16Array.from(i):Uint32Array.from(i),'SCALAR'));
 scene.addChild(doc.createNode(label).setMesh(doc.createMesh(label).addPrimitive(prim)));
 if(group==='Shell'&&['plaster','siding','ceiling','roof'].includes(key)||group.startsWith('Walkable')||
    group==='Floor • Second floor'||group==='Floor • Garage')receivers.push(label);
}
root.setExtras({...root.getExtras(),assets:'Poly Haven CC0. See ../credits.txt for sources and adaptations.'});
await doc.transform(prune({keepAttributes:true,keepLeaves:false}));
const glb=await io.writeBinary(doc),report=await validator.validateBytes(glb);
if(report.issues.numErrors){console.error(report.issues.messages.filter(m=>m.severity===0).slice(0,3));throw Error('Invalid model');}
const source=JSON.parse(fs.readFileSync(studio)).review.views;
const views=[0,2,3,4,6,7,8,5,11,12,1,9,10].map(i=>{
 const {name,eye,target,mode}=source[i];
 return {name,eye,target,mode};
});
const info={meshes:root.listMeshes().length,materials:root.listMaterials().length,images:root.listTextures().length,
 triangles:root.listNodes().reduce((s,m)=>s+(m.getMesh()?.listPrimitives()[0].getIndices().getCount()||0)/3,0),bytes:glb.length,animations:0};
const meta={title:'Blueprint House',origin:'MaxLink',hash:hash(glb),file:'scene.glb',info,static:true,revision:1,warnings:[],doors,
 review:{views,style:'hdr',intensity:.28,rotation:54,client:{firm:'MaxLink',present:false,verticals:false,adapt:true,ev:-.19}}};
fs.writeFileSync(file('scene.glb'),glb);
fs.writeFileSync(file('model.gz'),gzipSync(glb,{level:9,mtime:0}));
fs.writeFileSync(file('model.json'),JSON.stringify(meta));
const pieces=objects.filter(o=>o.props.length||o.parts.length);
const counts=new Map();
for(const o of pieces){
 const n=(counts.get(o.label)||0)+1;
 counts.set(o.label,n);
 if(n>1)o.label+=' '+n;
}
fs.writeFileSync(file('objects.json'),JSON.stringify({hash:meta.hash,pieces}).replaceAll('},{"label"','},\n{"label"')+'\n');
fs.writeFileSync(file('index.html'),'<head></head>');
for(const evening of [false,true]){
 const k=evening?'evening':'day';
 fs.writeFileSync(file(k+'.json'),JSON.stringify({source:'scene.glb',output:k,size:2048,samples:evening?16:12,receivers,
  ignorePrefixes:['Swing ','Floor • Lawn','Trunks','Canopy','Prop','Fence'],lights:lights.map(l=>({...l,watts:l.watts*(evening?1:.53)})),evening}));
}
console.log(info,receivers,doors.length,lights.length,meta.hash,report.issues.numWarnings);
