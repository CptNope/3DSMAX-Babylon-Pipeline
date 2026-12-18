// Procedural finishes for the public reconstruction. All distances in metres.
import sharp from 'sharp';
import {masonry} from './masonry.mjs';
import {siteFinishes} from './site-finishes.mjs';

async function texture(doc,name,pixels,width,height){
 // Reserve the index before encoding so parallel work cannot reorder GLB
 // image slots and invalidate project hashes during a no-change sync.
 const map=doc.createTexture(name).setMimeType('image/png');
 return map.setImage(await sharp(pixels,{raw:{width,height,channels:3}}).png().toBuffer());
}

async function zinc(doc,mat){
 const roof=doc.getRoot().listNodes().find(n=>n.getName()==='Shell roof').getMesh().listPrimitives()[0];
 const p=roof.getAttribute('POSITION'),n=roof.getAttribute('NORMAL'),uv=roof.getAttribute('TEXCOORD_0');
 if(roof.getMaterial()!==mat)throw Error('Roof finish mismatch');
 for(let i=0;i<p.getCount();i++){
  const [x,y,z]=p.getElement(i,[]),[nx,ny,nz]=n.getElement(i,[]);
  // Project along the eave on every pitch, including the two side porches.
  // Keep the edge flashings flat. The bake uses separate coordinates.
  const side=Math.abs(nx)>Math.abs(nz);
  const across=side?z:x,run=side?x:z;
  uv.setElement(i,ny>.5?[across/1.6256,(run*ny-y*(side?nx:nz))/1.6256]:
    [.12+(across%1)*.035,(y+run)/1.6256]);
 }
 // Four 16-inch pans. A shadow at the fold keeps the seam readable in
 // distant mip levels, while a sloping normal catches moving highlights.
 const width=512,height=128,size=width*height*3;
 const base=Buffer.alloc(size),normal=Buffer.alloc(size),surface=Buffer.alloc(size);
 const panel=[.99,.94,1,.965],tau=2*Math.PI;
 for(let i=0;i<size;i+=3){
  const x=i/3%width,y=Math.floor(i/3/width),u=(x%128)-64,v=y/height*tau;
  const d=Math.abs(u),fold=Math.exp(-.16*u*u),shadow=Math.exp(-.032*(u-1)**2);
  const ripple=Math.sin(tau*x/32+.36*Math.sin(v*2))+.55*Math.cos(v+tau*x/64);
  const c=(201-114*shadow+108*fold+4*ripple)*panel[x>>7];
  base.fill(Math.round(c),i,i+3);
  const slope=.77*u*fold+.014*ripple,s=127/Math.hypot(1,slope);
  normal[i]=128+s*slope;normal[i+1]=128;normal[i+2]=128+s;
  surface[i]=255;surface[i+1]=Math.round(119+11*ripple-23*fold);surface[i+2]=143;
 }
 // Keep the published texture order for saved walkthroughs.
 const [finish,fold,patina]=await Promise.all([
  texture(doc,'Zinc finish',surface,width,height),
  texture(doc,'Fold profile',normal,width,height),
  texture(doc,'Patinated zinc',base,width,height)
 ]);
 const old=mat.getBaseColorTexture();
 mat.setBaseColorTexture(patina).setNormalTexture(fold).setNormalScale(.67)
   .setBaseColorFactor([.082,.081,.098,1]).setMetallicRoughnessTexture(finish)
   .setMetallicFactor(1).setRoughnessFactor(1);
 if(!old.listParents().some(p=>p.propertyType==='Material'))old.dispose();
}

async function joinery(doc,mat){
 const oak=mat('oak_veneer_01'),wood=mat('Maple boards');
 const {data,info}=await sharp(oak.getBaseColorTexture().getImage()).removeAlpha().raw().toBuffer({resolveWithObject:true});
 // Keep grain and pores registered. Give each stave a slightly different
 // stain and let darker pores scatter more light than the polished grain.
 const color=Buffer.alloc(data.length),finish=Buffer.alloc(data.length);
 const stain=[.92,1,.86,.96,.89,1,.94,.88];
 const avg=data.reduce((sum,v,i)=>sum+(i%3===0?v:0),0)/(data.length/3);
 for(let i=0;i<data.length;i+=3){
  const u=(i/3%info.width)*8/info.width,board=Math.floor(u);
  const v=(data[i]-avg)/255,edge=u-board<.011;
  const gain=stain[board]*(edge ? .8 : 1);
  for(let j=0;j<3;j++)color[i+j]=Math.round(Math.min(255,Math.max(0,(data[i+j]+85*v)*gain)));
  finish[i]=255;finish[i+1]=Math.round(Math.min(248,Math.max(92,158-180*v+(edge?46:0))));finish[i+2]=0;
 }
 // Retain the grain at full scale. A lower resolution suffices for the broad lobe.
 const jpeg=async (name,pixels,size,quality)=>{
  const map=doc.createTexture(name).setMimeType('image/jpeg');
  return map.setImage(await sharp(pixels,{raw:info}).resize(size)
    .jpeg({quality,chromaSubsampling:'4:4:4'}).toBuffer());
 };
 const [roughness,grain]=await Promise.all([
  jpeg('Oil and pores',finish,384,88),jpeg('Edge glued maple',color,768,91)
 ]);
 wood.setBaseColorTexture(grain).setBaseColorFactor([.9,.81,.72,1])
   .setNormalTexture(oak.getNormalTexture()).setNormalScale(.29)
   .setMetallicRoughnessTexture(roughness).setRoughnessFactor(wood.getRoughnessFactor()*1.5);
}

async function quartz(doc,mat){
 const width=256,raw=Buffer.alloc(width*width*3);
 let seed=2367;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let i=0;i<raw.length;i+=3){
  const chip=random(),v=249-Math.round(random()*7+(chip<.045?random()*49:0));
  raw[i]=v;raw[i+1]=v;raw[i+2]=v-1;
 }
 const aggregate=await texture(doc,'Quartz aggregate',raw,width,width);
 for(const name of ['Warm quartz','marble_01'])mat(name).setBaseColorTexture(aggregate);
}

export async function finishes(doc,mat){
 await zinc(doc,mat('Zinc roof'));
 await joinery(doc,mat);
 await quartz(doc,mat);
 await siteFinishes(doc,mat);
 await masonry(doc);
}
