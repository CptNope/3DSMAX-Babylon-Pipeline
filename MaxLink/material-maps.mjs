/** Translate only flat, local bitmaps. Color is sRGB. Data channels are linear bytes. */
import fs from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {KHRTextureTransform} from '@gltf-transform/extensions';

function mapping(map) {
    const uv=map.uv??0, tile=map.tile??[1,1],offset=map.offset??[0,0];
    if(!Number.isInteger(uv)||uv<0||uv>7||!Array.isArray(tile)||tile.length!==2||
        !tile.every(n=>Number.isFinite(n)&&n>0&&n<=1024))throw Error('unsupported UV mapping');
    if(!Array.isArray(offset)||offset.length!==2||!offset.every(n=>Number.isFinite(n)&&Math.abs(n)<=2048))
        throw Error('unsupported UV offset');
    return {uv,tile,offset};
}
async function readMap(folder,map,limit,color) {
    const file=map.file;
    if(typeof file!=='string'||!file||/[\\/:\0]/.test(file)||!/^.+\.(png|jpe?g)$/i.test(file))
        throw Error('expected a local PNG or JPEG filename');
    const path=join(folder,file),info=fs.lstatSync(path,{throwIfNoEntry:false});
    if(!info?.isFile()||info.size>64*1024*1024)throw Error('image missing, linked or over 64 MiB');
    try{
        const bytes=fs.readFileSync(path);
        if(!['89504e470d0a1a0a','ffd8ff'].some(h=>bytes.subarray(0,h.length/2).toString('hex')===h))
            throw Error();
        const image=sharp(bytes,{limitInputPixels:8192**2,ignoreIcc:!color,failOn:'warning'});
        const meta=await image.metadata();
        if(!['png','jpeg'].includes(meta.format)||meta.pages>1||meta.orientation>1)throw Error();
        if(map.size!==undefined&&(meta.width!==map.size||meta.height!==map.size||meta.format!=='png'))
            throw Error('unexpected dimensions');
        const decoded=await image.removeAlpha().toColourspace('srgb')
            .resize(limit,limit,{fit:'inside',withoutEnlargement:true})
            .raw().toBuffer({resolveWithObject:true});
        if(!color&&['gamma22','srgb'].includes(map.dataEncoding)){
            const decode=x=>map.dataEncoding==='gamma22'?x**2.2:x<=.04045?x/12.92:((x+.055)/1.055)**2.4;
            const lut=Uint8Array.from({length:256},(_,i)=>Math.round(255*decode(i/255)));
            for(let i=0;i<decoded.data.length;i+=3)decoded.data[i]=lut[decoded.data[i]];
        }
        return decoded;
    }catch(e){
        if(e.message==='unexpected dimensions')throw Error('expected a '+map.size+' px square PNG');
        throw Error('use an upright, single image up to 64 megapixels');
    }
}
function normalMap({data,info},height,flip) {
    const {width:w,height:h}=info;
    const out=Buffer.alloc(w*h*3);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const k=3*(y*w+x);
        let dx,dy,dz;
        if(height){
            const at=(u,v)=>data[3*(((v+h)%h)*w+(u+w)%w)]/255;
            dx=at(x-1,y)-at(x+1,y);
            dy=at(x,y+1)-at(x,y-1);
            dz=1;
        }else{
            dx=data[k]/127.5-1;
            dy=(data[k+1]/127.5-1)*(flip?-1:1);
            dz=data[k+2]/127.5-1;
        }
        const scale=127.5/Math.hypot(dx,dy,dz);
        out[k]=Math.round(127.5+dx*scale);
        out[k+1]=Math.round(127.5+dy*scale);
        out[k+2]=Math.round(127.5+dz*scale);
    }
    return {data:out,info};
}
// glTF stores roughness in G for both finishes. Pair it with clearcoat
// coverage in R or metalness in B. Both input images use their red channel.
async function pack(surface,weight,invert,weightChannel) {
    const width=Math.max(surface?.info.width||0,weight?.info.width||0);
    const height=Math.max(surface?.info.height||0,weight?.info.height||0);
    async function pixels(source){
        if(!source)return null;
        if(source.info.width===width&&source.info.height===height)return source.data;
        return sharp(source.data,{raw:source.info}).resize(width,height,{fit:'fill'}).raw().toBuffer();
    }
    const [s,m]=await Promise.all([pixels(surface),pixels(weight)]);
    // KHR_materials_sheen pairs sRGB tint with linear roughness in alpha.
    if(weightChannel==='rgb'){
        const data=Buffer.alloc(width*height*4,255);
        for(let i=0,j=0;i<data.length;i+=4,j+=3){
            if(m){data[i]=m[j];data[i+1]=m[j+1];data[i+2]=m[j+2];}
            if(s)data[i+3]=invert?255-s[j]:s[j];
        }
        return {data,info:{width,height,channels:4}};
    }
    const data=Buffer.alloc(width*height*3,255);
    for(let i=0;i<data.length;i+=3){
        if(s)data[i+1]=invert?255-s[i]:s[i];
        if(m)data[i+weightChannel]=m[i];
    }
    return {data,info:{width,height,channels:3}};
}

export function mapWriter(doc,folder,limit=2048){
    if(![512,1024,2048,4096].includes(limit))throw Error('Choose a texture limit of 512, 1024, 2048 or 4096.');
    const shared=new Map();
    return async (primitives,slots,role)=>{
        const isMR=role==='surface',coat=role==='coat',sheen=role==='sheen';
        const items=isMR?[slots.roughness||slots.glossiness,slots.metalness]:
            coat?[slots.coatGlossiness,slots.coatAmount]:
            sheen?[slots.sheenRoughness||slots.sheenGlossiness,slots.sheenColor]:
            [role==='normal'?slots.normal||slots.height:slots[role]];
        const first=items.find(Boolean);
        if(!first)return null;
        const {uv,tile,offset}=mapping(first);
        if(items.some(m=>m&&JSON.stringify(mapping(m))!==JSON.stringify({uv,tile,offset})))
            throw Error((sheen?'sheen color and roughness':coat?'coat amount and glossiness':'roughness and metalness')+' need matching UVs and tiling, including offsets');
        if(primitives.some(p=>!p.getAttribute('TEXCOORD_'+uv)))throw Error('missing UV set '+uv);
        if(role==='normal'&&primitives.some(p=>!p.getAttribute('NORMAL')))throw Error('missing vertex normals');
        const strength=first.scale??1;
        if(!Number.isFinite(strength)||strength<0||strength>10)throw Error('invalid normal strength');
        const color=['baseColor','emissive','specularColor'].includes(role);
        const [a,b]=await Promise.all(items.map((m,i)=>m?readMap(folder,m,limit,color||(sheen&&i===1)):null));
        const {data,info}=sheen?await pack(a,b,!!slots.sheenGlossiness,'rgb'):
            isMR||coat?await pack(a,b,coat||!!slots.glossiness,coat?0:2):
            role==='normal'?normalMap(a,!!slots.height,first.flipY===true):a;
        const key=createHash('sha256').update(info.width+'x'+info.height+':').update(data).digest('hex');
        if(!shared.has(key)){
            const png=await sharp(data,{raw:info}).png().toBuffer();
            shared.set(key,doc.createTexture().setMimeType('image/png').setImage(png));
        }
        return {texture:shared.get(key),strength,bind(info){
            info.setTexCoord(uv);
            if(tile.some(n=>n!==1)||offset.some(n=>n!==0))info.setExtension('KHR_texture_transform',
                doc.createExtension(KHRTextureTransform).createTransform().setScale(tile).setOffset(offset));
        }};
    };
}
