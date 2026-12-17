// Reuse approved texture sources or generate seamless physical-scale maps.
// Keep floor geometry intact so the grout bed still carries collisions.
import sharp from 'sharp';

async function hex(doc){
 const width=512,height=444,raw={width,height,channels:3},rgb=Buffer.alloc(width*height*3);
 const relief=new Float32Array(width*height),normals=Buffer.alloc(rgb.length);
 let seed=271;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const glazes=Array.from({length:32},()=>246+random()*7);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const u=x*8/width,v=y*4/height;
  // Nearest centre on two staggered, interleaved triangular lattices.
  let distance=Infinity,shade;
  for(const offset of [0,.5]){
   const a=Math.round(u-offset),b=Math.round(v-offset);
   const dx=Math.abs(u-a-offset),dy=Math.abs(v-b-offset)*Math.sqrt(3);
   const d=Math.max(dx,.5*dx+Math.sqrt(.75)*dy);
   if(d<distance){distance=d;shade=glazes[(a%8)+8*(b%4)];}
  }
  const j=x+width*y,lip=Math.max(0,Math.min(1,(.491-distance)*32));
  const level=161+lip*(shade-161)+random()*2;
  relief[j]=lip;
  rgb[3*j]=level;rgb[3*j+1]=level-2;rgb[3*j+2]=level-6;
 }
 const sample=(x,y)=>relief[(x+width)%width+width*((y+height)%height)];
 for(let j=0;j<relief.length;j++){
  const x=j%width,y=Math.floor(j/width);
  const u=sample(x-1,y)-sample(x+1,y),v=sample(x,y+1)-sample(x,y-1);
  const s=127/Math.hypot(u,v,1);
  normals[j*3]=128+s*u;normals[j*3+1]=128+s*v;normals[j*3+2]=128+s;
 }
 const texture=async pixels=>doc.createTexture().setMimeType('image/png').setImage(await sharp(pixels,{raw}).png().toBuffer());
 return doc.createMaterial('Ivory hex mosaic').setBaseColorFactor([.87,.85,.80,1])
   .setMetallicFactor(0).setRoughnessFactor(.32).setBaseColorTexture(await texture(rgb))
   .setNormalTexture(await texture(normals)).setNormalScale(.38);
}

export async function surfaces(doc){
 const root=doc.getRoot(),mat=name=>root.listMaterials().find(m=>m.getName()===name);
 const tile=root.listNodes().find(n=>n.getName()==='Joinery tile').getMesh().listPrimitives()[0];
 const pos=tile.getAttribute('POSITION').getArray(),norm=tile.getAttribute('NORMAL').getArray();
 const idx=tile.getIndices(),a=idx.getArray(),wall=[],floor=[];
 for(let i=0;i<a.length;i+=3){
  const j=3*a[i],h=pos[j+1]/.0254;
  const top=norm[j+1]>.99&&(Math.abs(h-.07)<.005||Math.abs(h-120.19)<.005);
  (top?floor:wall).push(a[i],a[i+1],a[i+2]);
 }
 // Five rectangles plus the five-sided floor under the corner sink.
 if(floor.length!==39)throw Error('Expected six Blueprint tile beds');
 const mosaic=tile.clone().setMaterial(await hex(doc));
 mosaic.setIndices(idx.clone().setArray(new a.constructor(floor)));
 idx.setArray(new a.constructor(wall));
 const uv=tile.getAttribute('TEXCOORD_0').clone(),coords=uv.getArray().slice();
 for(let i=0;i<pos.length/3;i++){
  coords[2*i]=pos[3*i]/(.0254*16);
  coords[2*i+1]=pos[3*i+2]/(.0254*8*Math.sqrt(3));
 }
 mosaic.setAttribute('TEXCOORD_0',uv.setArray(coords));
 root.listScenes()[0].addChild(doc.createNode('Floor • Hex mosaic').setMesh(doc.createMesh('Porcelain hex').addPrimitive(mosaic)));

 // Neutral quartz replaces the old square marble floor texture on counters.
 const stone=mat('marble_01');
 stone.setBaseColorTexture(null).setNormalTexture(null).setBaseColorFactor([.88,.838,.766,1]);
 const glaze=mat('Pearl grout'),side=256,grid=Buffer.alloc(side*side*3);
 for(let i=0;i<side*side;i++){
  const x=i%64,y=Math.floor(i/side)%64,edge=Math.min(x,63-x,y,63-y);
  const v=edge===0?163:edge===1?220:edge===2?251:243;
  grid[3*i]=v;grid[3*i+1]=v;grid[3*i+2]=v-3;
 }
 const tileMap=doc.createTexture().setMimeType('image/png')
     .setImage(await sharp(grid,{raw:{width:side,height:side,channels:3}}).png().toBuffer());
 glaze.setBaseColorTexture(tileMap).setBaseColorFactor([.98,.97,.94,1]).setRoughnessFactor(.26);
 const panel=root.listMeshes().find(m=>m.getName()==='Pearl grout').listPrimitives()[0];
 const tileUV=panel.getAttribute('TEXCOORD_0').getArray();
 for(let i=0;i<tileUV.length;i+=2){
  tileUV[i]*=39/16;
  tileUV[i+1]=tileUV[i+1]*39/16+.125;
 }
 const linen=mat('rough_linen');
 for(const name of ['Ivory canvas','Linen cushions','Oatmeal wool','Stonewashed flax','Terry cotton']){
  mat(name).setNormalTexture(linen.getNormalTexture()).setNormalScale(name==='Terry cotton'?.54:.28);
 }
 mat('Terry cotton').setBaseColorTexture(linen.getBaseColorTexture());
 const oak=mat('oak_veneer_01');
 mat('Maple boards').setBaseColorTexture(oak.getBaseColorTexture())
    .setNormalTexture(oak.getNormalTexture()).setNormalScale(.38).setBaseColorFactor([1,.83,.52,1]);
 mat('Oiled walnut').setBaseColorFactor([.43,.188,.089,1]);
 mat('wooden_floor_02').setBaseColorFactor([.59,.39,.25,1]).setNormalScale(.63);
 mat('Dark walnut').setBaseColorFactor([.064,.027,.018,1]);
 mat('Slate').setBaseColorFactor([.027,.021,.019,1]);
}
