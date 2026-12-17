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
        ["Dry grass","Landscape","turf","#ffcb8a",.98,"ground lawn meadow"],
        ["Olive linen","Fabric","linen","#b58144",.93,"moss green upholstery"],
        ["Plum linen","Fabric","linen","#b74e6b",.89,"aubergine upholstery"],
        ["Ebonized oak","Wood","oak","#433e40",.38,"black joinery millwork"],
        ["Driftwood boards","Wood","planks","#9cb2c7",.78,"weathered gray flooring"],
        ["Ink marble","Stone","marble","#334254",.27,"dark charcoal polished counter"],
        ["Kiln brick","Masonry","brick","#bf7963",.93,"burnt terracotta hearth"]
    ];
    // Mean sRGB values measured from the six untinted collection JPEGs.
    const means={oak:[161,126,87],planks:[184,136,98],linen:[145,171,205],
        marble:[177,157,122],brick:[100,74,60],turf:[110,96,62]};
    const linear=c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
    const tintRGB=hex=>hex.slice(1).match(/../g).map(pair=>parseInt(pair,16)/255);
    function candidatesRGB(id){
        const [,,base,tint]=catalog[id];
        return tintRGB(tint).map((v,i)=>linear(v)*linear(base?means[base][i]/255:1));
    }
    const samples=catalog.map((_,id)=>candidatesRGB(id));
    // Real-world size of one repeat, in meters. Poly Haven source IDs are
    // listed in collection.txt. Generated swatches have no measured scale.
    const sizes={oak:[1.83,1.83],planks:[1.942,1.942],linen:[.27071,.27130],
        marble:[1.5,1.5],brick:[3,3],turf:[2.51,2.51]};
    const dimensions=id=>sizes[catalog[id]?.[2]];
    const rounded=n=>Number(n.toPrecision(6));
    // Same derivative calculation for Babylon meshes and staged glTF primitives.
    // Ignore translation, retain world scaling and non-orthogonal parent transforms.
    function measure(parts){
        let count=0,area=0,u=0,v=0,u2=0,v2=0,bad=0,skew=0;
        for(const {pos,uv,indices,matrix:m,unsupported} of parts){
            if(unsupported||!pos||!m)return {state:"unsupported"};
            if(!uv)return {state:"missing"};
            const length=indices?.length||pos.length/3;
            if((count+=length/3)>250000||length%3)return {state:"complex"};
            for(let i=0;i<length;i+=3){
                const a=indices?.[i]??i,b=indices?.[i+1]??i+1,c=indices?.[i+2]??i+2;
                const x=pos[3*b]-pos[3*a],y=pos[3*b+1]-pos[3*a+1],z=pos[3*b+2]-pos[3*a+2];
                const X=pos[3*c]-pos[3*a],Y=pos[3*c+1]-pos[3*a+1],Z=pos[3*c+2]-pos[3*a+2];
                const ex=m[0]*x+m[4]*y+m[8]*z,ey=m[1]*x+m[5]*y+m[9]*z,ez=m[2]*x+m[6]*y+m[10]*z;
                const fx=m[0]*X+m[4]*Y+m[8]*Z,fy=m[1]*X+m[5]*Y+m[9]*Z,fz=m[2]*X+m[6]*Y+m[10]*Z;
                const w=Math.hypot(ey*fz-ez*fy,ez*fx-ex*fz,ex*fy-ey*fx);
                if(w<1e-12)continue;
                const du=uv[2*b]-uv[2*a],dv=uv[2*b+1]-uv[2*a+1];
                const su=uv[2*c]-uv[2*a],sv=uv[2*c+1]-uv[2*a+1],det=Math.abs(du*sv-dv*su);
                if(det<1e-12){bad+=w;continue;}
                const U=Math.hypot(ex*sv-fx*dv,ey*sv-fy*dv,ez*sv-fz*dv)/det;
                const V=Math.hypot(fx*du-ex*su,fy*du-ey*su,fz*du-ez*su)/det;
                if(!Number.isFinite(U+V+w)||Math.min(U,V)<=0)return {state:"invalid"};
                if(w/(det*U*V)<.95)skew+=w;
                area+=w;u+=w*U;v+=w*V;u2+=w*U*U;v2+=w*V*V;
            }
        }
        if(!area||bad>.01*area)return {state:"collapsed"};
        if(skew>.05*area)return {state:"skew"};
        // A single UV transform cannot reconcile different densities on shared meshes.
        if(Math.max(area*u2/(u*u),area*v2/(v*v))>1.0225)return {state:"mixed"};
        return {state:"ready",meters:[rounded(u/area),rounded(v/area)]};
    }
    function fit(density,id){
        const size=dimensions(id);
        if(!size||density.state!=="ready")return density;
        const scale=density.meters.map((n,i)=>rounded(n/size[i]));
        if(!scale.every(n=>n>=.001&&n<=1024))return {state:"range"};
        return {...density,scale};
    }
    function inspect(mat,id){
        if(!dimensions(id))return null;
        if(!mat.uv)return {state:"missing"};
        if(!mat.density&&mat.meshes.reduce((n,m)=>n+(m.getTotalIndices()||m.getTotalVertices()),0)>750000)
            mat.density={state:"complex"};
        if(!mat.density)mat.density=measure(mat.meshes.map(m=>({
            pos:m.getVerticesData("position"),uv:m.getVerticesData("uv"),indices:m.getIndices(),
            matrix:m.computeWorldMatrix(true).m,unsupported:m.skeleton||m.morphTargetManager||m.hasThinInstances
        })));
        return fit(mat.density,id);
    }
    // A family must come from the name or an approved diffuse-map hint. Color
    // alone would turn similarly colored walls, timber and upholstery into one finish.
    function match({name,hint="",rgb,roughness,metallic,uv,textured=false,mapRGB}){
        const words=(name+" "+hint).replace(/([a-z])([A-Z])/g,"$1 $2").toLowerCase()
            .replace(/[^a-z]+/g," ").trim();
        const has=pattern=>pattern.test(words);
        if(!words||metallic>.05||has(/\b(glass|glazing|mirror|water|pool|metal|metallic|aluminium|aluminum|chrome|steel|brass|copper|bronze|gold|emissive|emission|led|light|leather|plastic|tiles?|ceramic|lacquer|resin|vinyl|laminate)\b/))return null;
        const families=[];
        if(has(/\b(oak|wood|wooden|timber|veneer|driftwood|cedar|teak|walnut|pine|ash|hardwood|parquet|planks?|floorboards?)\b/))families.push("Wood");
        if(has(/\b(linen|fabric|textile|upholstery|upholstered|cotton|canvas|cloth)\b/))families.push("Fabric");
        if(has(/\b(marble|carrara|calacatta|limestone|travertine|stone|granite)\b/))families.push("Marble");
        if(has(/\b(concrete|cement)\b/))families.push("Concrete");
        if(has(/\bterrazzo\b/))families.push("Terrazzo");
        if(has(/\b(bricks?|brickwork|masonry)\b/))families.push("Brick");
        if(has(/\b(grass|lawn|turf|meadow)\b/))families.push("Grass");
        if(has(/\b(paint|painted|emulsion)\b/))families.push("Paint");
        if(families.length!==1)return null;
        const family=families[0];
        if(!uv&&family!=="Paint")return null;
        const dark=has(/\b(dark|smoked|black|ebony|espresso|walnut|charred)\b/);
        let ids,direct=true;
        switch(family){
        case "Wood":
            direct=has(/\boak\b/)&&!has(/\b(walnut|cedar|teak|pine|ash)\b/);
            if(has(/\b(ebonized|ebonised)\b/))ids=[26];
            else if(has(/\bdriftwood\b/))ids=[27];
            else if(has(/\b(floor|flooring|boards?|floorboards?|planks?|parquet)\b/))ids=dark?[12]:[11,12];
            else if(dark)ids=[9];
            else if(has(/\bwhite oak\b/))ids=[5];
            else if(has(/\b(honey|golden)\b/))ids=[10];
            else if(has(/\bnatural\b/))ids=[8];
            else ids=[8,9,10];
            break;
        case "Fabric":
            direct=has(/\blinen\b/);
            ids=has(/\b(olive|moss)\b/)?[24]:has(/\b(plum|aubergine)\b/)?[25]:
                has(/\b(indigo|navy|midnight)\b/)?[15]:has(/\b(teal|green|sage)\b/)?[14]:
                has(/\b(brown|cocoa|rust)\b/)?[16]:has(/\bsky\b/)?[13]:[13,14,15,16];
            break;
        case "Marble":
            direct=has(/\bmarble\b/);
            ids=has(/\b(ink|charcoal|black)\b/)?[28]:has(/\b(pink|rose)\b/)?[19]:has(/\b(gr[ae]y|honed)\b/)?[18]:
                has(/\b(white|polished|carrara|calacatta)\b/)?[17]:[17,18,19];
            break;
        case "Concrete":ids=[6];break;
        case "Terrazzo":ids=[7];break;
        case "Brick":
            direct=has(/\b(bricks?|brickwork)\b/);
            ids=has(/\b(kiln|burnt|terracotta)\b/)?[29]:has(/\b(umber|brown|dark)\b/)?[21]:has(/\bred\b/)?[20]:[20,21];break;
        case "Grass":ids=has(/\b(dry|straw|autumn)\b/)?[23]:[22,23];break;
        case "Paint":
            ids=has(/\b(chalk|white)\b/)?[4]:has(/\bcharcoal\b/)?[3]:has(/\bsage\b/)?[2]:[0,1,2,3,4];break;
        }
        const source=mapRGB??(!textured?rgb:null);
        const useColor=source?.length===3&&source.every(Number.isFinite);
        // A bitmap's base factor is a multiplier, not its measured color.
        const rank=id=>{
            const color=useColor?samples[id].reduce((n,v,i)=>n+(Math.sqrt(v)-Math.sqrt(Math.max(0,source[i])))**2,0):0;
            const gloss=(useColor||family==="Marble")&&Number.isFinite(roughness)&&catalog[id][4]!=null?(roughness-catalog[id][4])**2:0;
            return color+.25*gloss;
        };
        const id=ids.sort((a,b)=>rank(a)-rank(b))[0];
        const reason=ids.length===1?(hint?"Bitmap name":"Material name"):mapRGB?"Map color":
            useColor?"Name and color":family==="Marble"?"Roughness":"Material type";
        // Distant colors and approximate families remain available to review manually.
        const close=direct&&(!useColor||rank(id)<.24);
        const confidence=!close?"Similar":ids.length===1||useColor&&rank(id)<.075?"High":"Medium";
        return {id,label:catalog[id][0],reason,direct:close,confidence};
    }
    const bindings=new WeakMap();
    function map(ref,name,normal,scale){
        const path="vendor/"+name+(normal?"-n":"")+".jpg";
        // Each target owns its transform. Babylon shares the image by URL.
        if(!bindings.has(ref)){
            const maps=new Map();
            bindings.set(ref,maps);
            ref.onDisposeObservable.addOnce(()=>{for(const t of maps.values())t.dispose();maps.clear();});
        }
        const maps=bindings.get(ref);
        if(!maps.has(path)){
            const t=new B.Texture(path,scene,false,false);
            t.gammaSpace=!normal;
            if(normal)t.level=.65;
            maps.set(path,t);
        }
        const texture=maps.get(path);
        [texture.uScale,texture.vScale]=scale??[1,1];
        return texture;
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
    function capture(ref,uv,meshes=[]){
        return {ref,uv,meshes,original:ref.albedoColor.clone(),saved:Object.fromEntries(fields.map(k=>[k,ref[k]]))};
    }
    function restore(mat){
        mat.ref.albedoColor.copyFrom(mat.original);
        Object.assign(mat.ref,mat.saved);
    }
    function apply(mat,id){
        const [,,name,tint,roughness]=catalog[id];
        const scale=inspect(mat,id)?.scale;
        mat.ref.albedoColor.copyFrom(name?B.Color3.FromHexString(tint).toLinearSpace():B.Color3.White());
        Object.assign(mat.ref,{albedoTexture:name?map(mat.ref,name,false,scale):make(id),roughness,
            metallic:0,metallicTexture:null,bumpTexture:name?map(mat.ref,name,true,scale):null,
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
    return {capture,restore,apply,catalog,swatch,match,tintRGB,linear,measure,fit,dimensions,inspect};
})();
if(typeof module!=="undefined")module.exports=textures;
