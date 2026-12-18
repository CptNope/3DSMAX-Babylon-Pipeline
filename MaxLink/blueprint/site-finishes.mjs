// Seamless, repeatable maps shared by glTF, Cycles and Babylon. No remote assets.
import sharp from 'sharp';

const n=512,raw={width:n,height:n,channels:3};
function grain(seed){
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const field=Float32Array.from({length:n*n},()=>random()-.5);
 return (x,y,cells)=>{
  const u=x*cells/n,v=y*cells/n,i=Math.floor(u),j=Math.floor(v);
  const at=(a,b)=>field[((b+cells)%cells)*n+(a+cells)%cells];
  const ease=t=>t*t*(3-2*t),a=ease(u-i),b=ease(v-j);
  return (1-b)*((1-a)*at(i,j)+a*at(i+1,j))+b*((1-a)*at(i,j+1)+a*at(i+1,j+1));
 };
}
async function tile(doc,mat,kind,repeat){
 const lawn=kind==='turf',drive=kind==='lane';
 const sample=grain(lawn?2553:drive?9831:2816);
 const color=new Uint8ClampedArray(n*n*3),bump=new Uint8ClampedArray(color.length);
 const surface=new Uint8ClampedArray(color.length),height=new Float32Array(n*n);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=y*n+x,j=3*i;
  const cloud=sample(x,y,5)+.55*sample(x,y,14)+.32*sample(x,y,33);
  const fleck=sample(x,y,99),chip=sample(x,y,240),fine=sample(x,y,n);
  if(lawn){
   const thatch=sample(x,y,44)+.6*fleck;
   const blade=sample(x+y*137/328,y,328)+.52*chip;
   const v=158+27*cloud+74*thatch+78*blade;
   color.set([v+9+21*thatch,v+1,v-19-25*thatch],j);
   height[i]=.42*blade+.35*thatch+.13*fine;
  }else{
   const broom=drive?0:Math.sin(2*Math.PI*210*y/n+sample(x,y,19)*3);
   const pits=chip>.31?-36:chip<-.33?31:0;
   const v=drive?180+31*cloud+47*fleck+56*fine+pits:218+19*cloud+15*fleck+22*fine+7*broom;
   color.set([v+3*chip,v,v-4*chip],j);
   surface.set([255,208+25*cloud+25*chip+22*fine,0],j);
   height[i]=drive ? .32*chip+.23*fine+.08*fleck:.07*fine+.035*broom+.05*chip;
  }
 }
 for(let i=0;i<height.length;i++){
  const x=i%n,dx=height[i+(x? -1:n-1)]-height[i+(x===n-1?1-n:1)];
  const dy=height[(i+n)%height.length]-height[(i+height.length-n)%height.length];
  const unit=127/Math.hypot(dx,dy,1);
  bump.set([128+unit*dx,128+unit*dy,128+unit],i*3);
 }
 async function jpeg(channel,pixels){
  const tex=doc.createTexture(kind+' '+channel).setMimeType('image/jpeg');
  return tex.setImage(await sharp(Buffer.from(pixels),{raw}).jpeg({quality:86,chromaSubsampling:'4:4:4'}).toBuffer());
 }
 const old=mat.getBaseColorTexture();
 mat.setBaseColorTexture(await jpeg('color',color)).setNormalTexture(await jpeg('relief',bump))
  .setNormalScale(lawn ? .72:.53).setMetallicFactor(0).setRoughnessFactor(lawn ? .96:1);
 if(!lawn)mat.setMetallicRoughnessTexture(await jpeg('aggregate',surface));
 if(old&&!old.listParents().some(p=>p.propertyType==='Material'))old.dispose();
 // Project in metres on each face, including the sloping garage apron.
 for(const m of doc.getRoot().listMeshes())for(const p of m.listPrimitives()){
  if(p.getMaterial()!==mat)continue;
  const pos=p.getAttribute('POSITION'),normal=p.getAttribute('NORMAL');
  const uv=new Float32Array(2*pos.getCount());
  for(let i=0;i<pos.getCount();i++){
   const [x,y,z]=pos.getElement(i,[]),[nx,ny]=normal.getElement(i,[]);
   uv[2*i]=(Math.abs(nx)>.7?z:x)/repeat;
   uv[2*i+1]=(Math.abs(ny)>.7?z:-y)/repeat;
  }
  p.setAttribute('TEXCOORD_0',doc.createAccessor().setBuffer(pos.getBuffer()).setType('VEC2').setArray(uv));
 }
}
export async function siteFinishes(doc,mat){
 await tile(doc,mat('Floor • Lawn').setBaseColorFactor([.46,.69,.39,1]),'turf',3.73);
 await tile(doc,mat('Asphalt').setBaseColorFactor([.27,.275,.31,1]),'lane',3.96);
 await tile(doc,mat('Broom finish concrete').setBaseColorFactor([.60,.55,.51,1]),'apron',2.6);
}
