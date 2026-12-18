"use strict";
// Presentation mode is a view preference. It never changes which model a URL serves.
const client=(()=>{
    let cover=0,lastProbe=-Infinity,previous=null,level=0;
    const presenting=()=>document.body.classList.contains("presenting");
    function toggle(yes){
        if(navigating||film.running())return;
        if(yes){
            audit.close();
            inspection.close();study.close();pins.cancel();study.collapse();
            $("firmLabel").textContent=$("firm").value.trim()||"MaxLink";
        }
        document.body.classList.toggle("presenting",yes);
        if(yes)$("orbit").before($("lightPreset"));
        else $("lightControl").append($("lightPreset"));
        $("present").textContent=yes?"Exit":"Present";
        $("present").setAttribute("aria-pressed",String(yes));
        engine.resize();
    }
    function cameraOptions(params){
        if(params.has("upright"))$("verticals").checked=params.get("upright")==="1";
        if(params.has("auto"))$("adapt").checked=params.get("auto")==="1";
        if(params.has("ev")&&Number.isFinite(Number(params.get("ev"))))$("ev").value=params.get("ev");
        if(params.has("present"))toggle(params.get("present")==="1");
    }
    function load(first){
        $("present").disabled=false;
        $("qr").hidden=!current.static;
        previous=null;cover=0;
        if(!first)return;
        const prefs=current.review?.client||{};
        $("firm").value=prefs.firm||"";
        $("verticals").checked=!!prefs.verticals;$("adapt").checked=!!prefs.adapt;
        $("ev").value=prefs.ev??0;
        $("clientStart").checked=!!prefs.present;
        toggle(!!prefs.present);
        if(current.static)cameraOptions(new URLSearchParams(location.hash.slice(1)));
        level=Number($("ev").value);
        update();
    }
    function write(data){
        data.client={firm:$("firm").value.trim(),present:$("clientStart").checked,
            verticals:$("verticals").checked,adapt:$("adapt").checked,ev:Number($("ev").value)};
    }
    function link(params){
        for(const [key,value,fallback] of [["present",+presenting(),+!!current.review?.client?.present],
            ["upright",+$("verticals").checked,+!!current.review?.client?.verticals],
            ["auto",+$("adapt").checked,+!!current.review?.client?.adapt],
            ["ev",Number($("ev").value),current.review?.client?.ev??0]])
            if(value!==fallback)params.set(key,value);
    }
    function qr(){
        if(!current?.static||film.running()||navigating)return;
        presentation.stop();
        const code=$("qrImage"),save=$("qrSave");
        code.hidden=save.hidden=true;
        try{
            const url=presentation.viewURL();
            const matrix=B.makeQR(0,"M");
            matrix.addData(url.href,"Byte");matrix.make();
            const count=matrix.getModuleCount(),unit=Math.max(5,Math.floor(1024/(count+8)));
            code.width=code.height=unit*(count+8);
            const ctx=code.getContext("2d");
            ctx.fillStyle="white";ctx.fillRect(0,0,code.width,code.height);
            ctx.fillStyle="#111";
            for(let y=0;y<count;y++)for(let x=0;x<count;x++)
                if(matrix.isDark(y,x))ctx.fillRect((x+4)*unit,(y+4)*unit,unit,unit);
            save.href=code.toDataURL("image/png");
            code.hidden=save.hidden=false;
            const local=["127.0.0.1","localhost","[::1]"].includes(url.hostname);
            $("qrHelp").textContent=local?"Local preview only. Host the snapshot over HTTPS before sharing with another device.":
                "Scan to open this camera on "+url.hostname+". Anyone with site access can download the model.";
        }catch{$("qrHelp").textContent="The URL is too long to encode. Use Copy link instead.";}
        $("qrDialog").showModal();
    }
    // Sample overhead cover at most four times per second, only after movement.
    // This is a bounded interior fill adjustment, independent of the time of day.
    function overhead(eye){
        let hits=0;
        for(const dx of [-.34,0,.34]){
            const ray=new B.Ray(eye,new V(dx,1,0).normalize(),12);
            const hit=scene.pickWithRay(ray,m=>m.isEnabled()&&m.isVisible&&m.isPickable&&
                m.getTotalVertices()>0&&(m.material?.alpha??1)>.5&&!m.material?.subSurface?.isRefractionEnabled,true);
            if(hit?.hit)hits++;
        }
        return hits/3;
    }
    function update(){
        if(!current)return;
        const cam=scene.activeCamera,flat=!navigating&&(cam===orbit||cam===walk);
        for(const c of [orbit,walk]){
            if(c===cam&&flat&&$("verticals").checked){
                c.getViewMatrix();
                c.applyVerticalCorrection();
                // Fade correction near the poles where vertical vanishing points are intentional.
                c.projectionPlaneTilt*=Math.max(0,Math.min(1,(1.28-Math.abs(c.projectionPlaneTilt))/.34));
            }else if(c.projectionPlaneTilt)c.projectionPlaneTilt=0;
        }
        const now=performance.now();
        const manual=flat&&typeof photo!=="undefined"&&photo.manual();
        const enabled=flat&&!manual&&$("adapt").checked&&!scene.clipPlane&&!study.visible()&&$("toolOptions").hidden;
        if(!enabled){previous=null;cover=0;}
        else if(!previous||(now-lastProbe>250&&V.DistanceSquared(previous,cam.position)>.04)){
            lastProbe=now;previous=cam.position.clone();cover=overhead(previous);
        }
        const meter=typeof photo!=="undefined"&&current.showcase==="blueprint";
        const auto=meter?photo.adapt(cover,cam.position)+photo.calibration(cover,cam,enabled):cover*.6;
        const target=Number($("ev").value)+(manual?photo.stops():auto);
        level=enabled?level+(target-level)*(1-Math.exp(-Math.min(150,engine.getDeltaTime())/330)):target;
        if(Math.abs(level-target)<.002)level=target;
        const config=scene.imageProcessingConfiguration;
        const exposure=2**(level+(manual||meter?0:renderTools.cinematic()?(visual.preset()==="evening" ? .08 : -.06):renderTools.studio()?.22:0));
        if(config.exposure!==exposure)config.exposure=exposure;
        const label=(level>0?"+":"")+level.toFixed(1)+" EV";
        if($("exposureLabel").textContent!==label)$("exposureLabel").textContent=label;
    }
    function init(){
        // Babylon shears clip W for vertical correction. Use that same depth
        // for clip Z or the far plane cuts through half of a pitched view.
        for(const camera of [orbit,walk])camera.onProjectionMatrixChangedObservable.add(c=>{
            if(!c.projectionPlaneTilt)return;
            const projection=c.getProjectionMatrix();
            const m=projection.m;
            projection.setRowFromFloats(1,m[4],m[5],m[7]*m[10]/m[11],m[7]);
        });
        $("present").onclick=()=>toggle(!presenting());
        $("qr").onclick=qr;$("qrClose").onclick=()=>$("qrDialog").close();
        window.addEventListener("hashchange",()=>{
            if(current?.static&&!navigating&&!film.running())cameraOptions(new URLSearchParams(location.hash.slice(1)));
        });
        scene.onBeforeRenderObservable.add(update);
    }
    return {init,load,link,write,presenting};
})();
