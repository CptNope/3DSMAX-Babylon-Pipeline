// The two surrounds share the new running bond. Do not change the porch,
// piers or chimneys that use the original brick_wall_001 material.
import sharp from 'sharp';

export async function masonry(doc){
 const root=doc.getRoot(),fire=root.listNodes().find(n=>n.getName()==='Fireplace brick');
 const wall=fire.getMesh().listPrimitives()[0],hearth=root.listMaterials().find(m=>m.getName()==='Hearth brick');
 const width=768,height=512,raw={width,height,channels:3};
 const rgb=Buffer.alloc(width*height*3),heights=new Float32Array(width*height);
 const normal=Buffer.alloc(rgb.length),finish=Buffer.alloc(rgb.length);
 let state=5127;
 const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
 const kiln=Array.from({length:128},()=>[rand()*35-17,rand()*13-6,rand()]);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=y*width+x,j=3*i,row=y>>5,u=(x+(row%2)*48)%width;
  const [tone,warm,pit]=kiln[row*8+Math.floor(u/96)];
  const dx=u%96,dy=y%32,grit=rand()-.5;
  const edge=Math.min(dx+.5,95.5-dx,dy+.5,31.5-dy)+grit*.95+.41*Math.sin(x*.28+y*.43);
  const face=Math.max(0,Math.min(1,(edge-1.25)/1.25));
  const drag=4*Math.sin(dx*.13+pit*12)*Math.cos(dy*.39+pit)+3*Math.sin(dy*.98+dx*.14);
  const grain=grit*21+drag+tone-(rand()<.042?rand()*42:0);
  const clay=[153+grain+warm,83+grain*.76-warm,57+grain*.63-warm];
  for(let c=0;c<3;c++)rgb[j+c]=Math.round(clay[c]*face+([143,119,98][c]+grit*27)*(1-face));
  heights[i]=Math.min(1,edge/4)*1.35+.15*grit+.012*drag;
  finish[j]=255;finish[j+1]=Math.round(235-face*(20+pit*21)+grit*15);finish[j+2]=0;
 }
 for(let i=0;i<heights.length;i++){
  const x=i%width,n=heights.length;
  const dx=heights[i+(x?-1:width-1)]-heights[i+(x===width-1?1-width:1)];
  const dy=heights[(i+n-width)%n]-heights[(i+width)%n],s=127/Math.hypot(dx,dy,1);
  normal[3*i]=128+dx*s;normal[3*i+1]=128+dy*s;normal[3*i+2]=128+s;
 }
 async function map(name,bytes){
  const tex=doc.createTexture(name).setMimeType('image/jpeg');
  return tex.setImage(await sharp(bytes,{raw}).jpeg({quality:92,chromaSubsampling:'4:4:4'}).toBuffer());
 }
 const [clay,relief,surface]=await Promise.all([map('Fired clay',rgb),map('Recessed joints',normal),map('Kiln finish',finish)]);
 const surround=doc.createMaterial('Fireplace clay');
 for(const mat of [surround,hearth]){
  mat.setBaseColorTexture(clay).setBaseColorFactor([.83,.75,.70,1])
   .setNormalTexture(relief).setNormalScale(.65).setMetallicFactor(0).setRoughnessFactor(1)
   .setMetallicRoughnessTexture(surface);
 }
 wall.setMaterial(surround);
 // Keep the lightmap UVs and vertex order intact. Project 8 x 2 2/3 inch
 // courses in each wall plane and 8 x 4 inch pavers across horizontal slabs.
 for(const p of [wall,...root.listMeshes().flatMap(m=>m.listPrimitives()).filter(p=>p.getMaterial()===hearth)]){
  const xyz=p.getAttribute('POSITION'),norm=p.getAttribute('NORMAL'),uv=p.getAttribute('TEXCOORD_0');
  for(let i=0;i<xyz.getCount();i++){
   const [x,y,z]=xyz.getElement(i,[]).map(v=>v/.0254);
   const [nx,ny]=norm.getElement(i,[]);
   const upstairs=z< -300;
   const h=upstairs?y-120.12:y,w=upstairs?x-.2:z+98;
   const front=upstairs?z+473.41:x+186.4;
   if(p===wall&&Math.abs(front)<.015&&h>21&&h<37){
    // The two rings of actual wedge-shaped bricks have their own joints.
    // Sample inside a single brick rather than running horizontal mortar over them.
    const a=Math.atan2(w,h-22),r=Math.hypot(w,1.5*(h-22));
    const col=Math.round(a*4)+8;
    uv.setElement(i,[(col+.5+a*.19)/8,(6.5+(r-19)*.07)/16]);
   }else if(Math.abs(ny)>.8)uv.setElement(i,[(x+.75)/64,(z+.5)/64]);
   else uv.setElement(i,[(Math.abs(nx)>.7?z:x)/64+.032,-h/(16*8/3)]);
  }
 }
}
