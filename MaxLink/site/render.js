"use strict";
// MaxLink's real-time review and still renderer. One shared scene, so material
// choices, the selected camera, doors and visible layers agree with the viewer.
const renderTools=(()=>{
    let capturing=false,grade=false,initialized=false,model=null,prior=null;
    const supported=()=>engine.webGLVersion>=2&&!matchMedia("(pointer: coarse)").matches;
    const feedback=t=>$("renderNote").textContent=t;
    function load(data){
        model=data;
        if(!initialized){
            const choice=new URLSearchParams(location.hash.slice(1)).get("render");
            $("renderQuality").value=choice==="studio"||(!choice&&data.showcase==="blueprint"&&supported())?"studio":"review";
            initialized=true;
        }
        const profiles=data.showcase==="blueprint"?data.translation:null;
        $("matchLens").hidden=!profiles;
        $("renderSource").textContent=profiles?profiles.count+" V-Ray finishes · "+profiles.cameras.length+" measured cameras":"";
        evaluate();
    }
    function evaluate(){
        const enable=$("renderQuality").value==="studio"&&!navigating&&!study.visible()&&!audit.running()&&
            $("toolOptions").hidden&&["hdr","original"].includes($("look").value);
        if(enable===grade)return;
        grade=enable;
        const config=scene.imageProcessingConfiguration;
        config.toneMappingEnabled=grade;
        config.contrast=grade?1.14:1;
        visual.invalidate();
    }
    function lens(){
        const i=Number($("shots").value),v=model?.translation?.cameras[i];
        if(!$('shots').value||!v||!Number.isInteger(i)||navigating||busy||film.running())return feedback("Choose a named view first.");
        if(prior){releaseLens();return;}
        presentation.visit(i);
        const camera=scene.activeCamera;
        prior={i,camera,fov:camera.fov,pose:presentation.currentPose("Previous")};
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
        if(restore)presentation.apply(old.pose);
        $("matchLens").textContent="Match Max camera";feedback("");
    }
    async function save(){
        if(capturing||busy||navigating||film.running()||presentation.running()||audit.running()||!active)
            return feedback("Stop playback or wait for the model to load.");
        const button=$("saveStill"),limit=Math.min(engine.getCaps().maxTextureSize,4096);
        const w=engine.getRenderWidth(),h=engine.getRenderHeight();
        const scale=Math.min(limit/Math.max(w,h),Math.sqrt(9400000/(w*h)),Number($("stillScale").value));
        const width=Math.round(w*scale),height=Math.round(h*scale);
        const owner=active;
        capturing=button.disabled=true;
        feedback("Rendering "+width+" × "+height+"…");
        try{
            engine.setSize(width,height,true);
            if(engine.getRenderWidth()!==width||engine.getRenderHeight()!==height)throw Error("Unsupported size");
            if(shadows)shadows.getShadowMap().resetRefreshCounter();
            const blob=await new Promise((resolve,reject)=>{
                let stable=0;
                const finish=()=>{scene.onAfterRenderObservable.remove(observer);clearTimeout(timeout);};
                const observer=scene.onAfterRenderObservable.add(()=>{
                    if(active!==owner||film.running()||navigating||busy){finish();reject(Error("Interrupted"));return;}
                    if(!scene.isReady()||$("bakedLight")?.disabled&&$("bakedLight").textContent.startsWith("Loading")){stable=0;return;}
                    if(++stable<5)return;
                    finish();canvas.toBlob(resolve,"image/png");
                });
                const timeout=setTimeout(()=>{finish();reject(Error("Timeout"));},25000);
            });
            if(!blob)throw Error("No pixels");
            const a=document.createElement("a");
            a.href=URL.createObjectURL(blob);a.download="MaxLink-"+width+"x"+height+".png";a.click();
            setTimeout(()=>URL.revokeObjectURL(a.href),15000);
            feedback("Saved "+width+" × "+height+" PNG");
        }catch{feedback("Capture interrupted. Try 1× with the view at rest.");}
        finally{
            capturing=button.disabled=false;
            if(!film.fixed()&&!navigating)engine.resize();
        }
    }
    function init(){
        $("renderQuality").onchange=()=>{evaluate();lighting();feedback("");};
        $("saveStill").onclick=save;$("matchLens").onclick=lens;
        scene.onBeforeRenderObservable.add(()=>{
            if(!current||busy)return;
            if(model!==current){releaseLens(false);load(current);}
            if(prior&&(scene.activeCamera!==prior.camera||Number($("shots").value)!==prior.i||film.running()||navigating))releaseLens(false);
            evaluate();
        });
        $("shots").addEventListener("change",()=>releaseLens(false));
        engine.onResizeObservable.add(fitLens);
    }
    return {init,studio:()=>grade,saving:()=>capturing};
})();
