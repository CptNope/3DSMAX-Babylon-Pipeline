"use strict";
/* Loaded before viewer.js. Only init() touches the Babylon scene during setup. */
const presentation=(()=>{
    const colors=textures.catalog.slice(0,5).map(([name,,map,tint])=>[name,tint]);
    const maxViews=40;
    let fixed=[],personal=[],index=0,animation=null,selected="",shade=-1,comparing=false;
    let materials=new Map(),key="",shareTimer,basePose,paused=false;
    let suggestions=new Map();
    const normalized=name=>name.trim().toLowerCase();
    // This library of approved suggestions is independent of per-project
    // kept finishes. It never participates in view links or tour settings.
    const memoryKey="maxlink:approved-matches:1";
    function fingerprint(name,mat,pick){
        const bins=[...mat.original.asArray(),mat.saved.roughness??1,mat.saved.metallic??0]
            .map(n=>Math.round(n*10));
        const text=JSON.stringify([normalized(name).replace(/\s+/g," "),bins,!!mat.saved.albedoTexture,pick.id]);
        let a=2166136261,b=5381;
        for(let i=0;i<text.length;i++){
            a=Math.imul(a^text.charCodeAt(i),16777619);
            b=Math.imul(b,33)^text.charCodeAt(i);
        }
        return (a>>>0).toString(36)+"-"+(b>>>0).toString(36);
    }
    function readMemory(){
        const rows=JSON.parse(localStorage.getItem(memoryKey)||"[]");
        return new Map(rows.slice(-250).filter(p=>Array.isArray(p)&&typeof p[0]==="string"&&
            /^[a-z0-9]{1,7}-[a-z0-9]{1,7}$/.test(p[0])&&Number.isInteger(p[1])&&textures.catalog[p[1]]));
    }
    function remember(){
        const pick=suggestions.get(selected);
        if(!pick)return;
        try{
            const memory=readMemory();
            memory.delete(pick.key);
            if(!comparing&&shade>=0&&(!pick.saved||pick.id!==shade))memory.set(pick.key,shade);
            else if(!pick.saved)return;
            localStorage.setItem(memoryKey,JSON.stringify([...memory].slice(-250)));
            matchFinishes(current);
            return true;
        }catch{return false;}
    }
    function scaleInfo(id){
        const mat=materials.get(selected);
        return mat?textures.inspect(mat,id):null;
    }
    function matchFinishes(data){
        suggestions=new Map();
        let memory=new Map();
        try{memory=readMemory();}catch{}
        const records=new Map(),duplicates=new Set(),names=new Set();
        for(const row of data.processing?.materials||[]){
            const name=normalized(row.name);
            records.set(name,records.has(name)?null:row);
        }
        for(const name of materials.keys()){
            const key=normalized(name);
            if(names.has(key))duplicates.add(key);
            names.add(key);
        }
        for(const [name,mat] of materials){
            const key=normalized(name),r=mat.ref;
            if(!key||duplicates.has(key)||r.transparencyMode>0||r.emissiveTexture||
                r.emissiveColor?.asArray().some(v=>v>0))continue;
            const row=records.get(key);
            if(row===null)continue;
            // Prefer the original V-Ray profile over the exported bitmap multiplier.
            // An explicit null means the processor rejected this target.
            const pick=row&&Object.hasOwn(row,"catalog")?row.catalog:textures.match({
                name,uv:mat.uv,rgb:mat.original.asArray(),metallic:mat.saved.metallic,
                roughness:mat.saved.roughness,textured:!!mat.saved.albedoTexture});
            if(!pick||!Number.isInteger(pick.id)||!textures.catalog[pick.id]||(!mat.uv&&pick.id>=colors.length))continue;
            const token=fingerprint(name,mat,pick),saved=memory.get(token);
            const approved=saved!==undefined&&(saved<colors.length||mat.uv);
            const id=approved?saved:pick.id;
            suggestions.set(name,{...pick,id,key:token,saved:approved,embedded:pick.embedded&&id===pick.id,
                label:textures.catalog[id][0],profile:!!row?.catalog});
        }
    }
    let kept=new Map(),finishKey="",bindings=new Map();
    // Snapshots and share links always use human-readable names. Live projects
    // keep a private assignment key, including while a finish is absent.
    const finishId=name=>bindings.get(name)??(current.static?name:"name:"+name);
    const choiceFor=name=>kept.get(finishId(name));
    const views=()=>fixed.concat(personal);
    const status=message=>$("reviewStatus").textContent=message;
    const vector=a=>V.FromArray(a);
    const triple=v=>Array.isArray(v)&&v.length===3&&v.every(x=>Number.isFinite(x)&&Math.abs(x)<1e8);
    const valid=v=>v&&typeof v.name==="string"&&v.name.trim()&&v.name.length<=48&&
        ["orbit","walk"].includes(v.mode)&&triple(v.eye)&&triple(v.target)&&V.Distance(vector(v.eye),vector(v.target))>.001;
    const pose=(name,eye,target,mode="walk")=>({name,eye,target,mode});
    function currentPose(name){
        const cam=scene.activeCamera;
        cam.getViewMatrix(true);
        const target=cam===orbit ? orbit.target : cam.position.add(cam.getForwardRay().direction.scale(3));
        return pose(name,cam.position.asArray(),target.asArray(),cam===orbit?"orbit":"walk");
    }
    function makeViews(data){
        const first=currentPose("Overview");
        if(data.review?.views?.length)return data.review.views.filter(valid).slice(0,maxViews);
        if(data.demo || data.sample)return [
            first,
            pose("Across the pool",[3.3,2.1,9.3],[0,1.53,-.8],"orbit"),
            pose("Entry path",[1.96,1.65,4.85],[1.78,1.52,-3]),
            pose("Living room",[1.46,1.65,-.55],[-2.3,1.05,-1.85]),
            pose("Garden view",[-.42,1.65,-3.28],[-1.8,1.15,2.6])
        ];
        const imported=[];
        for(const c of active.cameras){
            if(c.mode!==B.Camera.PERSPECTIVE_CAMERA)continue;
            c.getViewMatrix(true);
            const ray=c.getForwardRay();
            const shot=pose((c.name||"Camera").slice(0,48),ray.origin.asArray(),
                ray.origin.add(ray.direction.scale(3)).asArray());
            if(valid(shot))imported.push(shot);
        }
        if(imported.length)return [first,...imported.slice(0,maxViews-1)];
        const radius=V.Distance(vector(first.eye),center);
        const around=(label,a)=>pose(label,center.add(new V(Math.cos(a),.22,Math.sin(a)).scale(radius)).asArray(),center.asArray(),"orbit");
        return [first,around("Front",Math.PI/2),around("Corner",Math.PI*.79)];
    }
    function clearInertia(){
        for(const k of ["inertialAlphaOffset","inertialBetaOffset","inertialRadiusOffset","inertialPanningX","inertialPanningY"])orbit[k]=0;
        walk.cameraDirection.setAll(0);walk.cameraRotation.set(0,0);
    }
    function apply(v){
        const cam=v.mode==="orbit"?orbit:walk;
        mode(cam);clearInertia();
        if(cam===orbit){
            orbit.setTarget(vector(v.target));orbit.setPosition(vector(v.eye));
            if(current.demo&&Number.isFinite(v.portraitScale)&&innerWidth<innerHeight)
                orbit.radius*=Math.min(2,v.portraitScale,innerHeight/innerWidth);
        }else{
            walk.position.copyFrom(vector(v.eye));walk.setTarget(vector(v.target));
        }
        cam.getViewMatrix(true);
    }
    function update(){
        $("shots").querySelector('option[value="shared"]')?.remove();
        $("shots").value=String(index);
        $("counter").textContent=(index+1)+" / "+views().length;
        $("removeView").hidden=index<fixed.length;
        $("play").disabled=views().length<2;
        $("share").title="Share the current camera position and finish";
        $("saveView").disabled=views().length>=maxViews;
    }
    function rebuild(){
        $("shots").replaceChildren(...views().map((v,i)=>new Option(v.name,String(i))));
        update();
    }
    function visit(i){
        if(navigating||!views()[i])return;
        renderTools.resetLens();
        audit.close();
        pins.cancel();
        inspection.close();
        // Adjacent camera stops can sit on opposite sides of a wall.
        stop();visual.invalidate();index=i;apply(views()[i]);update();
    }
    function stop(){
        if(!animation)return;
        const intended=animation.restore;
        animation=null;paused=false;
        document.body.classList.remove("playing");
        $("end").hidden=true;
        $("play").querySelector("span").textContent="Play tour";
        $("play").setAttribute("aria-label","Play tour");
        $("play").querySelector("path").setAttribute("d","M5 2 18 10 5 18Z");
        if(scene.activeCamera===walk && intended)apply(intended);
        $("guide").textContent=scene.activeCamera===orbit?guide():
            matchMedia("(pointer: coarse)").matches?"Drag to look · Hold arrows to move":"WASD to move · Drag to look";
    }
    function play(){
        if(navigating||views().length<2||busy)return;
        if(!animation){
            if(index===views().length-1)index=0;
            visit(index);
            animation={last:performance.now(),elapsed:0,restore:null};
            document.body.classList.add("playing");
            $("end").hidden=false;
        }else{
            paused=!paused;animation.last=performance.now();
        }
        const label=paused?"Resume":"Pause";
        $("play").querySelector("span").textContent=label;
        $("play").setAttribute("aria-label",label+" tour");
        $("play").querySelector("path").setAttribute("d",paused?"M5 2 18 10 5 18Z":"M4 3h4v14H4ZM12 3h4v14h-4Z");
        $("guide").textContent=paused?"Tour paused":"Drag the scene or press Escape to take control";
    }
    function tick(){
        if(!animation||paused||navigating)return;
        const now=performance.now();
        animation.elapsed+=Math.min(100,now-animation.last);
        animation.last=now;
        const shots=views(),a=shots[index],b=shots[index+1];
        if(!b){stop();return;}
        const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
        const t=(animation.elapsed-(reduced?4500:1700))/(reduced?1:3500);
        if(t<=0)return;
        if(t>=1){
            animation.restore=null;
            index++;apply(b);update();
            if(index===shots.length-1)stop();
            else animation.elapsed=0;
            return;
        }
        const s=t*t*(3-2*t);
        const eye=V.Lerp(vector(a.eye),vector(b.eye),s);
        const dirA=vector(a.target).subtract(vector(a.eye)).normalize();
        const dirB=vector(b.target).subtract(vector(b.eye)).normalize();
        const direction=V.Lerp(dirA,dirB,s);
        if(direction.lengthSquared()<.000001)direction.copyFrom(dirB);
        const target=eye.add(direction.normalize().scale(3));
        mode(walk);clearInertia();
        walk.position.copyFrom(eye);walk.setTarget(target);
        animation.restore=pose("In transit",eye.asArray(),target.asArray());
    }
    function persist(){
        try{localStorage.setItem(key,JSON.stringify(personal));status("Saved on this device.");}
        catch{status("Browser storage unavailable. Export settings before leaving.");}
    }
    function cameraEdit(label){
        const read=()=>{
            const seq={};film.write(seq);
            return {personal:personal.slice(),index,sequence:seq.sequence};
        };
        editLog.store(label,read(),read,s=>{
            personal=s.personal.slice();index=s.index;persist();rebuild();film.restore(s.sequence);visit(index);
        });
    }
    function appendRoute(route){
        if(route.length+views().length>maxViews||!route.every(valid))return false;
        cameraEdit("Map camera route");personal.push(...route);
        persist();rebuild();
        return true;
    }
    function paintFinish(mat,choice){
        textures.restore(mat);
        if(choice<0)return;
        if(choice<colors.length){
            // A solid comparison color should not be darkened by the original photograph.
            if(mat.ref.transparencyMode===0)mat.ref.albedoTexture=null;
            mat.ref.albedoColor.copyFrom(B.Color3.FromHexString(colors[choice][1]).toLinearSpace());
        }
        else if(mat.uv)textures.apply(mat,choice);
    }
    function retain(){
        $("resetFinishes").hidden=!$("retain").checked;
        if(current.static||!finishKey)return;
        try{
            if($("retain").checked)localStorage.setItem(finishKey,JSON.stringify([...kept]));
            else localStorage.removeItem(finishKey);
        }catch{status("Cannot store finishes here. Export tour settings to save them.");}
    }
    function readKept(rows){
        kept=new Map();
        if(Array.isArray(rows))for(const pair of rows.slice(0,100)){
            if(!Array.isArray(pair))continue;
            const [name,id]=pair;
            if(typeof name==="string"&&name.length<=(current.static?512:517)&&Number.isInteger(id)&&id>=0&&id<textures.catalog.length)kept.set(name,id);
        }
        $("retain").checked=Array.isArray(rows);
        $("resetFinishes").hidden=!$("retain").checked;
    }
    function visibleChoices(){
        return [...materials.keys()].map(name=>[name,choiceFor(name)])
            .filter(([name,id])=>id!==undefined&&(id<colors.length||materials.get(name).uv));
    }
    function finish(save=false){
        const mat=materials.get(selected);
        if(!mat)return;
        visual.invalidate();
        const useOriginal=shade<0||comparing;
        paintFinish(mat,useOriginal?-1:shade);
        if(save&&$("retain").checked){
            const id=finishId(selected);
            if(shade<0)kept.delete(id);
            else if(kept.has(id)||kept.size<100)kept.set(id,shade);
            else status("Up to 100 finishes can be kept. Reset a finish before adding another.");
            retain();
        }
        $("texture").value=!useOriginal&&shade>=colors.length?String(shade):"";
        $("finishName").textContent=useOriginal?"Original":colors[shade]?.[0]||$("texture").selectedOptions[0].text;
        $("compare").hidden=shade<0;
        $("compare").textContent=comparing?"Show option":"Original";
        Array.from($("swatches").children).forEach((button,i)=>{
            button.setAttribute("aria-pressed",String(i===(useOriginal?0:shade+1)));
        });
    }
    function selectMaterial(name,option=choiceFor(name)??-1){
        const previous=materials.get(selected);
        if(previous)paintFinish(previous,choiceFor(selected)??-1);
        if(!materials.has(name))name=materials.keys().next().value||"";
        selected=name;shade=option;comparing=false;
        $("material").value=name;
        const mat=materials.get(selected);
        $("textureBox").hidden=!mat;
        if(!mat)return;
        $("texture").disabled=!mat.uv;
        $("textureHelp").textContent=mat.uv?"":"This material needs UV channel 1.";
        if(!mat.uv&&shade>=colors.length)shade=-1;
        const options=[["Original",mat.original.toGammaSpace().toHexString()],...colors];
        $("swatches").replaceChildren(...options.map(([label,hex],i)=>{
            const button=document.createElement("button"),chip=document.createElement("span");
            button.title=label;button.setAttribute("aria-label",label);
            chip.style.backgroundColor=hex;button.append(chip);
            button.onclick=()=>preview(i-1);
            return button;
        }));
        finish();
    }
    function bindFinishes(preferred,option){
        const groups=new Map();
        for(const m of active.materials){
            if(!m.name||!m.albedoColor||m.unlit||m.alpha<1||m.subSurface?.isRefractionEnabled)continue;
            groups.set(m.name,groups.has(m.name)?null:m);
        }
        const usage=new Map();
        for(const m of active.meshes)if(m.getTotalVertices()){
            if(!usage.has(m.material))usage.set(m.material,[]);
            usage.get(m.material).push(m);
        }
        materials=new Map();
        for(const [name,ref] of groups)if(ref){
            const meshes=usage.get(ref)||[];
            materials.set(name,textures.capture(ref,meshes.length>0&&meshes.every(m=>m.isVerticesDataPresent("uv")),meshes));
        }
        $("finishes").hidden=!materials.size;
        const names=[...materials.keys()].sort((a,b)=>a.localeCompare(b));
        $("material").replaceChildren(...names.map(name=>new Option(name,name)));
        const choice=materials.has(preferred)?preferred:
            names.find(name=>choiceFor(name)!==undefined)??(materials.has("oak")?"oak":names[0]);
        for(const [name,id] of visibleChoices())paintFinish(materials.get(name),id);
        selectMaterial(choice,preferred===choice?option:undefined);
    }
    function load(data,first,surfaces){
        const prior=first?null:finishId(selected);
        bindings=new Map(Object.entries(data.finishBindings||{}).map(([name,id])=>[name,"max:"+id]));
        if(first){
            finishKey="maxlink:finishes:2:"+projectKey(data);
            let saved=data.review?.finishes;
            if(!data.static)try{saved=JSON.parse(localStorage.getItem(finishKey));}catch{}
            readKept(saved);
        }
        const nextKey=data.static?"maxlink:views:v1:"+JSON.stringify([location.pathname,data.title,data.hash]):
            "maxlink:views:v2:"+projectKey(data);
        if(first){
            status("");index=0;key=nextKey;
            fixed=makeViews(data);
            if(!fixed.length)fixed=[currentPose("Overview")];
            basePose=fixed[0];
            try{personal=JSON.parse(localStorage.getItem(key)||"[]").filter(valid).slice(0,maxViews-fixed.length);}
            catch{personal=[];}
            if(data.review?.views?.length)apply(basePose);
        }else if(key!==nextKey){
            key=nextKey;
            if(personal.length)persist();
        }
        // Restore the original before collecting swatches on an in-place patch.
        const refs=new Set(active.materials);
        for(const mat of materials.values())if(refs.has(mat.ref))textures.restore(mat);
        // Rebase the original before reapplying the viewer's palette. Reset
        // must reveal the most recent Max value, even under a texture override.
        for(const [ref,[r,g,b,metal,rough]] of surfaces||[]){
            ref.albedoColor.set(r,g,b);ref.metallic=metal;ref.roughness=rough;
        }
        const preferred=first?data.review?.material:finishId(selected)===prior?selected:
            [...bindings].find(([,id])=>id===prior)?.[0];
        const option=first?data.review?.shade:comparing?-1:shade;
        bindFinishes(preferred,option);
        matchFinishes(data);
        $("share").hidden=!data.static;
        $("tour").hidden=$("reviewActions").hidden=false;
        rebuild();
        if(first&&data.static&&location.hash)loadLink();
    }
    function loadLink(){
        if(!current?.static||navigating||film.running())return;
        if(!busy){reviewTools.close();reviewTools.endZone();}
        audit.close();
        inspection.close();
        const args=new URLSearchParams(location.hash.slice(1));
        if(!busy){
            if(args.has("render"))renderTools.readLink(args);
            visual.chooseLight(args.get("light")??current.review?.light);
            for(const id of ["contact","room"])if(args.has(id))$(id).checked=args.get(id)==="1";
            if(args.has("style"))visual.set(args.get("style"));
        }
        if(args.has("scheme"))study.select(args.get("scheme"));
        const i=Number(args.get("view")),color=Number(args.get("finish"));
        if(args.has("view")&&Number.isInteger(i)&&i>=0&&i<fixed.length)visit(i);
        if(args.has("pose")){
            const a=args.get("pose").split(",").map(Number);
            const linked=pose("Shared view",a.slice(0,3),a.slice(3),args.get("mode"));
            if(valid(linked)){
                stop();apply(linked);
                if(!args.has("view")){
                    $("shots").querySelector('option[value="shared"]')?.remove();
                    const shared=new Option("Shared view","shared",false,true);
                    shared.disabled=true;$("shots").add(shared);
                    $("counter").textContent="Shared";
                }
            }
        }
        if(args.has("kept")){
            try{
                const values=JSON.parse(args.get("kept"));
                if(Array.isArray(values)){
                    readKept(values);
                    for(const [name,mat] of materials)paintFinish(mat,choiceFor(name)??-1);
                }
            }catch{}
        }
        if(args.has("finish")&&Number.isInteger(color)&&color>=-1&&color<textures.catalog.length&&materials.has(args.get("material")))
            selectMaterial(args.get("material"),color);
    }
    function init(){
        textures.catalog.forEach(([name],id)=>{
            if(id>=8)$("texture").add(new Option(name,String(id)));
        });
        const narrow=matchMedia("(max-width:950px)");
        function placeFinishes(){
            if(narrow.matches)$("tour").after($("finishes"));
            else $("textureBox").before($("finishes"));
        }
        narrow.addEventListener("change",placeFinishes);placeFinishes();
        $("shots").onchange=e=>visit(Number(e.target.value));
        $("next").onclick=()=>visit((index+1)%views().length);
        $("prev").onclick=()=>visit((index+views().length-1)%views().length);
        $("play").onclick=play;$("end").onclick=stop;
        $("material").onchange=e=>selectMaterial(e.target.value);
        $("texture").onchange=e=>{preview(e.target.value===""?-1:Number(e.target.value));study.collapse();};
        $("retain").onchange=()=>{
            editLog.store("Keep shared finishes",{...palette(),retain:!$("retain").checked},palette,restorePalette);
            if($("retain").checked)finish(true);
            else{
                kept.clear();
                for(const [name,mat] of materials)if(name!==selected)textures.restore(mat);
            }
            retain();
        };
        $("resetFinishes").onclick=()=>{
            editLog.store("Reset finishes",palette(),palette,restorePalette);
            kept.clear();for(const mat of materials.values())textures.restore(mat);
            selectMaterial(selected,-1);retain();
        };
        $("compare").onclick=()=>{comparing=!comparing;finish();};
        $("saveView").onclick=()=>{
            stop();$("viewName").value="";$("viewDialog").showModal();$("viewName").focus();
        };
        $("cancelView").onclick=()=>$("viewDialog").close();
        $("capture").onsubmit=e=>{
            e.preventDefault();const name=$("viewName").value.trim();
            if(!name||views().length>=maxViews)return;
            cameraEdit("Save viewpoint");personal.push(currentPose(name));index=views().length-1;
            persist();rebuild();$("viewDialog").close();
        };
        $("removeView").onclick=()=>{
            if(index<fixed.length)return;
            stop();cameraEdit("Remove viewpoint");personal.splice(index-fixed.length,1);persist();
            index=0;rebuild();visit(0);status("Removed from this browser.");
        };
        $("downloadReview").onclick=()=>{
            const data={version:1,hash:current.hash,views:views(),material:selected,shade:comparing?-1:shade};
            if(!$("scheme").hidden)data.scheme=$("scheme").value;
            visual.write(data);
            film.write(data);
            client.write(data);
            if($("includeLayers").checked)data.includeLayers=true;
            if($("retain").checked)data.finishes=visibleChoices();
            const href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
            const link=document.createElement("a");link.href=href;link.download="maxlink-review.json";link.click();
            setTimeout(()=>URL.revokeObjectURL(href),1000);
            status("Use this JSON with the snapshot command in the presentation guide.");
        };
        $("share").onclick=async()=>{
            const url=viewURL();
            try{
                await navigator.clipboard.writeText(url.href);$("share").textContent="Copied";
                clearTimeout(shareTimer);shareTimer=setTimeout(()=>$("share").textContent="Copy link",2400);
            }catch{window.prompt("Copy this viewpoint link",url.href);}
        };
        for(const id of ["walk","orbit","vr","reset"])$(id).addEventListener("click",stop,true);
        for(const ev of ["pointerdown","wheel"])canvas.addEventListener(ev,stop,true);
        document.addEventListener("keydown",e=>{
            if(e.key==="Escape"||["KeyW","KeyA","KeyS","KeyD","ArrowUp","ArrowDown","ArrowRight","ArrowLeft"].includes(e.code))stop();
        });
        window.addEventListener("hashchange",loadLink);
        window.addEventListener("hashchange",()=>queueMicrotask(reviewTools.openLink));
    }
    function viewURL(){
            const url=new URL(location.href);
            url.search=current.showcase==="courtyard"?"?project=courtyard":"";
            const view=currentPose("Shared view");
            const params=new URLSearchParams({material:selected,finish:comparing?-1:shade,mode:view.mode,
                pose:[...view.eye,...view.target].map(n=>Number(n.toFixed(6))).join(",")});
            if(index<fixed.length&&$("shots").value!=="shared")params.set("view",index);
            if(!$("scheme").hidden)params.set("scheme",$("scheme").value);
            if($("look").value!=="original"||current.review?.style)params.set("style",$("look").value);
            params.set("light",$("lightPreset").value);
            if($("look").value==="hdr")for(const id of ["room","contact"])params.set(id,+$(id).checked);
            if(kept.size||current.review?.finishes)params.set("kept",JSON.stringify(visibleChoices()));
            renderTools.link(params);
            client.link(params);
            url.hash=params.toString();
            return url;
    }
    function palette(){return {selected,shade,comparing,kept:new Map(kept),retain:$("retain").checked};}
    function restorePalette(state){
        kept=new Map(state.kept);
        $("retain").checked=state.retain;
        for(const [name,mat] of materials)paintFinish(mat,choiceFor(name)??-1);
        selectMaterial(state.selected,state.shade);comparing=state.comparing;finish();retain();
        library.refresh();
    }
    function preview(id,keep=false){
        if(!materials.has(selected)||(!materials.get(selected).uv&&id>=colors.length))return;
        if(id!==shade||comparing||keep&&!$("retain").checked)editLog.store("Change shared finish",palette(),palette,restorePalette);
        if(keep)$("retain").checked=true;
        shade=id;comparing=false;finish(true);
    }
    function snapshot(){
        return {views:personal,index,pose:currentPose("Workspace"),material:selected,
            shade:comparing?-1:shade,finishes:$("retain").checked?visibleChoices():null};
    }
    function restore(data){
        personal=data.views.slice();index=data.index;
        rebuild();persist();
        readKept(data.finishes?.map(([name,id])=>[finishId(name),id])??null);
        for(const [name,mat] of materials)paintFinish(mat,choiceFor(name)??-1);
        selectMaterial(data.material,data.shade);retain();apply(data.pose);
    }
    return {snapshot,restore,fixedCount:()=>fixed.length,init,load,tick,stop,visit,currentPose,apply,valid,views,appendRoute,viewURL,running:()=>!!animation,
        selectMaterial,preview,remember,scaleInfo,finishChoice:()=>comparing?-1:shade,matchFinishes,suggestions:()=>suggestions,
        materialName:ref=>materials.get(ref?.name)?.ref===ref&&ref?ref.name:null,
        addWalkViews:select=>views().forEach((v,i)=>{if(v.mode==="walk")select.add(new Option(v.name,"view-"+i));})};
})();
