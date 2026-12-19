"use strict";
// All overrides belong to the viewer. Keep the loader's original material references.
const visual=(()=>{
    const overrides=new Map(),outlines=new Set(),swatches=new Map();
    let environment=null,local=null,request=0,background=null;
    const style=()=>$("look").value;
    const report=text=>$("lookStatus").textContent=text;
    // Capture the host project's own daylight settings, including custom tours.
    let daylight;
    const presets=["day","golden","cloud","evening"];
    const preset=()=>["hdr","original"].includes(style())&&!study.visible()?$("lightPreset").value:"day";
    function illuminate(id=preset()){
        const warm=id==="golden",cloud=id==="cloud",evening=id==="evening";
        sun.direction.copyFrom(daylight.direction);
        if(warm)sun.direction.set(.91,-.32,-.56);
        if(evening)sun.direction.set(-.64,-.51,.82);
        sun.position=center.subtract(sun.direction.scale(Math.max(1,extent.length())));
        sun.diffuse.copyFrom(daylight.sun);
        sun.specular.copyFrom(daylight.specular);
        sky.diffuse.copyFrom(daylight.sky);
        sky.groundColor.copyFrom(daylight.ground);
        sky.intensity=daylight.fill;
        scene.clearColor.copyFrom(daylight.background);
        if(warm){
            sun.diffuse.set(1,.59,.30);sun.specular.set(1,.72,.5);
            sky.diffuse.set(.78,.82,1);sky.groundColor.set(.63,.41,.29);
            sky.intensity*=.84;
            scene.clearColor.set(.99,.78,.60,1);
        }else if(evening){
            sun.diffuse.set(.46,.59,1);sun.specular.set(.48,.63,1);
            sky.diffuse.set(.62,.70,.93);sky.groundColor.set(.53,.38,.30);
            sky.intensity*=.56;
            scene.clearColor.set(.18,.24,.38,1);
        }else if(cloud){
            sun.diffuse.set(.88,.94,1);sky.diffuse.set(.92,.965,1);
            sky.groundColor.set(.54,.54,.52);sky.intensity*=1.6;
            scene.clearColor.set(.81,.86,.88,1);
        }
        sun.intensity=Number($("sun").value)*(evening ? .09 : warm ? 1.17 : cloud ? .18 : 1);
        renderTools.applySun(id);
        tune(id);
        shadows?.getShadowMap().resetRefreshCounter();
        invalidate();
    }
    function chooseLight(value){
        $("lightPreset").value=presets.includes(value)?value:"day";
        if(!study.visible()&&["hdr","original"].includes(style()))illuminate();
    }
    // Desktop HDR enhancements. Never attach screen-space passes to XR eyes,
    // plan views, section cuts or the quantitative daylight comparison.
    let contact=null,aa=[],probe=null,anchor=null,stableAt=0,failed=false;
    const receivers=new Map();
    const touch=matchMedia("(pointer: coarse)");
    const desktop=()=>engine.webGLVersion>=2&&!touch.matches&&current?.device!=="Quest";
    let contactCamera=null,fullContact=false,filtered=false;
    // Babylon's stock SSAO2 reconstructs a symmetric frustum from the FOV.
    // Architectural vertical correction shears clip W by view Y. Invert that
    // projection at the signed view-space depth stored by the geometry pass.
    // Include subpixel shifts from Cinematic accumulation in both axes.
    const contactName="MaxLink contact";
    function contactShader(name,type,source){
        if(type!=="fragment")return source;
        return source.replace("vec3 origin=vViewRay*vDepthFactor;",`
            vec3 origin=vViewRay*vDepthFactor;
            #ifndef ORTHOGRAPHIC_CAMERA
                vec2 screen=2.0*vUV-1.0;
                float viewZ=origin.z;
                float viewY=viewZ*(screen.y*projection[2].w-projection[2].y)
                    /(projection[1].y-screen.y*projection[1].w);
                float clipW=projection[1].w*viewY+projection[2].w*viewZ;
                origin.xy=vec2((screen.x*clipW-projection[2].x*viewZ)/projection[0].x,viewY);
            #endif
        `).replace("sampleSphere[(i+int(random.y*16.0)) % 16]",
                    "sampleSphere[(i+int(random.y*float(SAMPLES))) % SAMPLES]");
    }
    function contacts(on,smooth=false){
        const camera=on||smooth?scene.activeCamera:null,full=on&&renderTools.cinematic();
        if(contactCamera===camera&&fullContact===full&&filtered===smooth&&!!contact===on)return;
        for(const pass of aa)pass.dispose();
        aa=[];contact?.dispose(true);contact=null;
        contactCamera=camera;fullContact=full;filtered=smooth;
        if(!on){
            // Studio orbit and contact-off walkthroughs used to lose edge
            // filtering. Keep multisampling on the first color pass too.
            if(smooth){
                const pass=new B.FxaaPostProcess("Walkthrough antialias",1,camera);
                pass.samples=Math.min(4,engine.getCaps().maxMSAASamples||1);
                aa.push(pass);
            }
            return;
        }
        const cameras=[camera];
        // The pipeline renames its effect wrapper to "ssao" on attachment.
        // Register before construction for both the initial and resized pass.
        for(const id of [contactName,"ssao"])
            B.FxaaPostProcess.RegisterShaderCodeProcessing(id,{processCodeAfterIncludes:contactShader});
        contact=new B.SSAO2RenderingPipeline(contactName,scene,{ssaoRatio:full?1:.75,blurRatio:1},cameras,true);
        contact.radius=.25;contact.totalStrength=1.05;contact.base=.015;
        if(full){
            contact.radius=.18;contact.totalStrength=.58;contact.base=.012;
        }
        if(smooth)contact.textureSamples=Math.min(2,engine.getCaps().maxMSAASamples||1);
        contact.samples=full?24:16;contact.bilateralSamples=full?12:8;contact.maxZ=full?28:11;
        aa=cameras.map(c=>new B.FxaaPostProcess("Contact antialias",1,c));
    }
    function releaseProbe(){
        if(!probe){receivers.clear();return;}
        for(const [mat,original] of receivers)if(mat.reflectionTexture===probe.cubeTexture)mat.reflectionTexture=original;
        receivers.clear();
        const index=scene.customRenderTargets.indexOf(probe.cubeTexture);
        if(index>=0)scene.customRenderTargets.splice(index,1);
        probe.dispose();probe=null;
    }
    function captureRoom(eye){
        // Only opaque non-receivers go into the six faces. A reflective object
        // must never sample the target currently being written.
        const list=[];
        for(const m of scene.meshes){
            const mat=m.material;
            if(!mat||!m.isVisible||!m.isEnabled()||!m.getTotalVertices())continue;
            // Lightweight V-Ray panes keep their own tint, IOR and opacity.
            // Never replace authored reflection maps or transmission materials.
            const glass=mat===swatches.get("glass")||
                (renderTools.studio()&&mat.metadata?.gltf?.extras?.maxLinkGlass==="light"&&
                 mat.alpha<1&&!mat.subSurface?.isRefractionEnabled);
            if(!glass&&(mat.alpha<1||mat.subSurface?.isRefractionEnabled))continue;
            if(!mat.reflectionTexture&&(glass||(mat.metallic>=.3&&mat.roughness<=.48&&!mat.metallicTexture))){
                receivers.set(mat,mat.reflectionTexture);
            }else list.push(m);
        }
        if(!receivers.size||!list.length){receivers.clear();return false;}
        const room=probe=new B.ReflectionProbe("MaxLink room",renderTools.studio()?512:256,scene,true,false,false);
        room.position.copyFrom(eye);room.refreshRate=0;room.renderList=list;
        const cube=room.cubeTexture;
        cube.level=preset()==="evening"?1.25:.78;
        cube.onAfterUnbindObservable.addOnce(()=>{
            if(probe!==room)return;
            for(const [mat] of receivers)mat.reflectionTexture=cube;
        });
        scene.customRenderTargets.push(cube);
        return true;
    }
    function invalidate(){
        releaseProbe();anchor=null;stableAt=0;failed=false;
    }
    // A few centimetres through a thin window can change the room even
    // when the usual probe travel threshold has not been reached.
    function crossedSurface(from,to){
        const delta=to.subtract(from),distance=delta.length();
        if(distance<.01)return false;
        return !!scene.pickWithRay(new B.Ray(from,delta.normalize(),distance),m=>
            m.isEnabled()&&m.isVisible&&m.checkCollisions&&
            (m.material?.alpha===1||m.material?.metadata?.gltf?.extras?.maxLinkGlass==="light"||
             m.material===swatches.get("glass")),true)?.hit;
    }
    function enhance(){
        const can=desktop(),moving=navigating||study.visible()||audit.running()||!$("toolOptions").hidden;
        const on=can&&!moving&&!scene.forceWireframe&&style()==="hdr"&&!!environment&&!!active&&!busy&&
            !scene.clipPlane&&(scene.activeCamera===walk||scene.activeCamera===orbit);
        const inside=on&&scene.activeCamera===walk;
        const live=on&&renderTools.cinematic()&&typeof optics!=="undefined";
        const wants=inside&&$("room").checked&&!live;
        let status="";
        try{
            contacts(on&&(inside||renderTools.cinematic())&&$("contact").checked,on&&renderTools.studio()&&current.showcase==="blueprint");
            if(!wants){
                if(probe||anchor)invalidate();
                if(!can)status="Desktop effects paused on this device.";
                else if(live&&$("room").checked)status=optics.roomStatus();
                else if(on&&!inside&&$("room").checked)status="Use Walk for room reflections.";
            }else{
                const eye=walk.position,now=performance.now();
                if(probe&&V.DistanceSquared(probe.position,eye)>12.25)invalidate();
                if(!anchor||V.DistanceSquared(anchor,eye)>(renderTools.studio()?.0025:.04)){
                    anchor=eye.clone();stableAt=now;failed=false;
                }
                if(!failed&&now-stableAt>450&&!film.running()&&!presentation.running()&&scene.isReady()){
                    // Check once per pause, even for a short turn through a
                    // doorway. A wall between the eyes invalidates the cube.
                    stableAt=Infinity;
                    if(probe&&renderTools.studio()&&crossedSurface(probe.position,eye))releaseProbe();
                    if(!probe)failed=!captureRoom(eye);
                }
                status=probe?"Room captured. Move 3.5 m to update.":failed?"No eligible reflective surfaces.":"Pause walking to capture this room.";
            }
        }catch(e){
            console.warn("Desktop lighting unavailable",e);
            $("room").checked=$("contact").checked=false;
            invalidate();contacts(false);status="Using studio lighting.";
        }
        if($("roomStatus").textContent!==status)$("roomStatus").textContent=status;
    }
    function solid(id){
        if(swatches.has(id))return swatches.get(id);
        if(id==="glass"){
            const glass=new B.PBRMaterial("Review glass",scene);
            glass.roughness=.038;glass.metallic=0;glass.alpha=.11;
            glass.metallicF0Factor=1.35;
            glass.indexOfRefraction=1.52;glass.useRadianceOverAlpha=true;glass.useSpecularOverAlpha=true;
            glass.backFaceCulling=false;glass.albedoColor.set(.62,.76,.79);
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
    function tune(id=preset()){
        $("envLevelValue").textContent=Number($("envLevel").value).toFixed(2);
        $("envAngleValue").textContent=$("envAngle").value+"°";
        if(!environment||style()!=="hdr")return;
        environment.rotationY=Number($("envAngle").value)*Math.PI/180;
        scene.environmentIntensity=Number($("envLevel").value)*(id==="evening" ? .5 : 1);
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
        invalidate();contacts(false);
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
        $("lightPreset").disabled=concept;
        illuminate();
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
            light:$("lightPreset").value,
            contact:$("contact").checked,room:$("room").checked,
            rotation:Number($("envAngle").value),glass:$("glass").checked,
            sunlight:Number($("sun").value),shadows:$("shade").checked};
        try{localStorage.setItem(lightKey(),JSON.stringify(settings));}
        catch{report("Could not save lighting on this device.");}
    }
    function init(){
        daylight={direction:sun.direction.clone(),sun:sun.diffuse.clone(),specular:sun.specular.clone(),
            sky:sky.diffuse.clone(),ground:sky.groundColor.clone(),fill:sky.intensity,background:scene.clearColor.clone()};
        $("lightPreset").onchange=()=>{chooseLight($("lightPreset").value);remember();};
        scene.onBeforeRenderObservable.add(enhance);
        $("room").onchange=$("contact").onchange=()=>{invalidate();if(style()!=="hdr")set("hdr");};
        touch.addEventListener("change",()=>{$("contact").disabled=$("room").disabled=!desktop();});
        document.addEventListener("click",e=>{if(e.target.id==="bakedLight")invalidate();});
        $("sun").addEventListener("change",invalidate);
        $("envLevel").addEventListener("change",invalidate);
        $("envAngle").addEventListener("change",invalidate);
        $("look").onchange=e=>set(e.target.value);
        $("envLevel").oninput=$("envAngle").oninput=()=>{if(style()!=="hdr")set("hdr");else tune();};
        $("glass").onchange=()=>set("hdr");
        for(const id of ["look","glass","shade","contact","room"])$(id).addEventListener("change",remember);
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
            const params=new URLSearchParams(location.hash.slice(1));
            const light=current.static&&params.has("light")?params.get("light"):review.light;
            $("lightPreset").value=presets.includes(light)?light:"day";
            for(const id of ["room","contact"]){
                $(id).checked=current.static&&params.has(id)?params.get(id)==="1":!!review[id];
                $(id).disabled=!desktop();
            }
            const linked=current.static?new URLSearchParams(location.hash.slice(1)).get("style"):null;
            set(linked||review.style||"original");
        }else set(style());
    }
    function write(data){
        data.style=style();
        data.light=$("lightPreset").value;
        data.sunlight=Number($("sun").value);
        if(!study.visible())data.shadows=$("shade").checked;
        if(style()==="hdr")Object.assign(data,{intensity:Number($("envLevel").value),
            contact:$("contact").checked,room:$("room").checked,
            rotation:Number($("envAngle").value),glass:$("glass").checked});
    }
    function restoreSettings(){
        if(local){restore();environment?.dispose();environment=null;local=null;}
        sun.intensity=Number($("sun").value);
        set(style());remember();
    }
    return {init,set,loaded,restore,edges,write,restoreSettings,studio,invalidate,crossedSurface,preset,illuminate,chooseLight};
})();
