"use strict";
// Small deterministic, tileable base-colour maps. Generate only on first use.
const textures=(()=>{
    const cache=new Map();
    function make(id){
        if(cache.has(id))return cache.get(id);
        const size=512,texture=new B.DynamicTexture("Study "+id,size,scene,true);
        const ctx=texture.getContext(),image=ctx.createImageData(size,size);
        let seed=1359;
        const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
        const wave=n=>Math.sin(n*Math.PI*2);
        const base=id===5?[202,169,124]:id===6?[162,158,149]:[222,217,201];
        for(let j=0;j<size;j++)for(let i=0;i<size;i++){
            const x=i/size,y=j/size,offset=(j*size+i)*4;
            let noise=(random()-.5)*(id===5?16:24);
            if(id===5){
                const u=x+.004*wave(2*y+wave(x))+.009*wave(y+3*x);
                noise+=11*wave(15*u)+7*wave(68*u)+6*wave(97*u+wave(y))+4*wave(5*x);
            }else if(id===6){
                noise+=4*wave(x*2+wave(y))+3*wave(y*5+wave(x*3))+2*wave(29*x+wave(y*22));
                if(random()<.013)noise-=random()*62;
            }
            for(let c=0;c<3;c++)image.data[offset+c]=base[c]+noise;
            image.data[offset+3]=255;
        }
        ctx.putImageData(image,0,0);
        if(id===7)for(let i=0;i<2100;i++){
            const x=random()*size,y=random()*size,r=1+random()**3*9,rotation=random()*6.28;
            ctx.fillStyle=["#9f8472","#6c7876","#f9f2e6","#bcb29f","#c58a6c","#4c5551"][i%6];
            for(const dx of [-size,0,size])for(const dy of [-size,0,size]){
                ctx.beginPath();ctx.ellipse(x+dx,y+dy,r,r*.52,rotation,0,Math.PI*2);ctx.fill();
            }
        }
        texture.update(false);cache.set(id,texture);
        return texture;
    }
    const fields=["albedoTexture","metallicTexture","bumpTexture","roughness","metallic"];
    function capture(ref,uv){
        return {ref,uv,original:ref.albedoColor.clone(),saved:Object.fromEntries(fields.map(k=>[k,ref[k]]))};
    }
    function restore(mat){
        mat.ref.albedoColor.copyFrom(mat.original);
        Object.assign(mat.ref,mat.saved);
    }
    function apply(mat,id){
        mat.ref.albedoColor.set(1,1,1);
        Object.assign(mat.ref,{albedoTexture:make(id),roughness:[.55,.89,.38][id-5],
            metallic:0,metallicTexture:null,bumpTexture:null});
    }
    return {capture,restore,apply};
})();
