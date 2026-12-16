/** Process a static, self-contained GLB. Never edit the source file. */
import fs from 'node:fs';
import {dirname, resolve, basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {NodeIO, PropertyType as T, Logger} from '@gltf-transform/core';
import {ALL_EXTENSIONS, KHRMaterialsUnlit} from '@gltf-transform/extensions';
import {weld, prune, dedup} from '@gltf-transform/functions';
import {skyBake, localMesh} from './sky-bake.mjs';

const normalize=s=>s.trim().toLowerCase();
const supported=new Set(ALL_EXTENSIONS.map(e=>e.EXTENSION_NAME));
const banned=new Set(['EXT_meshopt_compression','KHR_meshopt_compression','KHR_draco_mesh_compression',
    'KHR_texture_basisu','EXT_mesh_gpu_instancing','KHR_materials_variants','KHR_mesh_primitive_restart']);
function guard(bytes){
    if(bytes.readUInt32LE()!==0x46546c67 || bytes.readUInt32LE(4)!==2 || bytes.readUInt32LE(8)!==bytes.length)
        throw Error('Expected a complete binary GLB 2.0 file.');
    const json=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
    for(const item of [...(json.buffers||[]),...(json.images||[])])
        if('uri' in item)throw Error('Embed all images and buffers in the source GLB.');
    for(const ext of [...(json.extensionsUsed||[]),...(json.extensionsRequired||[])])
        if(!supported.has(ext)||banned.has(ext))throw Error('Unsupported processing extension '+ext);
    if(json.scenes?.length!==1 || !json.meshes?.length || json.animations?.length || json.skins?.length ||
        json.meshes.some(m=>m.primitives.some(p=>p.targets?.length || (p.mode??4)!==4 || p.attributes.POSITION==null)))
        throw Error('Processing requires a single static scene of triangle meshes without skins or morph targets.');
}
function metrics(root,size){
    const pos=new Set();let triangles=0;
    for(const n of root.listNodes())for(const p of n.getMesh()?.listPrimitives()??[]){
        const a=p.getAttribute('POSITION');pos.add(a);
        triangles+=(p.getIndices()||a).getCount()/3;
    }
    return {bytes:size,nodes:root.listNodes().length,triangles,positionRows:[...pos].reduce((s,a)=>s+a.getCount(),0)};
}
function convert(root,records,report){
    if(!Array.isArray(records))throw Error('Material profile must be an array.');
    const names=root.listMaterials();
    const valid=x=>Number.isFinite(x)&&x>=0&&x<=1;
    for(const item of records){
        const key=normalize(item.name);
        const matches=names.filter(m=>normalize(m.getName())===key);
        const m=matches[0];
        if(!key||matches.length!==1||records.filter(r=>normalize(r.name)===key).length!==1){
            report.warnings.push(item.name+' • no unique material match');continue;
        }
        if(item.skip || m.getAlphaMode()!=='OPAQUE'||m.listExtensions().length||
            m.getBaseColorTexture()||m.getMetallicRoughnessTexture()||m.getEmissiveTexture()||
            m.getNormalTexture()||m.getOcclusionTexture()){
            report.warnings.push(item.name+' • preserved exporter material ('+(item.skip||'textured or complex')+')');continue;
        }
        if(!Array.isArray(item.linearRGB)||item.linearRGB.length!==3||!item.linearRGB.every(valid)||
           !valid(item.metalness)||!valid(item.glossiness)||typeof item.useRoughness!=='boolean')
            throw Error('Invalid scalar VRayMtl values for '+item.name);
        m.setBaseColorFactor([...item.linearRGB,1]).setMetallicFactor(item.metalness)
         .setRoughnessFactor(item.useRoughness?item.glossiness:1-item.glossiness);
        report.converted++;
    }
}
function applyCompleteMaps(doc,manifest,report){
    const rows=JSON.parse(fs.readFileSync(manifest,'utf8'));
    if(!Array.isArray(rows)||!rows.length)throw Error('Expected a list of complete maps.');
    const used=new Set(),unlit=doc.createExtension(KHRMaterialsUnlit);
    for(const {node,file,uv=0} of rows){
        const hits=doc.getRoot().listNodes().filter(n=>n.getName()===node&&n.getMesh());
        if(!node||hits.length!==1||used.has(node))throw Error('Expected a unique mesh node named '+node);
        if(!Number.isInteger(uv)||uv<0||uv>7||basename(file)!==file||/[/\\:]/.test(file)||!file.toLowerCase().endsWith('.png'))
            throw Error('Expected a local PNG filename and zero-based UV set.');
        const path=resolve(dirname(manifest),file);
        if(fs.lstatSync(path).isSymbolicLink())throw Error('Linked images are not supported.');
        const data=fs.readFileSync(path);
        if(data.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw Error('Invalid PNG signature for '+node);
        const mesh=localMesh(doc,hits[0]);
        const color=doc.createTexture().setImage(data).setMimeType('image/png');
        const mat=doc.createMaterial(node+' • complete').setMetallicFactor(0).setRoughnessFactor(1)
            .setBaseColorTexture(color).setExtension('KHR_materials_unlit',unlit.createUnlit());
        mat.getBaseColorTextureInfo().setTexCoord(uv);
        for(const p of mesh.listPrimitives()){
            if(!p.getAttribute('TEXCOORD_'+uv))throw Error(node+' lacks TEXCOORD_'+uv);
            if(p.getMaterial() && p.getMaterial().getAlphaMode()!=='OPAQUE')
                throw Error('Complete maps require opaque surfaces: '+node);
            p.setAttribute('COLOR_0',null).setMaterial(mat);
        }
        used.add(node);report.completeMaps++;
    }
}
export async function processScene(source,destination,opts={}){
    if(fs.existsSync(destination)||resolve(source)===resolve(destination))
        throw Error('Choose a new output file. Existing files are never replaced.');
    if(!destination.toLowerCase().endsWith('.glb'))throw Error('Output must end in .glb');
    const bytes=fs.readFileSync(source);guard(bytes);
    const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).setLogger(new Logger(Logger.Verbosity.WARN));
    const doc=await io.readBinary(bytes),root=doc.getRoot();
    const before=metrics(root,bytes.length);
    const report={before,converted:0,completeMaps:0,skyVertices:0,warnings:[]};
    if(opts.materials)convert(root,JSON.parse(fs.readFileSync(opts.materials,'utf8')),report);
    if(opts.bakes)applyCompleteMaps(doc,opts.bakes,report);
    const compact=()=>prune({propertyTypes:[T.MESH,T.PRIMITIVE,T.ACCESSOR,T.MATERIAL,T.TEXTURE],
        keepAttributes:true,keepExtras:true,keepSolidTextures:true,keepLeaves:true});
    await doc.transform(compact(),weld(),dedup({propertyTypes:[T.ACCESSOR,T.MESH]}));
    if(opts.sky)report.skyVertices=skyBake(doc);
    await doc.transform(compact(),dedup({propertyTypes:[T.ACCESSOR,T.MESH]}));
    const out=await io.writeBinary(doc);
    const after=metrics(root,out.length);
    if(before.nodes!==after.nodes||before.triangles!==after.triangles)throw Error('Unexpected topology change. Inspect degenerate triangles.');
    report.after=after;
    fs.writeFileSync(destination,out,{flag:'wx'});
    return report;
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
    try{
        const {positionals,values}=parseArgs({allowPositionals:true,options:{
            sky:{type:'boolean'},materials:{type:'string'},bakes:{type:'string'}}});
        if(positionals.length!==2)throw Error('node process.mjs input.glb new.glb [--sky] [--materials input.json] [--bakes bakes.json]');
        const report=await processScene(...positionals,values);
        console.log(JSON.stringify(report,null,2));
    }catch(e){console.error(e.message);process.exitCode=1;}
}
