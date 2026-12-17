// Original illustrations for the three existing framed prints. The
// 3:1 strip uses one material. Keep the paper mats and frame ownership.
import sharp from 'sharp';

export async function prints(){
 let svg='<svg xmlns="http://www.w3.org/2000/svg" width="1536" height="512">';
 for(let i=0;i<3;i++){
  const x=i*512;
  const [sky,sun,back,front]=[
   ['#e6dabc','#cc814d','#849181','#344f50'],
   ['#c1d5d1','#eee4bf','#698780','#123a3d'],
   ['#e9c8a9','#b55837','#9c8c6e','#424f43']
  ][i];
  svg+='<g transform="translate('+x+' 0)"><rect width="512" height="512" fill="'+sky+'"/>'+
   '<circle cx="'+[323,156,262][i]+'" cy="'+[147,194,123][i]+'" r="62" fill="'+sun+'"/>';
  for(let k=0;k<3;k++){
   let d='M0 512';
   for(let u=0;u<=512;u+=4){
    const v=233+k*67+32*Math.sin(u*.012+1.2*k+i*3)+11*Math.sin(u*.031+k*3+2*i);
    d+='L'+u+' '+v.toFixed(1);
   }
   svg+='<path d="'+d+'L512 512Z" fill="'+[back,sky,front][k]+'"/>';
  }
  for(let j=0;j<4;j++){
   const a=74+j*37+i*105,b=398-j%2*21;
   svg+='<path transform="translate('+a+' '+b+')" fill="'+front+'" d="M-4 50V-14H-34L-16 -58H-29L-9 -103H-19L0 -157L21 -104H9L29 -58H15L35 -14H4V50Z"/>';
  }
  svg+='</g>';
 }
 return sharp(Buffer.from(svg+'</svg>')).png().toBuffer();
}

// The Max handrail arrived as a single axis-aligned board. Keep the upper
// landing rails intact and follow the measured 7.5 in rise per 10 in run.
// End faces stay plumb against the two newels.
function stairRail(root){
 const p=root.listNodes().find(n=>n.getName()==='Stairs fir').getMesh().listPrimitives()[0];
 const pos=p.getAttribute('POSITION'),norm=p.getAttribute('NORMAL'),uv=p.getAttribute('TEXCOORD_0');
 const inch=.0254;
 let changed=0;
 for(let j=0;j<pos.getCount();j++){
  const [x,y,z]=pos.getElement(j,[]).map(v=>v/inch);
  if(Math.abs(Math.abs(x+6.5)-1.25)>.015||
     Math.min(Math.abs(z+45.4),Math.abs(z+150.1))>.015||
     Math.min(Math.abs(y-59.35),Math.abs(y-140.38))>.015)continue;
  const top=y>100,run=z+150.1,height=59.35+.75*run+(top?2.505:0);
  pos.setElement(j,[x*inch,height*inch,z*inch]);
  const [nx,ny,nz]=norm.getElement(j,[]);
  if(Math.abs(ny)>.9)norm.setElement(j,[0,.8*ny,-.6*ny]);
  uv.setElement(j,[(Math.abs(nz)>.9?x:1.25*run)/39,(Math.abs(nx)>.9?Number(top)*2:x)/39]);
  changed++;
 }
 if(changed!==24)throw Error('Unexpected stair rail corners '+changed);
}

export async function finishing(doc){
 const root=doc.getRoot();
 stairRail(root);
 const print=root.listNodes().find(n=>n.getName()==='Furniture ink').getMesh().listPrimitives()[0];
 const pos=print.getAttribute('POSITION'),uv=print.getAttribute('TEXCOORD_0');
 if(pos.getCount()!==72)throw Error('Check framed print positions');
 for(let j=0;j<3;j++){
  const a=j*24,points=Array.from({length:24},(_,i)=>pos.getElement(a+i,[]));
  const x=points.map(p=>j===2?p[0]:p[2]),y=points.map(p=>p[1]);
  const unit=(v,i)=>(v[i]-Math.min(...v))/(Math.max(...v)-Math.min(...v));
  for(let i=0;i<24;i++)uv.setElement(a+i,[(j+.02+.96*unit(x,i))/3,.98-.96*unit(y,i)]);
 }
 const art=doc.createTexture('Three landscapes').setMimeType('image/png').setImage(await prints());
 print.getMaterial().setBaseColorFactor([.81,.78,.73,1]).setBaseColorTexture(art).setRoughnessFactor(.95);

 // Bark chips in a tileable bed, aligned to world coordinates in metres.
 const bed=root.listNodes().find(n=>n.getName()==='Joinery mulch').getMesh().listPrimitives()[0];
 const size=512,raw={width:size,height:size,channels:3},pixels=Buffer.alloc(size*size*3);
 let seed=735;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let k=0;k<4800;k++){
  const x=rand()*size,y=rand()*size,a=rand()*6.28,w=1+rand()*3,l=2+rand()*14;
  const tone=70+rand()*122;
  for(let u=-l;u<l;u++)for(let v=-w;v<w;v++){
   if((u/l)**2+(v/w)**2>1)continue;
   const i=(Math.round(x+u*Math.cos(a)-v*Math.sin(a))+size)%size;
   const j=(Math.round(y+u*Math.sin(a)+v*Math.cos(a))+size)%size;
   const shade=tone*(.91+.13*v/w)+22*rand();
   for(let ch=0;ch<3;ch++)pixels[(j*size+i)*3+ch]=Math.round(shade*[1,.91,.82][ch]);
  }
 }
 const bark=doc.createTexture('Pine mulch').setMimeType('image/jpeg')
  .setImage(await sharp(pixels,{raw}).jpeg({quality:83}).toBuffer());
 bed.getMaterial().setBaseColorTexture(bark).setRoughnessFactor(.95);
 const coords=bed.getAttribute('TEXCOORD_0'),p=bed.getAttribute('POSITION');
 for(let i=0;i<coords.getCount();i++){
  const [x,,z]=p.getElement(i,[]);
  coords.setElement(i,[x/1.15,z/1.15]);
 }
}
