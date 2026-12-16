/** Add a verified diffuse-light atlas to an existing MaxLink static snapshot. */
import fs from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {NodeIO,Logger} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
const sha=b=>createHash('sha256').update(b).digest('hex');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
export async function attach(folder,dest,variants=false){
 const layout=read(join(folder,'layout.json')),uv=fs.readFileSync(join(folder,'uv.bin'));
 const file=name=>join(dest,name),data=read(file('model.json'));
 const content=fs.readFileSync(file('scene.glb'));
 if(!data.static||data.file!=='scene.glb'||sha(content)!==data.hash)throw Error('Use an intact MaxLink website snapshot.');
 if(data.hash!==layout.source&&!variants)throw Error('Model hash differs. Bake this exact snapshot or verify a related variant.');
 const doc=await new NodeIO().registerExtensions(ALL_EXTENSIONS).setLogger(new Logger(Logger.Verbosity.WARN)).readBinary(content);
 const nodes=doc.getRoot().listNodes();
 const used=new Set();let cursor=0;
 for(const row of layout.receivers){
  const hits=nodes.filter(n=>n.getName()===row.name),n=hits[0],ps=n?.getMesh()?.listPrimitives(),p=ps?.[0],a=p?.getAttribute('POSITION');
  if(used.has(row.name)||hits.length!==1||ps?.length!==1||!a||a.getCount()!==row.count||row.start!==cursor||
    p.getAttribute('TEXCOORD_1')||sha(a.getArray())!==row.positions||n.getParentNode()||
    n.getMatrix().some((x,i)=>x!==(i%5===0?1:0))||
    !p.getIndices()||sha(Uint32Array.from(p.getIndices().getArray()))!==row.topology)
   throw Error('Lightmap receiver has changed or is ambiguous: '+row.name);
  used.add(row.name);cursor+=row.count;
 }
 if(!cursor||uv.byteLength!==cursor*8||!new Float32Array(uv.buffer,uv.byteOffset,cursor*2).every(v=>Number.isFinite(v)&&v>=0&&v<=1))
  throw Error('Bad lighting UVs');
 const raw=fs.readFileSync(join(folder,'diffuse.f32')),size=Math.sqrt(raw.length/12);
 if(!Number.isInteger(size)||size<64||size>4096)throw Error('Expected a square RGB float bake up to 4096 px.');
 const src=new Float32Array(raw.buffer,raw.byteOffset,raw.length/4),rgb=Buffer.alloc(src.length);
 // Compress irradiance to a bounded linear multiplier. Preserve albedo and real-time sun.
 for(let i=0;i<src.length;i+=3){
  const y=.2126*src[i]+.7152*src[i+1]+.0722*src[i+2];
  for(let k=0;k<3;k++){
   if(!Number.isFinite(src[i+k])||src[i+k]<0)throw Error('Invalid light sample');
   const f=.44+1.61*(.40*y+.60*src[i+k])/(.215+y);
   rgb[i+k]=Math.min(255,Math.round(102*f));
  }
 }
 const image=await sharp(rgb,{raw:{width:size,height:size,channels:3}}).blur(size>=2048?1.85:1.12).raw().toBuffer();
 for(let y=size-Math.max(4,Math.ceil(size*.0015));y<size;y++)image.fill(102,(y*size+size-8)*3,(y+1)*size*3);
 const png=await sharp(image,{raw:{width:size,height:size,channels:3}}).png().toBuffer();
 const html=fs.readFileSync(file('index.html'),'utf8'),tag='<script defer src="baked-light.js"></script>';
 if(!html.includes('</head>'))throw Error('Unexpected viewer HTML.');
 if(!data.bakedLight&&['light.png','light-uv.bin','baked-light.js'].some(name=>fs.existsSync(file(name))))throw Error('Lightmap paths already occupied.');
 const emitters=(layout.emitters||[]).map(({name,rgb,alpha})=>{
  if(typeof name!=='string'||!Array.isArray(rgb)||rgb.length!==3||!rgb.every(x=>Number.isFinite(x)&&x>=0&&x<=10)||
      !Number.isFinite(alpha)||alpha<0||alpha>1||doc.getRoot().listMaterials().filter(m=>m.getName()===name).length!==1)
   throw Error('Expected a unique emitter with RGB and opacity.');
  return {name,rgb,alpha};
 });
 data.bakedLight={version:1,hash:data.hash,vertices:cursor,bytes:png.length,size,emitters,receivers:layout.receivers.map(({name,start,count})=>({name,start,count}))};
 fs.writeFileSync(file('light-uv.bin'),uv);
 fs.writeFileSync(file('light.png'),png);
 fs.copyFileSync(fileURLToPath(new URL('./baked-light.js',import.meta.url)),file('baked-light.js'));
 if(!html.includes(tag))fs.writeFileSync(file('index.html'),html.replace('</head>',tag+'\n</head>'));
 fs.writeFileSync(file('model.json'),JSON.stringify(data));
 console.log(data.device||'Snapshot',size,'px',cursor,'vertices',png.length+uv.length,'bytes');
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 const [a,b,arg]=process.argv.slice(2);
 if(!a||!b||(arg&&arg!=='--variant'))throw Error('node lightmaps/attach.mjs baked-folder website-folder [--variant]');
 await attach(resolve(a),resolve(b),arg==='--variant');
}
