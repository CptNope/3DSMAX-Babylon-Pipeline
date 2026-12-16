/** Offline GPU estimates. Counts one RGBA8 allocation and its mip chain per image. */
import sharp from 'sharp';
import {getTextureColorSpace,listTextureSlots} from '@gltf-transform/functions';

const MiB=1048576;
export function mipBytes(w,h){
    let total=0;
    while(true){
        total+=4*w*h;
        if(w===1&&h===1)return total;
        w=Math.max(1,Math.floor(w/2));h=Math.max(1,Math.floor(h/2));
    }
}
function geometryBytes(root){
    const attrs=new Set();
    for(const m of root.listMeshes())for(const p of m.listPrimitives()){
        for(const a of p.listAttributes())attrs.add(a);
        if(p.getIndices())attrs.add(p.getIndices());
    }
    let total=0;
    for(const a of attrs)total+=a.getArray().byteLength;
    return total;
}
function fit(entry,edge){
    const scale=Math.min(1,edge/Math.max(entry.width,entry.height));
    entry.w=Math.max(1,Math.round(entry.width*scale));
    entry.h=Math.max(1,Math.round(entry.height*scale));
    entry.cost=mipBytes(entry.w,entry.h);
}
async function resize({texture,w,h}){
    const normal=listTextureSlots(texture).some(slot=>/normalTexture/i.test(slot));
    const image=sharp(texture.getImage(),{limitInputPixels:8192**2,
        ignoreIcc:!getTextureColorSpace(texture)}).resize(w,h,{fit:'fill'});
    if(normal){
        const {data,info}=await image.toColourspace('srgb').raw().toBuffer({resolveWithObject:true});
        for(let i=0;i<data.length;i+=info.channels){
            const x=data[i]-127.5,y=data[i+1]-127.5,z=data[i+2]-127.5;
            const k=127.5/Math.hypot(x,y,z);
            data[i]=Math.round(127.5+x*k);
            data[i+1]=Math.round(127.5+y*k);
            data[i+2]=Math.round(127.5+z*k);
        }
        texture.setImage(await sharp(data,{raw:info}).png().toBuffer()).setMimeType('image/png');
    }else{
        const jpeg=texture.getMimeType()==='image/jpeg';
        const bytes=await (jpeg?image.jpeg({quality:91,chromaSubsampling:'4:4:4'}):image.png()).toBuffer();
        texture.setImage(bytes).setMimeType(jpeg?'image/jpeg':'image/png');
    }
}
export async function textureBudget(root,options,report){
    const quest=!!options.quest,mb=options.textureBudget??96;
    if(options.textureBudget!==undefined&&!quest)throw Error('Use --quest with --texture-budget.');
    if(!Number.isInteger(mb)||mb<1||mb>2048)throw Error('Texture budget must be 1–2048 MiB.');
    const limit=quest?mb*MiB:null,edge=quest?Math.min(1024,options.textureSize??1024):null;
    if(quest&&![512,1024].includes(edge))throw Error('Invalid Quest texture size.');
    const rows=[];
    let unknown=0,original=0,after=0;
    for(const texture of root.listTextures()){
        const size=texture.getSize();
        if(!size||!size.every(n=>Number.isSafeInteger(n)&&n>0)){
            if(quest)throw Error('Cannot read a texture size for Quest. Check the embedded images.');
            unknown++;continue;
        }
        const [width,height]=size,entry={texture,width,height};
        original+=mipBytes(width,height);
        fit(entry,edge??Math.max(width,height));
        after+=entry.cost;
        rows.push(entry);
    }
    // Keep large surfaces as sharp as possible by reducing the largest allocation first.
    while(quest&&after>limit){
        let best=null;
        for(const entry of rows){
            if(Math.max(entry.w,entry.h)>128&&(!best||entry.cost>best.cost))best=entry;
        }
        if(!best)break;
        after-=best.cost;
        fit(best,Math.max(128,Math.floor(Math.max(best.w,best.h)/2)));
        after+=best.cost;
    }
    let resized=0,largest=0;
    for(const entry of rows){
        largest=Math.max(largest,entry.w,entry.h);
        if(entry.width!==entry.w||entry.height!==entry.h){
            await resize(entry);
            resized++;
        }
    }
    if(quest&&after>limit)report.warnings.push('Texture target exceeded at the 128 px floor. Reduce the number of finishes.');
    if(unknown)report.warnings.push('Some images have unknown dimensions. Texture estimate is incomplete.');
    const geometry=geometryBytes(root);
    report.gpu={quest,limit,edge,original,textures:after,geometry,total:after+geometry,
                resized,largest,images:rows.length,unknown,overBudget:quest&&after>limit};
}
