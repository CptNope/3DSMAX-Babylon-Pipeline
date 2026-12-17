// Site survey in inches. Share branch structures and one leaf texture
// across independently editable trees. Orient every crown deterministically.
import fs from 'node:fs';
import {planting} from './planting.mjs';
import * as T from 'three';
const inch=.0254;
export const grade=-13.2/(371-154.8);
export const surface=x=>-16.2+(x-154.8)*grade;

export function grounds(doc,objects,{mesh,add,place,atlas,sprays,finish,rod,box,removeBox,mat}){
 const root=doc.getRoot(),buffer=root.listBuffers()[0];
 const rows=JSON.parse(fs.readFileSync(new URL('orchard.json',import.meta.url)));
 let state=93521;
 const rng=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
 const bark=finish('Orchard bark',0x594434,.97);
 const leaf=mat('Foliage').clone().setName('Orchard leaves').setBaseColorTexture(sprays).setAlphaCutoff(.38);
 const types=new Map(),counts=new Map();
 function grow(kind){
  if(types.has(kind))return types.get(kind);
  const pine=kind==='Pine',orchard=kind==='Apple',slender=kind==='Birch';
  const wood=[rod([0,0,0],[0,pine?95:64,0],pine?2.5:3.2,.65)];
  for(let i=0;i<5;i++){
   const a=i*2.4,r=pine?4:6;
   wood.push(rod([0,7+i,0],[r*Math.sin(a),.12,r*Math.cos(a)],1.65,.48,6));
  }
  const pos=[],normal=[],uv=[],color=[],indices=[];
  const base=({Pine:[.064,.134,.072],Birch:[.175,.27,.065],Apple:[.163,.231,.073],
   Redbud:[.17,.208,.073],Dogwood:[.155,.215,.09]})[kind]||[.105,.19,.053];
  function spray(x,y,z,a,width,height,lean){
   const start=pos.length/3,c=Math.cos(a),s=Math.sin(a),v=.72+rng()*.48;
   const n=new T.Vector3(x*.031,.4+(y-42)*.019,z*.031).normalize();
   for(const [u,t] of [[0,0],[1,0],[1,1],[0,1]]){
    const d=(u-.5)*width*(pine?1:.88),r=lean*(t-.5);
    pos.push((x+c*d+s*r)*inch,(y+height*(.5-t))*inch,(z-s*d+c*r)*inch);
    // Tip normals fan out around the branch. High leaves catch
    // more light and the inner forks stay cooler and darker.
    const axis=n.clone().add(new T.Vector3(c*(u-.5),.56-t,-s*(u-.5))).normalize();
    const variant=pine?2:slender?1:kind==='Dogwood'?3:0;
    normal.push(axis.x,axis.y,axis.z);
    uv.push((variant%2)*.5+.004+.492*u,(variant>>1)*.5+.004+.492*t);
    const k=v*(t?.71:1.22)*(.69+.49*y/100)*(.85+.28*Math.min(1,Math.hypot(x,z)/29));
    color.push(base[0]*k*(.72+.28*v),base[1]*k,base[2]*k*(1.23-.16*t));
   }
   indices.push(start,start+1,start+2,start,start+2,start+3);
  }
  for(let i=0;i<(pine?68:17);i++){
   const t=i/(pine?68:17),a=i*2.399+rng()*.32;
   const h=pine?9+88*t:(orchard?39:44)+44*t;
   const radius=(pine?38*(1-t)**1.08:35*Math.sqrt(1-t*t))*(.83+rng()*.25);
   const end=[Math.sin(a)*radius,h,Math.cos(a)*radius];
   wood.push(rod([0,pine?h+4:h*.61,0],end,pine?.64:1.24,.31));
   if(!pine){
    const fork=[end[0]*.61,h*.85,end[2]*.61];
    for(const side of [-1,1]){
     const b=a+side*.49;
     wood.push(rod(fork,[radius*.94*Math.sin(b),h+5,radius*.94*Math.cos(b)],.56,.12,4));
    }
   }
   for(let j=0;j<(pine?10:18);j++){
    const f=pine?.64+.39*rng():.26+.78*rng(),b=a+(rng()-.5)*1.3;
    const size=pine?3+20*(1-t):17+12*rng();
    spray(end[0]*f+(rng()-.5)*size*.59,h+size*(rng()-.38)*.63,
      end[2]*f+(rng()-.5)*size*.59,b+j*1.18,size,slender?size*.95:size*.72,pine?size*.46:12*(rng()-.5));
   }
  }
  const crown=doc.createPrimitive().setMaterial(leaf);
  for(const [key,array,size] of [['POSITION',pos,3],['NORMAL',normal,3],['TEXCOORD_0',uv,2],['COLOR_0',color,3]])
   crown.setAttribute(key,doc.createAccessor().setBuffer(buffer).setType('VEC'+size).setArray(Float32Array.from(array)));
  crown.setIndices(doc.createAccessor().setBuffer(buffer).setType('SCALAR').setArray(Uint16Array.from(indices)));
  const result=[mesh(bark,...wood),doc.createMesh('Orchard leaves').addPrimitive(crown)];
  types.set(kind,result);
  return result;
 }
 for(const [species,x,n,width,height] of rows){
  const count=(counts.get(species)||0)+1;counts.set(species,count);
  const label='Yard '+species+' '+count;
  const parts=grow(species);
  add(label,x,n,-30,rng()*Math.PI*2,...parts);
  for(const node of root.listNodes().slice(-2))node.setScale([width/100,height/100,width/100]);
 }
 planting(doc,place,finish,atlas);
 // Keep the older backdrop behind the surveyed row of evergreens.
 // Apply the same displacement to branch and canopy vertices.
 for(const name of ['Trunks','Canopy']){
  const p=root.listNodes().find(n=>n.getName()===name).getMesh().listPrimitives()[0];
  const xyz=p.getAttribute('POSITION').getArray();
  for(let i=2;i<xyz.length;i+=3)xyz[i]-=10*Math.max(0,Math.min(1,(-xyz[i]-13)/5));
 }
 // Replace the two boxed slabs with a continuous graded apron, court and lane.
 removeBox('stone',[154.8,520,-34,371,756,-16.2]);
 removeBox('stone',[371,520,-32,606,756,-29.4]);
 const asphalt=finish('Asphalt',0x64656a,.95),cement=finish('Broom finish concrete',0xb8b1a6,.94);
 for(const node of root.listNodes()){
  if(['Floor • Veranda stone','Steps stone','Joinery stone'].includes(node.getName()))
   node.getMesh().listPrimitives()[0].setMaterial(cement);
 }
 const apron=box(216.2,4,236,262.9,-2,-638);
 const pos=apron.attributes.position;
 for(let j=0;j<pos.count;j++)pos.setY(j,pos.getY(j)+surface(pos.getX(j)));
 apron.computeVertexNormals();
 add('Yard Garage apron',0,0,0,0,mesh(cement,apron));
 add('Yard Drive and lane',0,0,0,0,mesh(asphalt,box(235,2.6,236,488.5,-30.7,-638),
    box(144,2.6,2050,534,-30.7,505)));
 objects.set('Yard Blue SUV',{label:'Yard Blue SUV',parts:[],props:[]});
}
