"use strict";
const B = BABYLON, $ = id => document.getElementById(id), V = B.Vector3;
const canvas=$("view"), alertBox=$("alert");
const startup=typeof blueprintStart!=="undefined"?blueprintStart:null;
function note(message=""){ alertBox.hidden=!message; alertBox.textContent=message;if(message&&!startup?.failed())$("loading").hidden=true; }
window.addEventListener("error", e=>note(e.message || "Could not initialize the viewer."));
const engine=new B.Engine(canvas,true,{stencil:true},true);
const scene=new B.Scene(engine);
scene.useRightHandedSystem=true;
scene.clearColor=new B.Color4(.88,.9,.9,1);
const sky=new B.HemisphericLight("Sky",new V(.1,1,0),scene);
sky.intensity=1.04;
sky.groundColor=new B.Color3(.55,.48,.4);
const sun=new B.DirectionalLight("Sun",new V(.7,-1,-.42),scene);
sun.intensity=Number($("sun").value);
sun.diffuse=new B.Color3(1,.94,.85);
const orbit=new B.ArcRotateCamera("Orbit",1.02,1.21,21,V.Zero(),scene);
orbit.minZ=.025; orbit.wheelDeltaPercentage=.012; orbit.lowerRadiusLimit=.12;
const walk=new B.UniversalCamera("Walk",V.Zero(),scene);
walk.minZ=.035; walk.speed=.16; walk.inertia=.65; walk.angularSensibility=2700;
walk.keysUp=[87,38];walk.keysDown=[83,40];walk.keysLeft=[65,37];walk.keysRight=[68,39];
walk.checkCollisions=true;walk.ellipsoid=new V(.19,.66,.19);walk.ellipsoidOffset=new V(0,-.61,0);
scene.collisionsEnabled=true;
let active=null, current=null, follow=true, navigating=false, shadows=null, xr=null, busy=false;
let center=V.Zero(), extent=new V(10,4,10), bottom=0, floors=[];
scene.activeCamera=orbit;orbit.attachControl(canvas,true);
function measure(){
    let lo=new V(Infinity,Infinity,Infinity),hi=lo.negate();
    for(const m of active.meshes){
        if(!m.isEnabled()||!m.getTotalVertices())continue;
        m.computeWorldMatrix(true);
        const box=m.getBoundingInfo().boundingBox;
        lo=V.Minimize(lo,box.minimumWorld);hi=V.Maximize(hi,box.maximumWorld);
    }
    center=lo.add(hi).scale(.5); extent=hi.subtract(lo);bottom=lo.y;
    const span=Math.max(1,extent.length());
    orbit.maxZ=walk.maxZ=Math.max(5000,span*15);
    sun.position=center.subtract(sun.direction.scale(span));
    sun.shadowMinZ=.01;sun.shadowMaxZ=span*3;
}
function reset(){
    if(!active)return;
    if(scene.activeCamera===orbit){
        const span=extent.length();
        orbit.setTarget(center.subtract(new V(0,.064*span,0)));orbit.alpha=1.05;orbit.beta=1.18;
        orbit.radius=Math.max(1,span*Math.max(1.06,1.21/engine.getAspectRatio(orbit)));
        orbit.panningSensibility=1800/Math.max(extent.length(),1);
    } else if(scene.activeCamera===walk){
        const y=bottom+1.65;
        walk.position.set(center.x,y,center.z+extent.z*.57);
        walk.setTarget(new V(center.x,y,center.z));
    }
}
function mode(cam){
    if(navigating || !active || scene.activeCamera===cam)return;
    window.resetWalkInput?.();
    const from=scene.activeCamera;
    from.detachControl();scene.activeCamera=cam;cam.attachControl(canvas,true);
    if(cam===walk){
        const pos=orbit.position.clone();
        walk.position.copyFrom(pos);
        walk.position.y=bottom+1.65;
        walk.setTarget(new V(orbit.target.x,walk.position.y,orbit.target.z));
    }
    $("walk").setAttribute("aria-pressed",String(cam===walk));
    $("orbit").setAttribute("aria-pressed",String(cam===orbit));
    const touch=matchMedia("(pointer: coarse)").matches;
    $("pad").hidden=cam!==walk || !touch;
    $("guide").textContent=cam===walk && touch?"Drag to look · Move with the stick":cam===walk?"WASD · Shift to run · F to lock mouse · Double-click a floor":guide();
    canvas.focus();
}
canvas.ondblclick=()=>{
    if(navigating||scene.activeCamera!==walk)return;
    const hit=scene.pick(scene.pointerX,scene.pointerY);
    if(hit?.pickedPoint && Math.abs(hit.getNormal(true)?.y)>.8)
        walk.position.copyFrom(hit.pickedPoint.add(new V(0,1.65,0)));
};
$("orbit").onclick=()=>mode(orbit);$("walk").onclick=()=>mode(walk);$("reset").onclick=reset;
$("more").onclick=()=> $("more").setAttribute("aria-expanded",$("panel").classList.toggle("show"));
// Dismiss the narrow-screen drawer when returning to the scene.
document.addEventListener("pointerdown",e=>{
    if($("panel").classList.contains("show")&&!e.target.closest("#panel,#more,dialog"))study.collapse();
},true);
document.addEventListener("keydown",e=>{
    if(e.key==="Escape"&&$("panel").classList.contains("show")&&!document.querySelector("dialog[open]")){
        study.collapse();$("more").focus();
    }
});
$("sun").oninput=()=>{if(study.visible())study.render();else visual.illuminate();};
$("wire").onchange=()=>{
    scene.forceWireframe=$("wire").checked;
    // A door can trigger a cache refresh while the mesh is being inspected.
    shadows?.getShadowMap().resetRefreshCounter();
    visual.invalidate();
};
function castsOpaqueShadow(mesh){
    const material=mesh.material;
    // Dark tints can exceed the alpha threshold while still transmitting light.
    return material?.metadata?.gltf?.extras?.maxLinkGlass!=="light"&&
        !material?.subSurface?.isRefractionEnabled&&(material?.alpha??1)>.5&&
        !(current?.showcase==="blueprint"&&material?.name==="Ivory voile");
}
function lighting(){
    visual.invalidate();
    visual.edges();
    // A previous PCF shader expects a depth-comparison sampler. When its
    // shadow map is retired, wait for the new shader before drawing again.
    if(shadows)for(const material of scene.materials)material.allowShaderHotSwapping=false;
    shadows?.dispose();shadows=null;
    const portable=renderTools.portableMap();
    if(!$("shade").checked||!active||(navigating&&!portable)||audit.running())return;
    const cinematic=!portable&&renderTools.cinematic();
    const size=portable||(cinematic?4096:1536);
    shadows=new B.ShadowGenerator(size,sun);
    shadows.usePercentageCloserFiltering=true;
    shadows.bias=.00035;shadows.normalBias=.012;
    if(portable){
        // Both eyes reuse one filtered map. Door, light and object edits
        // invalidate it, while head motion never moves the texel grid.
        sun.shadowFrustumSize=34;
        shadows.filteringQuality=B.ShadowGenerator.QUALITY_MEDIUM;
        shadows.bias=.00055*1024/portable;
        shadows.normalBias=.024*1024/portable;
    }else if(cinematic){
        shadows.bias=.00012;shadows.normalBias=.004;
        shadows.filteringQuality=B.ShadowGenerator.QUALITY_HIGH;
        if(typeof photo!=="undefined")photo.soften(shadows);
    }
    library.cast(shadows);sceneObjects.cast(shadows);
    for(const m of active.meshes)if(m.isEnabled()&&m.isVisible&&m.getTotalVertices() && castsOpaqueShadow(m)){
        // Portable views have no desktop terrain shading pass. Include the
        // garden and fence in the cached map, but cull outlying orchard rows.
        if(portable){
            const sphere=m.getBoundingInfo().boundingSphere;
            if(/^Orchard /.test(m.material?.name)){
                if(V.DistanceSquared(sphere.centerWorld,center)>(17+sphere.radiusWorld)**2)continue;
            }else if(/^Border /.test(m.material?.name)||(/^Prop( |$)/.test(m.name)&&sphere.radiusWorld<.55))continue;
        }
        shadows.addShadowCaster(m,false);
    }
}
function refreshGeometry(){
    const next=active.meshes.filter(m=>m.isVisible&&m.isEnabled()&&m.getTotalVertices()&&/^(floor|walkable)/i.test(m.name));
    if(xr&&(next.length!==floors.length||next.some((m,i)=>m!==floors[i]))){xr.dispose();xr=null;}
    floors=next;
    measure();study.render();lighting();
    const stat=$("floorCount");
    if(stat)stat.textContent=floors.length;
}
$("shade").onchange=lighting;
$("follow").onclick=()=>{
    follow=!follow;$("follow").textContent=follow?"Pause sync":"Resume sync";
    $("sync").textContent=follow?"Checking…":"Paused";
    if(follow)poll();
};
function paint(data,action){
    const info=data.info;
    $("title").textContent=data.title;
    $("origin").textContent=data.origin+" / Scene review";
    const updated=data.updated?new Date(data.updated):null;
    $("revision").textContent="Rev "+data.revision+" · "+action+
        (updated&&Number.isFinite(updated.getTime())?" · "+updated.toLocaleTimeString():"");
    $("details").replaceChildren();
    const stats={"Meshes":info.meshes,"Source triangles":info.triangles,Materials:info.materials,Textures:info.images,
        "GLB size":(info.bytes/1048576).toFixed(2)+" MB","VR floors":floors.length};
    const job=data.processing;
    const tracked=Object.keys(data.finishBindings||{}).length;
    if(tracked)stats["Tracked finishes"]=tracked;
    if(data.meshPatch&&action==="Geometry updated"){
        const delta=data.meshPatch;
        stats["Updated meshes"]=delta.meshes.length;
        stats["Geometry transfer"]=(delta.bytes/1024).toFixed(1)+" KiB";
        stats["Transfer saved"]=Math.floor(100*(1-delta.bytes/info.bytes))+"%";
    }
    if(job){
        stats["Position rows"]=job.before.positionRows.toLocaleString()+" → "+job.after.positionRows.toLocaleString();
        if(job.skyVertices)stats["Sky bake vertices"]=job.skyVertices;
        if(job.converted)stats["PBR conversions"]=job.converted;
        if(job.mapsAdded)stats["Recovered map slots"]=job.mapsAdded;
        if(job.surfaceBakes?.length)stats["Baked finishes"]=job.surfaceBakes.length;
        if(job.completeMaps)stats["Complete maps"]=job.completeMaps;
        if(job.bakeCache){
            stats["Bakes reused"]=job.bakeCache.reused;
            if(job.bakeCache.stale)stats["Need a new bake"]=job.bakeCache.stale;
        }
        if(job.gpu)stats["Est. GPU memory"]=(job.gpu.total/1048576).toFixed(1)+" MiB";
    }
    for(const [label,value] of Object.entries(stats)){
        const term=document.createElement("dt"),val=document.createElement("dd");
        if(label==="VR floors")val.id="floorCount";
        term.textContent=label;val.textContent=value.toLocaleString();$("details").append(term,val);
    }
    $("notes").replaceChildren();
    const issues=[...data.warnings];
    if(data.demo){
        issues.push("Generated pavilion with baked sky shading. Choose VR & phone to start on the path by the pool.");
        const link=document.createElement("a");
        link.href="https://github.com/CptNope/3DSMAX-Babylon-Pipeline";
        link.textContent="MaxLink on GitHub";link.style.color="var(--teal)";
        $("notes").append(link);
    }
    if(data.title==="Courtyard House"&&data.origin==="GLB folder")issues.unshift("Sample model. Drop your GLB into incoming to see your project.");
    if(!floors.length)issues.push("Name walkable meshes Floor… or Walkable… in Max to enable VR teleportation.");
    if(!issues.length)issues.push(data.origin==="3ds Max"?"No material flags from the Max scan.":"GLB loaded. Materials have not been scanned in Max.");
    for(const s of issues){const p=document.createElement("p");p.textContent=s;$("notes").append(p);}
    if(job?.gpu){
        const g=job.gpu,mb=n=>(n/1048576).toFixed(1)+" MiB";
        const budget=document.createElement("details"),header=document.createElement("summary");
        header.textContent=g.quest?"Quest texture budget":"GPU memory estimate";
        const amount=document.createElement("p");
        amount.textContent=g.quest?mb(g.textures)+" of "+mb(g.limit)+" texture target. "+g.resized+" images reduced.":
            mb(g.textures)+" in textures. "+g.images+" images.";
        budget.append(header,amount);
        if(g.quest){
            const meter=document.createElement("meter");
            meter.min=0;meter.max=g.limit;meter.value=Math.min(g.limit,g.textures);
            meter.setAttribute("aria-label","Estimated texture memory against target");
            budget.append(meter);
        }
        const detail=document.createElement("p");
        detail.textContent=(g.resized?mb(g.original-g.textures)+" saved. ":"")+
            (g.largest?"Longest edge "+g.largest+" px. ":"")+mb(g.geometry)+" in geometry. "+
            "Estimate includes RGBA8 textures with mipmaps and mesh buffers for one revision. Excludes render targets and browser overhead.";
        budget.append(detail);
        $("notes").append(budget);
    }
    if(job?.assets){
        const a=job.assets,list=document.createElement("details"),title=document.createElement("summary");
        title.textContent="Web assets · "+a.replaced+" replaced, "+a.placed+" placed";
        list.append(title);
        const info=document.createElement("p");
        info.textContent=a.uniqueMeshes+" shared shapes · "+a.removedTriangles.toLocaleString()+
            " source triangles → "+a.addedTriangles.toLocaleString()+" web triangles before LOD";
        list.append(info);
        for(const item of a.items.slice(0,80)){
            const row=document.createElement("p");
            row.textContent=item.node+" · "+item.asset+" · "+item.before.toLocaleString()+" → "+item.after.toLocaleString();
            list.append(row);
        }
        $("notes").append(list);
    }
    if(job?.surfaceBakes?.length){
        const list=document.createElement("details"),title=document.createElement("summary");
        title.textContent="Baked finishes · "+job.surfaceBakes.length;
        list.append(title);
        const labels={baseColor:"base color",glossiness:"glossiness → roughness",metalness:"metalness",roughness:"roughness"};
        for(const {node,material,channels,uv} of job.surfaceBakes){
            const p=document.createElement("p");
            p.textContent=[node,material,channels.map(k=>labels[k]).join(", "),"UV "+uv].join(" · ");
            list.append(p);
        }
        $("notes").append(list);
    }
    if(job?.materials?.length){
        const list=document.createElement("details"),title=document.createElement("summary");
        title.textContent="Material translation · "+job.materials.length;
        list.append(title);
        if(job.surfaceBakes?.length){
            const hint=document.createElement("p");
            hint.textContent="The translation report precedes baking. Baked finishes override the listed channels on their target objects.";
            list.append(hint);
        }
        for(const {name,applied,kept,notes,catalog,uv} of job.materials){
            const p=document.createElement("p");
            p.textContent=[name,applied.length?applied.join(", "):"Exporter material",
                kept.length?"Kept "+kept.join(", "):"",catalog?
                    (catalog.embedded?"Embedded ":catalog.direct?"Suggested ":"Alternative ")+catalog.label:"",
                    catalog?.confidence?catalog.confidence+" match":"",uv?.scale?"UV repeats "+uv.scale.join(" × "):"",...notes].filter(Boolean).join(" · ");
            list.append(p);
        }
        $("notes").append(list);
    }
    $("follow").hidden=$("help").hidden=!!data.static;
}
function projectKey(data){
    return JSON.stringify([location.pathname,data.static?"snapshot":"live",
        data.project??data.hash,data.origin,data.scope,data.title]);
}
async function replaceGeometry(patch,resolve){
    if(!/^[a-f0-9]{64}\.mesh\.glb$/.test(patch.file)||!crypto.subtle||
       !Number.isInteger(patch.bytes)||patch.bytes<28||patch.bytes>16777216||
       !Array.isArray(patch.meshes)||!patch.meshes.length||patch.meshes.length>128)return false;
    const swaps=new Map();
    let staged;
    try{
        const response=await fetch(patch.file,{cache:"no-store"});
        if(!response.ok)return false;
        const raw=new Uint8Array(await response.arrayBuffer());
        if(raw.length!==patch.bytes)return false;
        const hash=new Uint8Array(await crypto.subtle.digest("SHA-256",raw));
        if([...hash].map(n=>n.toString(16).padStart(2,"0")).join("")!==patch.file.slice(0,64))return false;
        staged=await B.SceneLoader.LoadAssetContainerAsync("",raw,scene,undefined,".glb");
        if(navigating||!follow||staged.geometries.length!==patch.meshes.length)return false;
        // Resolve all placements before touching any live mesh. One shared
        // prototype may have many instances but needs only one buffer swap.
        for(const [i,entry] of patch.meshes.entries()){
            const src=staged.meshes.find(m=>m.name==="Update_"+i);
            if(!src?.geometry||src.getTotalVertices()!==entry.vertices||
               (src.getTotalIndices()||src.getTotalVertices())!==entry.triangles*3||
               !entry.nodes.length)return false;
            const owners=new Set(entry.nodes.map(resolve));
            if(owners.size!==entry.nodes.length)return false;
            for(const mesh of owners){
                const main=mesh?.sourceMesh||mesh;
                if(!main?.geometry||main.hasThinInstances||main.skeleton||main.morphTargetManager||
                   !owners.has(main)||main.instances.some(m=>!owners.has(m))||
                   main.isUnIndexed!==src.isUnIndexed||main.hasVertexAlpha!==src.hasVertexAlpha)return false;
                if(swaps.has(main)&&swaps.get(main).next!==src.geometry)return false;
                swaps.set(main,{before:main.geometry,next:src.geometry});
            }
        }
        function attach(mesh,geometry){
            mesh.releaseSubMeshes();
            geometry.applyToMesh(mesh);
            mesh.refreshBoundingInfo();
            mesh.computeWorldMatrix(true);
            for(const instance of mesh.instances){
                instance.refreshBoundingInfo();
                instance.computeWorldMatrix(true);
            }
        }
        // Keep the old GPU buffers alive until every replacement succeeds.
        try{
            for(const [mesh,{next}] of swaps)attach(mesh,next);
        }catch(error){
            for(const [mesh,{before}] of swaps)if(mesh.geometry!==before)attach(mesh,before);
            throw error;
        }
        for(const geometry of staged.geometries){
            geometry._parentContainer=active;
            active.geometries.push(geometry);
        }
        staged.geometries.length=0;
        for(const old of new Set([...swaps.values()].map(s=>s.before))){
            if(!old.meshes.length)old.dispose();
        }
        return true;
    }catch(error){
        console.warn("Loading full model after geometry update failed.",error);
        return false;
    }finally{staged?.dispose();}
}
async function tryPatch(data){
    const patch=data.meshPatch||data.surfacePatch||data.patch;
    if(!current || !patch || current.hash!==patch.base || !active)return null;
    const nodes=new Map();
    // Babylon 9.40 exposes the original glTF indices on loader pointers.
    for(const n of [...active.transformNodes,...active.meshes]){
        for(const key of (n._internalMetadata?.gltf??n.metadata?.gltf)?.pointers||[]){
            if(key.startsWith("/nodes/"))nodes.set(key,nodes.has(key)?null:n);
        }
    }
    const resolve=i=>nodes.get("/nodes/"+i);
    const updates=[],surfaces=[];
    for(const [i,trs] of Object.entries(patch.nodes)){
        const node=resolve(i);
        if(!node?.rotationQuaternion)return null;
        updates.push([node,trs]);
    }
    for(const [name,values] of Object.entries(patch.materials||{})){
        const hits=active.materials.filter(m=>m.name===name);
        if(hits.length!==1||!hits[0].albedoColor||hits[0].alpha!==1||hits[0].unlit||
            !Array.isArray(values)||values.length!==5||!values.every(x=>Number.isFinite(x)&&x>=0&&x<=1))return null;
        surfaces.push([hits[0],values]);
    }
    if(data.meshPatch&&!await replaceGeometry(patch,resolve))return null;
    sceneObjects.suspend(true);
    for(const [node,[t,r,s]] of updates){
        node.position.copyFromFloats(...t);node.rotationQuaternion.copyFromFloats(...r);
        node.scaling.copyFromFloats(...s);node.computeWorldMatrix(true);
    }
    return surfaces;
}
// The lighting attachment can pause drawing while its initial maps download.
let attachingBake=false;
async function load(data){
    if(!/^(?:[0-9a-f]{64}|scene)\.glb$/.test(data.file))throw Error("Invalid scene reference.");
    const first=!current || projectKey(data)!==projectKey(current);
    const previousReview=first?null:reviewTools.snapshot();
    audit.close();inspection.close();study.close();pins.cancel();
    let action="Loaded";
    const surfaces=first?null:await tryPatch(data);
    if(navigating||!follow)return;
    if(surfaces)action=data.meshPatch?"Geometry updated":surfaces.length?"Finishes updated":"Transforms updated";
    else{
        const source=startup&&first?await startup.take(data):data.file;
        const staged=await B.SceneLoader.LoadAssetContainerAsync("./",source,scene,undefined,".glb");
        if(navigating || !follow){staged.dispose();return;}
        if(!staged.meshes.some(m=>m.getTotalVertices()>0)){staged.dispose();throw Error("Empty scene.");}
        library.clear();
        visual.restore();
        const previous=active, camera=scene.activeCamera;
        for(const m of staged.meshes){m.checkCollisions=true;m.receiveShadows=true;}
        for(const l of staged.lights)l.setEnabled(false);
        staged.addAllToScene();scene.activeCamera=camera;
        sceneObjects.release();geometryReview.dispose();active=staged; previous?.dispose();
        if(xr){xr.dispose();xr=null;}
        if(first)$("shade").checked=!matchMedia("(pointer: coarse)").matches && data.info.triangles<80000 && data.info.meshes<250;
    }
    if(surfaces)library.clear();
    visual.restore();
    presentation.stop();
    current=data;study.bind(data,first);audit.load(data,first);refreshGeometry();if(first){mode(orbit);reset();}paint(data,action);
    pins.load(data);
    presentation.load(data,first,surfaces);
    inspection.loaded();
    visual.loaded(first);
    geometryReview.bind(first);
    film.load(data,first);
    client.load(first);
    $("assetToggle").disabled=false;
    library.load(data,first);
    editor.loaded(data,first);
    reviewTools.loaded(previousReview);
    // Let render presets initialize before comparing edits against the initial state.
    scene.onAfterRenderObservable.addOnce(()=>{if(current===data)workspace.watch();});
    if(first&&data.showcase==="blueprint"&&data.bakedLight){
        // The second UV set arrives after the GLB. Don't reveal half-compiled
        // walls during that material change. Live lighting remains a fallback.
        ($("launchText")||$("loading")).textContent="Preparing lighting…";
        let stable=0;
        const reveal=()=>{
            scene.onAfterRenderObservable.remove(observer);
            if(current===data&&!startup?.failed())$("loading").hidden=true;
        };
        const observer=scene.onAfterRenderObservable.add(()=>{
            if(current!==data){reveal();return;}
            // A wall-clock deadline can expire while the browser is still
            // compiling the replacement shaders. Wait for consecutive frames
            // after the attachment succeeds or falls back to live lighting.
            stable=!attachingBake&&scene.isReady()?stable+1:0;
            if(stable>=3)reveal();
        });
    }else $("loading").hidden=true;
    $("vr").disabled=false;
}
function guide(){return matchMedia("(pointer: coarse)").matches?"Drag to rotate · Pinch to zoom":"Drag to rotate · Scroll to zoom · Right drag to pan";}
$("guide").textContent=guide();
async function read(name){
    const r=await fetch(name,{cache:"no-store"});
    if(!r.ok)throw Error("Preview server returned "+r.status);
    return r.json();
}
let polling=false;
function deferPoll(){
    if(startup?.failed())return true;
    if(library.dragging()||sceneObjects.dragging()||document.body.classList.contains("mapping")||renderTools.saving())return true;
    if(follow&&current&&!current.static&&inspection.hasDraft()){
        $("sync").textContent="Finish measurement to sync";
        return true;
    }
    if(document.querySelector("#reviewCard input[type=number]:focus,#reviewCard input:active"))return true;
    return busy||!follow||navigating||current?.static||document.querySelector("dialog[open]:not(.dockedTimeline)")||presentation.running()||film.running()||audit.running();
}
async function poll(){
    if(polling||deferPoll())return;
    // A background check must not swallow a tap on the device or review controls.
    polling=true;
    try{
        const [data,status]=await Promise.all([read("model.json"),read("status.json")]);
        if(deferPoll())return;
        if(!current&&!startup)$("loading").textContent="Opening "+data.title+"…";
        if(data.hash!==current?.hash||data.revision!==current?.revision){
            busy=true;
            try{await load(data);}finally{busy=false;}
            if(data.static)reviewTools.openLink();
        }else if(data.reportRevision!==current.reportRevision){
            current=data;paint(data,"Report updated");
            presentation.matchFinishes(data);library.refreshMatches();
        }
        if(!follow||navigating)return;
        $("sync").textContent=data.static?"Snapshot":status.error?"Check export":"Watching folder";
        note(status.error||"");
    }catch(e){
        if(startup){$("sync").textContent="Offline";startup.fail("Could not open Blueprint. "+String(e.message).slice(0,180));return;}
        $("sync").textContent="Retrying…";note("Preview unavailable. "+e.message.slice(0,180));}
    finally{polling=false;}
}
function resizeViewer(){if(!renderTools.saving()&&!film.fixed()&&(!navigating||document.body.classList.contains('phone')))engine.resize();}
window.addEventListener("resize",resizeViewer);
new ResizeObserver(resizeViewer).observe(canvas);
engine.runRenderLoop(()=>{
    // During initial load avoid compiling a full unlit frame on every tick
    // while waiting for the second UV set. Never pause a live scene or XR.
    if(startup&&attachingBake&&!navigating&&!$("loading").hidden)return;
    presentation.tick();film.tick();window.updateImmersive?.();scene.render();
});
library.init();
presentation.init();
inspection.init();
study.init();
pins.init();
visual.init();
film.init();
client.init();
renderTools.init();
audit.init();
geometryReview.init();
editor.init();
document.addEventListener("DOMContentLoaded",()=>{poll();setInterval(poll,1500);},{once:true});
