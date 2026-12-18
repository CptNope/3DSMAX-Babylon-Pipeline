"use strict";
// MaxLink's real-time review and still renderer. One shared scene, so material
// choices, the selected camera, doors and visible layers agree with the viewer.
const renderTools=(()=>{
    let architecture=false,capturing=false,grade=false,cinema=false,initialized=false,model=null,prior=null;
    const coarse=matchMedia("(pointer: coarse)");
    const supported=()=>engine.webGLVersion>=2&&!coarse.matches;
    // Only the measured Blueprint scene has a fixed, camera-independent
    // sun frustum. Null keeps the standard renderer. Zero opts out in XR.
    function portableMap(){
        if(current?.showcase!=="blueprint"||(!coarse.matches&&!navigating))return null;
        if(engine.webGLVersion<2)return 0;
        if(navigating&&!phone)return {fast:0,balanced:1024,native:1536}[$("quality").value]??0;
        return phone==="split"?768:1024;
    }
    const blueprintLight=()=>current?.showcase==="blueprint"&&engine.webGLVersion>=2;
    const feedback=t=>$("renderNote").textContent=t;
    const highEnd=()=>supported()&&engine.getCaps().maxTextureSize>=4096&&current?.device!=="Quest";
    function controls(){
        const high=$("renderQuality").value==="cinematic";
        const paused=!$("toolOptions").hidden||study.visible()||audit.running()||navigating||
            !["hdr","original"].includes($("look").value);
        $("qualityHint").textContent=paused?"Use HDR or Original outside inspection, study and VR modes to see render effects.":
            blueprintLight()&&$("renderQuality").value==="review"?"Review keeps live sunlight available without desktop post-processing.":
            !highEnd()?"Cinematic needs a desktop with WebGL 2 and 4K texture support.":
            high?"Desktop · filmic tone, fine shadows and full-resolution contact shading.":
            $("renderQuality").value==="review"?"Choose Studio or Cinematic for live sunlight.":"";
        if($("bouncePanel")){
            photo.controls();
            $("bouncePanel").hidden=!high||!highEnd();
            $("bounceValue").textContent=$("bounceLevel").value+"%";
        }
        $("beamPanel").hidden=!blueprintLight()&&($("renderQuality").value==="review"||!supported());
        $("sunAngles").hidden=!$("directSun").checked;
        for(const k of ["bearing","elevation"])$(k+"Value").textContent=$(k).value+"°";
        const clear=["day","golden"].includes($("lightPreset").value);
        for(const id of ["bearing","elevation","useStudySun"])$(id).disabled=paused||!clear||!$("shade").checked;
        $("enableSun").hidden=paused||clear&&$("shade").checked;
        $("enableSun").textContent=clear?"Enable cast shadows":$("shade").checked?"Use daylight":"Use daylight and shadows";
        $("sunHint").textContent=paused?"Live sunlight paused.":!clear?"Choose Daylight or Golden hour for direct sun.":
            !$("shade").checked?"Enable Cast shadows for window light.":"Direction is clockwise from model north (−Z).";
    }
    const liveSun=(id=visual.preset())=>!study.visible()&&!audit.running()&&
        (blueprintLight()?(!navigating||!!portableMap())&&$("toolOptions").hidden&&["hdr","original"].includes($("look").value):grade&&!navigating&&supported())&&
        $("directSun").checked&&$("shade").checked&&["day","golden"].includes(id);
    function applySun(id){
        if(!liveSun(id))return;
        const az=+$("bearing").value*Math.PI/180,alt=+$("elevation").value*Math.PI/180;
        const flat=Math.cos(alt);
        sun.direction.set(-Math.sin(az)*flat,-Math.sin(alt),Math.cos(az)*flat);
        sun.position=center.subtract(sun.direction.scale(Math.max(1,extent.length())));
        // Direct light is resolved against the actual opaque meshes. Clear
        // panes transmit it, while walls, furniture and mullions cut the beam.
        const warmth=Math.max(0,1-alt/.8);
        if(id==="day")sun.diffuse.set(1,.97-.14*warmth,.91-.26*warmth);
        sun.intensity*=Math.min(1,Math.sin(alt)*9)*(!grade||portableMap()?1:id==="day"?1.62:1.22);
    }
    function restore(){
        $("autoResolution").onchange?.();
        const option=$("renderQuality").querySelector('[value="cinematic"]');
        option.disabled=!highEnd();
        if(option.disabled&&$("renderQuality").value==="cinematic")$("renderQuality").value="review";
        controls();evaluate();
    }
    function link(params){
        params.set("render",$("renderQuality").value);
        if($("bounceLevel")&&$("renderQuality").value==="cinematic"){
            photo.write(params);
            params.set("bounce",$("bounceLevel").value);
            params.set("samples",$("refine").value);
            params.set("transmit",+$("paneLight").checked);
        }
        if($("renderQuality").value!=="review"||blueprintLight()){
            params.set("beams",+$("directSun").checked);
            if($("directSun").checked||blueprintLight())params.set("cast",+$("shade").checked);
            params.set("bearing",$("bearing").value);
            params.set("elevation",$("elevation").value);
        }
    }
    function readLink(params){
        const choice=params.get("render");
        const high=choice==="cinematic"&&highEnd();
        $("renderQuality").value=high?"cinematic":choice==="studio"||(!choice&&current?.showcase==="blueprint"&&supported())?"studio":"review";
        if($("bounceLevel")){
            photo.read(params);
            const v=params.get("bounce"),n=params.get("samples");
            $("refine").value=["0","8","16","32"].includes(n)?n:"16";
            $("paneLight").checked=params.get("transmit")!=="0";
            $("bounceLevel").value=v&&Number.isInteger(+v)&&+v>=0&&+v<=180?v:"100";
        }
        for(const k of ["bearing","elevation"]){
            const v=params.get(k),el=$(k);
            if(v&&Number.isInteger((+v-el.min)/Number(el.step))&&+v>=+el.min&&+v<=+el.max)el.value=v;
        }
        const blueprintSun=current?.showcase==="blueprint"&&$("renderQuality").value==="studio";
        const mobile=!!portableMap();
        $("directSun").checked=(supported()||mobile)&&(params.has("beams")?params.get("beams")==="1":mobile||high||blueprintSun);
        if(blueprintLight()||$("directSun").checked&&$("renderQuality").value!=="review")$("shade").checked=params.get("cast")!=="0";
        // A second shared link can change lighting without changing the grade.
        // evaluate() skips that case, so refresh the sun and caster list here.
        if(blueprintLight()&&!study.visible()){visual.illuminate();lighting();}
        if(high&&!params.has("contact"))$("contact").checked=true;
        restore();
    }
    function load(data){
        model=data;
        if(!initialized){
            readLink(new URLSearchParams(location.hash.slice(1)));
            initialized=true;
        }
        const profiles=data.showcase==="blueprint"?data.translation:null;
        $("matchLens").hidden=!profiles;
        $("renderSource").textContent=profiles?profiles.count+" V-Ray finishes · "+profiles.cameras.length+" measured cameras":"";
        restore();
    }
    function evaluate(){
        const enable=$("renderQuality").value!=="review"&&!navigating&&!study.visible()&&!audit.running()&&
            $("toolOptions").hidden&&["hdr","original"].includes($("look").value);
        const high=enable&&$("renderQuality").value==="cinematic"&&highEnd();
        if(enable===grade&&high===cinema)return;
        grade=enable;cinema=high;
        controls();
        const config=scene.imageProcessingConfiguration;
        config.toneMappingEnabled=grade;
        config.toneMappingType=cinema?1:0; // Babylon ACES / standard
        config.contrast=cinema?1.045:grade?1.14:1;
        config.vignetteEnabled=cinema;
        if(cinema){config.vignetteWeight=.76;config.vignetteStretch=.35;}
        if(!study.visible())visual.illuminate();
        lighting();
    }
    function lens(){
        const i=Number($("shots").value),v=model?.translation?.cameras[i];
        if(!$('shots').value||!v||!Number.isInteger(i)||navigating||busy||film.running())return feedback("Choose a named view first.");
        if(prior?.i===i){releaseLens();return;}
        releaseLens(false);
        inspection.close();
        const previous=presentation.currentPose("Previous");
        presentation.visit(i);
        const camera=scene.activeCamera;
        prior={i,camera,fov:camera.fov,pose:previous};
        // Aerial survey cameras may call for natural perspective. Restore
        // the user's own vertical correction when leaving the matched shot.
        if(v.twoPoint===false){
            prior.upright=$("verticals").checked;
            $("verticals").checked=false;
        }
        const a=V.FromArray(v.eye),dir=V.FromArray(v.forward).normalize();
        const distance=camera===orbit?V.Distance(orbit.target,a):3;
        const aimed={mode:camera===orbit?"orbit":"walk",target:a.add(dir.scale(distance)).asArray(),eye:v.eye};
        presentation.apply(aimed);
        fitLens();
        $("matchLens").textContent="Restore view";
        feedback(v.horizontal.toFixed(1)+"° horizontal · Max camera");
    }
    function fitLens(){
        if(!prior)return;
        const v=model.translation.cameras[prior.i];
        prior.camera.fov=2*Math.atan(Math.tan(v.horizontal*Math.PI/360)/Math.max(1.05,engine.getAspectRatio(prior.camera)));
    }
    function releaseLens(restore=true){
        if(!prior)return;
        const old=prior;prior=null;
        old.camera.fov=old.fov;
        if(old.upright!==undefined)$("verticals").checked=old.upright;
        if(restore)presentation.apply(old.pose);
        $("matchLens").textContent="Match Max camera";feedback("");
    }
    async function save(fine=false){
        if(capturing||busy||navigating||film.running()||presentation.running()||audit.running()||!active)
            return feedback("Stop playback or wait for the model to load.");
        resolution(1);
        const button=$("saveStill"),limit=Math.min(engine.getCaps().maxTextureSize,4096);
        const w=engine.getRenderWidth(),h=engine.getRenderHeight();
        if(fine&&(!cinema||!engine.getCaps().textureHalfFloatRender||!engine.getCaps().texelFetch))
            return feedback("Choose Cinematic on a desktop that supports refinement.");
        const scale=Math.min((fine?3840:limit)/Math.max(w,h),Math.sqrt(9400000/(w*h)),fine?Infinity:Number($("stillScale").value));
        const width=Math.round(w*scale),height=Math.round(h*scale);
        const owner=active;
        architecture=fine;
        if($("archStill"))$("archStill").disabled=true;
        capturing=button.disabled=true;
        feedback("Rendering "+width+" × "+height+"…");
        try{
            if(typeof indirect!=="undefined")indirect.refresh();
            engine.setSize(width,height,true);
            if(engine.getRenderWidth()!==width||engine.getRenderHeight()!==height)throw Error("Unsupported size");
            if(shadows)shadows.getShadowMap().resetRefreshCounter();
            const blob=await new Promise((resolve,reject)=>{
                let stable=0;
                const finish=()=>{scene.onAfterRenderObservable.remove(observer);clearTimeout(timeout);};
                const observer=scene.onAfterRenderObservable.add(()=>{
                    if(active!==owner||film.running()||navigating||busy){finish();reject(Error("Interrupted"));return;}
                    if(fine){
                        const state=optics.state();
                        if(!cinema||state.failed){finish();reject(Error("Refinement interrupted"));return;}
                        $("archHint").textContent=width+" × "+height+" · "+state.frames+" / 64";
                        if(state.frames!==64){stable=0;return;}
                    }
                    if(typeof indirect!=="undefined"&&!indirect.settled()){stable=0;return;}
                    if(typeof optics!=="undefined"&&!optics.settled()){stable=0;return;}
                    if(!scene.isReady()||$("bakedLight")?.disabled&&$("bakedLight").textContent.startsWith("Loading")){stable=0;return;}
                    if(++stable<5)return;
                    finish();canvas.toBlob(resolve,"image/png");
                });
                const limitMs=fine?240000:cinema&&$("refine")?25000+2000*Number($("refine").value):25000;
                const timeout=setTimeout(()=>{finish();reject(Error("Timeout"));},limitMs);
            });
            if(!blob)throw Error("No pixels");
            const a=document.createElement("a");
            a.href=URL.createObjectURL(blob);a.download=(fine?"Blueprint-Architectural-":"MaxLink-")+width+"x"+height+".png";a.click();
            setTimeout(()=>URL.revokeObjectURL(a.href),15000);
            feedback("Saved "+width+" × "+height+" PNG");
        }catch{feedback("Capture interrupted. Try 1× with the view at rest.");}
        finally{
            architecture=false;
            if($("archStill")){$("archStill").disabled=false;$("archHint").textContent="64 samples · up to 3840 px";}
            capturing=button.disabled=false;
            if(!film.fixed()&&!navigating)engine.resize();
        }
    }
    // Measure motion over a window so a single compilation stall cannot lower quality.
    let ratio=1,deadline=0,elapsed=0,frames=0,fast=0,lastFrame=0,lastMatrix=null;
    function resolution(next){
        if(ratio===next)return;
        engine.setHardwareScalingLevel(engine.getHardwareScalingLevel()*ratio/next);
        ratio=next;fast=frames=elapsed=0;
        visual.invalidate();
        $("resolutionNote").textContent=ratio===1?"Full resolution":Math.round(ratio*100)+"% while moving · full detail when still";
    }
    function adaptFrame(now){
        if(!current||busy||capturing||film.fixed()||document.hidden||navigating)return;
        const matrix=scene.activeCamera.getViewMatrix(),dt=now-lastFrame;lastFrame=now;
        const moved=!lastMatrix||!matrix.equalsWithEpsilon(lastMatrix,1e-5);
        if(moved){
            deadline=now+750;
            if(lastMatrix)lastMatrix.copyFrom(matrix);else lastMatrix=matrix.clone();
        }
        if(!$("autoResolution").checked||now>deadline||film.running()||!$("toolOptions").hidden||audit.running()){
            frames=elapsed=fast=0;resolution(1);return;
        }
        // The delay only guards the return to full resolution. Never count
        // stationary reflection captures or refinement as slow travel.
        if(!moved){frames=elapsed=fast=0;return;}
        if(dt<=0||dt>500)return;
        elapsed+=dt;frames++;
        if(elapsed<700||frames<5)return;
        const fps=1000*frames/elapsed;
        frames=elapsed=0;
        if(fps<27)resolution(Math.max(.625,ratio-.125));
        else if(fps>47){if(++fast>=2)resolution(Math.min(1,ratio+.125));}
        else fast=0;
    }
    function init(){
        $("autoResolution").onchange=()=>{
            resolution(1);
            $("resolutionNote").textContent=$("autoResolution").checked?"Full detail when still · adapts while moving":"Fixed at full resolution";
        };
        scene.onAfterRenderObservable.add(()=>adaptFrame(performance.now()));
        for(const id of ["vr","videoTool","liveRecord","filmRecord"])$(id)?.addEventListener("click",()=>resolution(1),true);
        function updateSun(){
            controls();feedback("");
            if(!study.visible())visual.illuminate();
        }
        $("renderPanel").addEventListener("toggle",controls);
        $("enableSun").onclick=()=>{
            if(!["day","golden"].includes($("lightPreset").value)){
                $("lightPreset").value="day";
                $("lightPreset").dispatchEvent(new Event("change"));
            }
            if(!$("shade").checked)$("shade").click();
            controls();
        };
        $("renderQuality").onchange=()=>{
            if($("renderQuality").value==="cinematic"&&highEnd()){
                $("directSun").checked=$("shade").checked=$("contact").checked=true;
            }
            restore();feedback("");
        };
        if($("bounceLevel"))$("bounceLevel").oninput=controls;
        $("directSun").onchange=()=>{
            if($("directSun").checked&&!$("shade").checked){$("shade").checked=true;lighting();}
            updateSun();
        };
        for(const k of ["bearing","elevation"])$(k).oninput=updateSun;
        $("useStudySun").onclick=()=>{
            const s=solarPosition(study.site(),Number($("time").value));
            if(s.altitude<1)return feedback("Choose a Sun Study time above the horizon.");
            $("bearing").value=(Math.round(s.azimuth+study.site().north)%360+360)%360;
            $("elevation").value=Math.round(s.altitude);
            updateSun();feedback("Copied the study direction and height.");
        };
        $("lightPreset").addEventListener("change",controls);
        $("shade").addEventListener("change",updateSun);
        if($("archStill"))photo.init(()=>save(true));
        $("saveStill").onclick=()=>save();$("matchLens").onclick=lens;
        scene.onBeforeRenderObservable.add(()=>{
            if(!current||busy)return;
            if(model!==current){releaseLens(false);load(current);}
            if(prior&&(scene.activeCamera!==prior.camera||Number($("shots").value)!==prior.i||film.running()||navigating))releaseLens(false);
            evaluate();
        });
        $("shots").addEventListener("change",()=>releaseLens(false));
        engine.onResizeObservable.add(fitLens);
    }
    return {init,link,readLink,restore,applySun,liveSun,portableMap,reduced:()=>ratio<1,resetLens:()=>releaseLens(false),matchLens:lens,cinematic:()=>cinema,studio:()=>grade,saving:()=>capturing,architectural:()=>architecture};
})();
