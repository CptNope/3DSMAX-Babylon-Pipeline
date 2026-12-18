import sharp from 'sharp';

// Replace the four trim slabs and their glass overlays. Keep the original
// structural wall, jambs and the baked lightmap receivers intact.
export async function carriage(doc,{mesh,box,add,finish}){
 for(const [key,count] of [['trim',32],['glass',4]]){
  const node=doc.getRoot().listNodes().find(n=>n.getName()==='Joinery '+key);
  const p=node.getMesh().listPrimitives()[0],pos=p.getAttribute('POSITION').getArray();
  const idx=p.getIndices(),src=idx.getArray(),next=[];
  const onLeaf=i=>{
   const x=pos[3*i]/.0254,y=pos[3*i+1]/.0254,n=-pos[3*i+2]/.0254;
   return x>151.4&&x<154.6&&y>-15.6&&y<86.1&&Math.min(Math.abs(n-578),Math.abs(n-698))<48.1;
  };
  // One 24-vertex block per original box. A nearby apron return has
  // just one face inside the door bounds and must stay intact.
  const removed=new Set();
  for(let i=0;i<pos.length/3;i+=24){
   if(Array.from({length:24},(_,j)=>i+j).every(onLeaf))removed.add(i);
  }
  for(let i=0;i<src.length;i+=3){
   if(!removed.has(src[i]-src[i]%24))next.push(src[i],src[i+1],src[i+2]);
  }
  if(src.length-next.length!==count*36)throw Error('Garage leaf count '+key);
  idx.setArray(new src.constructor(next));
 }
 // Soft contact behind the rails and both diagonals in the panel's own
 // coordinates, also visible in the mobile renderer without a shadow map.
 const width=256,height=512,occlusion=Buffer.alloc(width*height);
 const rise=60,run=37.8,angle=Math.atan2(run,rise),length=Math.hypot(run,rise);
 for(let j=0;j<height;j++)for(let i=0;i<width;i++){
  const x=(i+.5)/width*48-24,y=(1-(j+.5)/height)*102-16;
  const inset=Math.abs(Math.abs(x-.45)*rise-Math.abs(y-19.3)*run)/length-1.95;
  const horizontal=Math.min(Math.abs(y-52.4)-2.6,Math.abs(y-83)-3,Math.abs(y+12.55)-2.95);
  const gap=Math.max(0,Math.min(18.9-Math.abs(x),horizontal,y<51?inset:100));
  occlusion[j*width+i]=Math.round(252-55*Math.exp(-gap*1.65)-14*Math.exp(-gap*.38));
 }
 const paint=finish('Carriage enamel',0xece1e1,.58);
 const inset=paint.clone().setName('Recessed panel').setBaseColorTexture(
  doc.createTexture('Carriage panel shadow').setMimeType('image/png')
   .setImage(await sharp(occlusion,{raw:{width,height,channels:1}}).png().toBuffer()));
 const backing=mesh(inset,box(47.88,101.4,1.5,0,35.2,.75));
 const prim=backing.listPrimitives()[0],pos=prim.getAttribute('POSITION'),uv=prim.getAttribute('TEXCOORD_0');
 for(let i=0;i<pos.getCount();i++){
  const [x,y,z]=pos.getElement(i,[]).map(v=>v/.0254);
  uv.setElement(i,z>1?[.5+x/48,(86-y)/102]:[.5,.18]);
 }
 const frame=mesh(paint,...[-1,1].map(s=>box(5,101.4,1.42,s*21.42,35.2,2.16,.15)),
  ...[[82.95,5.9],[52.4,5.2],[-12.55,5.9]].map(([y,h])=>box(37.9,h,1.42,0,y,2.16,.15)),
  ...[-1,1].map(s=>box(4.05,length,1.83,0,0,0,.16).rotateZ(s*angle).translate(0,20,2.38+s*.025)));
 for(const n of [578,698])for(const s of [-1,1])
  add('Garage '+n+' '+(s<0?'left':'right')+' leaf',151.5,n+24*s,0,Math.PI/2,backing,frame);
}
