"use strict";
// Small deterministic, tileable base-colour maps. Generate only on first use.
const textures=(()=>{
    const cache=new Map();
    // Append only. Numeric finish IDs are already stored in tour settings and links.
    // Label, family, base map, sRGB tint, roughness, search terms.
    const catalog=[
        ["Pale ash","Paint",null,"#d4bc96"],["Walnut","Paint",null,"#704634"],
        ["Sage","Paint",null,"#718578"],["Charcoal","Paint",null,"#303938"],["Chalk","Paint",null,"#eeeae1"],
        ["White oak","Wood",null,"#caa97c",.55],["Cast concrete","Stone",null,"#a29e95",.89],
        ["Terrazzo","Stone",null,"#ded9c9",.38],
        ["Natural oak","Wood","oak","#ffffff",.48,"veneer timber"],
        ["Smoked oak","Wood","oak","#866451",.54,"dark walnut veneer"],
        ["Honey oak","Wood","oak","#ffc883",.4,"gold veneer"],
        ["Oak boards","Wood","planks","#ffffff",.58,"floor planks parquet"],
        ["Dark boards","Wood","planks","#806455",.46,"floor planks walnut"],
        ["Sky linen","Fabric","linen","#ffffff",.92,"textile upholstery light blue"],
        ["Teal linen","Fabric","linen","#9db9a0",.88,"textile green upholstery"],
        ["Indigo linen","Fabric","linen","#506792",.9,"textile blue upholstery"],
        ["Cocoa linen","Fabric","linen","#db8b68",.9,"textile brown upholstery"],
        ["White marble","Stone","marble","#ffffff",.2,"polished countertop"],
        ["Grey marble","Stone","marble","#898f92",.53,"honed gray countertop"],
        ["Rose marble","Stone","marble","#f7c3b1",.32,"pink countertop"],
        ["Red brick","Masonry","brick","#ffffff",.86,"clay wall"],
        ["Umber brick","Masonry","brick","#ab8977",.89,"brown wall"],
        ["Meadow","Landscape","turf","#ffffff",.97,"green grass ground lawn"],
        ["Dry grass","Landscape","turf","#ffcb8a",.98,"ground lawn meadow"]
    ];
    function map(name,normal){
        const path="vendor/"+name+(normal?"-n":"")+".jpg";
        if(!cache.has(path)){
            const t=new B.Texture(path,scene,false,false);
            t.gammaSpace=!normal;
            if(normal)t.level=.65;
            cache.set(path,t);
        }
        return cache.get(path);
    }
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
    const fields=["albedoTexture","metallicTexture","bumpTexture","roughness","metallic","invertNormalMapX","invertNormalMapY"];
    function capture(ref,uv){
        return {ref,uv,original:ref.albedoColor.clone(),saved:Object.fromEntries(fields.map(k=>[k,ref[k]]))};
    }
    function restore(mat){
        mat.ref.albedoColor.copyFrom(mat.original);
        Object.assign(mat.ref,mat.saved);
    }
    function apply(mat,id){
        const [,,name,tint,roughness]=catalog[id];
        mat.ref.albedoColor.copyFrom(name?B.Color3.FromHexString(tint).toLinearSpace():B.Color3.White());
        Object.assign(mat.ref,{albedoTexture:name?map(name,false):make(id),roughness,
            metallic:0,metallicTexture:null,bumpTexture:name?map(name,true):null,
            invertNormalMapX:!scene.useRightHandedSystem,invertNormalMapY:scene.useRightHandedSystem});
    }
    function swatch(id){
        const [,,name,tint]=catalog[id],chip=document.createElement("div");
        chip.className="sample";
        chip.style.backgroundColor=tint;
        if(name)chip.style.backgroundImage="url(vendor/"+name+".webp)";
        else if(id>=5){
            const canvas=document.createElement("canvas");
            canvas.width=224;canvas.height=128;
            canvas.getContext("2d").drawImage(make(id).getContext().canvas,0,0,224,128);
            chip.append(canvas);
        }
        return chip;
    }
    return {capture,restore,apply,catalog,swatch};
})();
