"use strict";
// A baked-light attachment belongs to a single immutable, static walkthrough.
(()=>{
    const currentVersion=1;
    async function bytes(file,expected){
        const controller=new AbortController();
        const timer=setTimeout(()=>controller.abort(),40000);
        try{
            const response=await fetch(file,{cache:"no-cache",signal:controller.signal});
            if(!response.ok)throw Error("Lightmap unavailable");
            const data=await response.arrayBuffer();
            if(data.byteLength!==expected)throw Error("Incorrect lightmap length");
            return data;
        }finally{clearTimeout(timer);}
    }
    async function load(owner,model){
        const info=model.bakedLight;
        if(!model.static||info?.version!==currentVersion||info.hash!==model.hash)return;
        const [raw,picture]=await Promise.all([bytes("light-uv.bin",info.vertices*8),bytes("light.png",info.bytes)]);
        const coords=new Float32Array(raw);
        if(!coords.every(v=>Number.isFinite(v)&&v>=0&&v<=1))throw Error("Invalid lightmap coordinates");
        const img=await createImageBitmap(new Blob([picture],{type:"image/png"}));
        if(img.width!==info.size||img.height!==info.size||img.width>4096)throw Error("Incorrect lightmap resolution");
        const receivers=new Map(),materials=new Set();
        for(const row of info.receivers){
            const hits=owner.meshes.filter(m=>m.name===row.name&&m.getTotalVertices());
            const mesh=hits[0],mat=mesh?.material;
            if(hits.length!==1||!mat||mat.lightmapTexture||!("lightmapTexture" in mat)||
               mesh.isVerticesDataPresent("uv2")||mesh.getTotalVertices()!==row.count||
               row.start<0||row.start+row.count>info.vertices)throw Error("Mismatched lightmap surface");
            receivers.set(mesh,coords.slice(2*row.start,2*(row.start+row.count)));
            materials.add(mat);
        }
        // The porch and interior floor may share wood. Unbaked surfaces sharing a
        // material sample the neutral corner, leaving finish overrides connected.
        for(const mesh of owner.meshes){
            if(!materials.has(mesh.material)||receivers.has(mesh)||!mesh.getTotalVertices())continue;
            if(mesh.isVerticesDataPresent("uv2"))throw Error("Second UV channel in use");
            receivers.set(mesh,new Float32Array(2*mesh.getTotalVertices()).fill(.999));
        }
        if(current!==model||active!==owner){img.close();return;}
        const tex=new B.DynamicTexture("Diffuse lighting",info.size,scene,false);
        tex.gammaSpace=false;tex.coordinatesIndex=1;tex.level=2.5;
        tex.wrapU=tex.wrapV=0;
        function upload(bitmap){
            tex.getContext().drawImage(bitmap,0,0);tex.update(false);
        }
        upload(img);
        if(!info.eveningBytes)img.close();
        for(const [mesh,uv] of receivers)mesh.setVerticesData("uv2",uv,false,2);
        const lamps=[];
        for(const emitter of info.emitters||[]){
            const mat=owner.materials.find(m=>m.name===emitter.name);
            if(mat?.emissiveColor)lamps.push({mat,emitter,original:mat.emissiveColor.clone(),alpha:mat.alpha});
        }
        const toggle=document.createElement("button");
        toggle.id="bakedLight";toggle.type="button";
        toggle.title="Toggle baked daylight and light from fixtures";
        toggle.style.cssText="font-weight:600;font-size:13px;border:1px solid #cad5d4;border-radius:6px;white-space:nowrap";
        $("present").before(toggle);
        let enabled=workspace.baked(),applied;
        document.addEventListener("workspacebake",()=>{enabled=workspace.baked();render();});
        // Both bakes share UVs and one GPU texture. A late response must never
        // replace daylight after the visitor has changed presets.
        let requested=false,failed=false,evening=null,displayed="day";
        async function fetchEvening(){
            requested=true;
            const data=await bytes("evening.webp",info.eveningBytes);
            const bitmap=await createImageBitmap(new Blob([data],{type:"image/webp"}));
            if(bitmap.width!==info.size||bitmap.height!==info.size){
                bitmap.close();throw Error("Incorrect evening resolution");
            }
            if(current!==model||active!==owner){bitmap.close();return;}
            evening=bitmap;
        }
        function render(){
            const preset=visual.preset(),dusk=preset==="evening";
            const eligible=!study.visible()&&!audit.running()&&$("toolOptions").hidden&&
                ["original","hdr"].includes($("look").value);
            const available=eligible&&(preset==="day"||Boolean(dusk&&info.eveningBytes));
            if(available&&enabled&&dusk&&!requested)
                fetchEvening().catch(e=>{
                    failed=true;console.warn("Using live evening light.",e.message);
                });
            const on=enabled&&available&&(!dusk||Boolean(evening));
            const loading=available&&enabled&&dusk&&!evening&&!failed;
            const disabled=!available||loading;
            if(toggle.disabled!==disabled)toggle.disabled=disabled;
            const label=on?(dusk?"Evening light":"Baked light"):
                loading?"Loading…":available&&dusk&&failed?"Retry lighting":"Live light";
            if(toggle.textContent!==label)toggle.textContent=label;
            const next=on?preset:"off";
            if(applied===next)return;
            applied=next;
            if(on&&displayed!==preset){
                // Linear neutral texels are 51 in the evening and 102 by day.
                tex.level=dusk?5:2.5;
                upload(dusk?evening:img);displayed=preset;
            }
            visual.invalidate();
            for(const mat of materials){
                mat.useLightmapAsShadowmap=on;
                mat.lightmapTexture=on?tex:null;
            }
            for(const {mat,emitter,original,alpha} of lamps){
                if(on)mat.emissiveColor.set(...emitter.rgb);
                else mat.emissiveColor.copyFrom(original);
                mat.alpha=on?emitter.alpha:alpha;
            }
            toggle.dispatchEvent(new CustomEvent("bakechange",{detail:next,bubbles:true}));
            toggle.setAttribute("aria-pressed",String(on));
            toggle.style.background=on?"#e1efeb":"#fff";
            toggle.style.color=on?"#175948":"#384544";
        }
        toggle.onclick=()=>{
            const before=enabled;
            if(failed&&visual.preset()==="evening"){
                failed=requested=false;enabled=true;
            }else enabled=!enabled;
            if(enabled!==before)editLog.store("Toggle baked lighting",before,()=>workspace.baked(),v=>{
                workspace.baked(v);document.dispatchEvent(new Event("workspacebake"));
            });
            workspace.baked(enabled);
            render();
        };
        render();scene.onBeforeRenderObservable.add(render);
    }
    const obs=scene.onBeforeRenderObservable.add(()=>{
        if(!active||!current||busy)return;
        scene.onBeforeRenderObservable.remove(obs);
        attachingBake=true;
        load(active,current).catch(e=>console.warn("Using live light only.",e.message))
            .finally(()=>{attachingBake=false;});
    });
})();
