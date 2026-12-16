"use strict";
// All overrides belong to the viewer. Keep the loader's original material references.
const visual=(()=>{
    const overrides=new Map(),outlines=new Set(),swatches=new Map();
    let environment=null,local=null,request=0,background=null;
    const style=()=>$("look").value;
    const report=text=>$("lookStatus").textContent=text;
    function solid(id){
        if(swatches.has(id))return swatches.get(id);
        if(id==="glass"){
            const glass=new B.PBRMaterial("Review glass",scene);
            glass.roughness=.065;glass.metallic=0;glass.alpha=.26;
            glass.backFaceCulling=false;glass.albedoColor.set(.55,.74,.78);
            swatches.set(id,glass);
            return glass;
        }
        const m=new B.PBRMaterial("Review "+id,scene);
        const colors={white:[.70,.71,.71],clay:[.64,.32,.20],ink:[.74,.75,.73],window:[.62,.75,.78]};
        m.albedoColor=B.Color3.FromArray(colors[id]);
        m.roughness=1;m.metallic=0;
        // RGBA sky-bake vertices alone must never send walls to the blended pass.
        m.transparencyMode=id==="window"?2:0;
        if(id==="window")m.alpha=.23;
        if(id==="ink")m.emissiveColor.set(.39,.4,.39);
        swatches.set(id,m);
        return m;
    }
    // Linear radiance panorama with broad overhead fill, softboxes and a dark floor.
    // Encoded in RGBE so the built-in studio uses the same path as a local .hdr.
    function studio(){
        const w=256,h=128,pixels=new Uint8Array(w*h*4);
        for(let y=0;y<h;y++)for(let x=0;x<w;x++){
            const u=x/w,v=y/h;
            const panel=(a,b,s,t)=>Math.exp(-(((u-a)/s)**8+((v-b)/t)**8));
            const fill=.08+.34*Math.max(0,1-2*v);
            const warm=panel(.18,.36,.08,.11)*4.8+panel(.78,.41,.045,.15)*2.6;
            const cold=panel(.48,.21,.16,.065)*3.5+panel(.92,.25,.03,.1)*4;
            const rgb=[fill+warm+cold*.81,fill+warm*.93+cold*.93,fill*1.2+warm*.81+cold];
            const exponent=Math.floor(Math.log2(Math.max(...rgb)))+1;
            const i=4*(y*w+x);
            rgb.forEach((n,j)=>pixels[i+j]=Math.floor(n*2**(8-exponent)));
            pixels[i+3]=128+exponent;
        }
        return new Blob(["#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y "+h+" +X "+w+"\n",pixels]);
    }
    function tune(){
        if(!environment||style()!=="hdr")return;
        environment.rotationY=Number($("envAngle").value)*Math.PI/180;
        scene.environmentIntensity=Number($("envLevel").value);
    }
    function light(){
        if(environment){
            scene.environmentTexture=environment;tune();
            report(local?"Local HDR active. Links use the studio.":"");return;
        }
        const id=++request,url=URL.createObjectURL(local||studio());
        report("Preparing reflections…");
        let cube;
        function done(error){
            URL.revokeObjectURL(url);
            if(id!==request||error){
                cube?.dispose();
                if(id===request){set("original");report("HDR unavailable. Try a smaller RGBE panorama.");}
                return;
            }
            environment=cube;light();
        }
        try{
            cube=new B.HDRCubeTexture(url,scene,128,false,true,false,true,
                ()=>done(false),()=>done(true),false,false,false,32);
        }catch{done(true);}
    }
    function edges(){
        const show=!scene.clipPlane&&!navigating&&!audit.running();
        for(const m of outlines)if(m.edgesRenderer)m.edgesRenderer.isEnabled=show;
    }
    function restore(){
        request++;
        scene.environmentTexture=null;scene.environmentIntensity=1;
        for(const m of outlines)m.disableEdgesRendering();
        outlines.clear();
        for(const [m,old] of overrides){
            m.material=old.material;m.useVertexColors=old.vertex;
            m.edgesWidth=old.width;m.edgesColor=old.color;
        }
        overrides.clear();
        if(background){scene.clearColor.copyFrom(background);background=null;}
        report("");
    }
    function set(id){
        if(!active||![...$("look").options].some(o=>o.value===id))return;
        study.close();restore();
        $("look").value=id;
        const concept=["white","clay","ink"].includes(id);
        document.body.classList.toggle("concept",concept);
        $("lightSettings").open=id==="hdr";
        if(id==="original"){lighting();return;}
        let budget=150000,limited=false;
        background=scene.clearColor.clone();
        if(concept)scene.clearColor.set(...(id==="clay"?[.925,.902,.876,1]:id==="white"?[.82,.85,.86,1]:[.985,.982,.966,1]));
        for(const m of active.meshes){
            if(!m.getTotalVertices()||m.sourceMesh)continue;
            const mat=m.material;
            const transparent=mat?.alpha<1||mat?.subSurface?.isRefractionEnabled;
            const glazing=transparent&&!mat?.subSurface?.isRefractionEnabled&&!mat?.metadata?.gltf?.extras?.maxLinkGlass&&mat?.albedoColor&&/glass|glaz|window|vitre/i.test(mat.name+" "+m.name);
            // An emitting glass shade needs its authored material in the HDR view.
            if(!concept&&(!glazing||!$("glass").checked||current?.bakedLight?.emitters?.some(e=>e.name===mat?.name)))continue;
            overrides.set(m,{material:mat,vertex:m.useVertexColors,width:m.edgesWidth,color:m.edgesColor});
            if(concept){
                if(!current.demo&&!current.processing?.skyVertices)m.useVertexColors=false;
                m.material=solid(transparent?"window":id);
                if(id==="ink"){
                    budget-=Math.max(m.getTotalIndices(),m.getTotalVertices())/3;
                    if(budget>=0&&outlines.size<600){
                        m.edgesWidth=2.2;m.edgesColor=new B.Color4(.07,.12,.13,1);
                        m.enableEdgesRendering(.55,false,{useAlternateEdgeFinder:true});outlines.add(m);
                    }else limited=true;
                }
            }else{
                m.material=solid("glass");
            }
        }
        if(limited)report("Linework limited for this model.");
        if(id==="hdr")light();
        lighting();
    }
    function replace(file){
        restore();environment?.dispose();environment=null;local=file;set("hdr");
    }
    const lightKey=()=>"maxlink:light:1:"+projectKey(current);
    function remember(){
        if(!current||current.static||study.visible()||busy)return;
        const settings={style:style(),intensity:Number($("envLevel").value),
            rotation:Number($("envAngle").value),glass:$("glass").checked,
            sunlight:Number($("sun").value),shadows:$("shade").checked};
        try{localStorage.setItem(lightKey(),JSON.stringify(settings));}
        catch{report("Could not save lighting on this device.");}
    }
    function init(){
        $("look").onchange=e=>set(e.target.value);
        $("envLevel").oninput=$("envAngle").oninput=()=>{if(style()!=="hdr")set("hdr");else tune();};
        $("glass").onchange=()=>set("hdr");
        for(const id of ["look","glass","shade"])$(id).addEventListener("change",remember);
        for(const id of ["envLevel","envAngle","sun"])$(id).addEventListener("input",remember);
        $("openHdr").onclick=()=>$("hdrFile").click();
        $("resetHdr").onclick=()=>replace(null);
        $("hdrFile").onchange=async e=>{
            const file=e.target.files[0];e.target.value="";
            if(!file)return;
            try{
                if(file.size>32*1024*1024)throw Error();
                const header=B.RGBE_ReadHeader(new Uint8Array(await file.slice(0,4096).arrayBuffer()));
                if(header.width!==header.height*2||header.width>4096||header.width<16)throw Error();
                replace(file);
            }catch{report("Choose a 2:1 RGBE .hdr file up to 4096 × 2048 and 32 MB.");}
        };
    }
    function loaded(first){
        $("look").disabled=false;
        if(first){
            if(local){environment?.dispose();environment=null;local=null;}
            let review=current.review||{};
            if(!current.static)try{
                const saved=JSON.parse(localStorage.getItem(lightKey()));
                if(saved&&["original","hdr","white","clay","ink"].includes(saved.style))review=saved;
            }catch{}
            $("sun").value=Number.isFinite(review.sunlight)?review.sunlight:$("sun").defaultValue;
            sun.intensity=Number($("sun").value);
            if(typeof review.shadows==="boolean")$("shade").checked=review.shadows;
            $("envLevel").value=review.intensity??.3;
            $("envAngle").value=review.rotation??0;
            $("glass").checked=review.glass??true;
            const linked=current.static?new URLSearchParams(location.hash.slice(1)).get("style"):null;
            set(linked||review.style||"original");
        }else set(style());
    }
    function write(data){
        data.style=style();
        data.sunlight=Number($("sun").value);
        if(!study.visible())data.shadows=$("shade").checked;
        if(style()==="hdr")Object.assign(data,{intensity:Number($("envLevel").value),
            rotation:Number($("envAngle").value),glass:$("glass").checked});
    }
    return {init,set,loaded,restore,edges,write,studio};
})();
