"use strict";
// A baked-light attachment belongs to a single immutable, static walkthrough.
(()=>{
    const currentVersion=1;
    async function bytes(file,expected){
        const response=await fetch(file,{cache:"no-cache"});
        if(!response.ok)throw Error("Lightmap unavailable");
        const data=await response.arrayBuffer();
        if(data.byteLength!==expected)throw Error("Incorrect lightmap length");
        return data;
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
        tex.wrapU=tex.wrapV=0;tex.getContext().drawImage(img,0,0);tex.update(false);img.close();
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
        let enabled=new URLSearchParams(location.hash.slice(1)).get("baked")!=="0",applied;
        function render(){
            const available=!study.visible()&&!audit.running()&&$("toolOptions").hidden&&
                ["original","hdr"].includes($("look").value)&&visual.preset()==="day";
            const on=enabled&&available;
            if(toggle.disabled===available)toggle.disabled=!available;
            if(applied===on)return;
            applied=on;
            for(const mat of materials){
                mat.useLightmapAsShadowmap=on;
                mat.lightmapTexture=on?tex:null;
            }
            for(const {mat,emitter,original,alpha} of lamps){
                if(on)mat.emissiveColor.set(...emitter.rgb);
                else mat.emissiveColor.copyFrom(original);
                mat.alpha=on?emitter.alpha:alpha;
            }
            toggle.textContent=on?"Baked light":"Live light";
            toggle.setAttribute("aria-pressed",String(on));
            toggle.style.background=on?"#e1efeb":"#fff";
            toggle.style.color=on?"#175948":"#384544";
        }
        toggle.onclick=()=>{enabled=!enabled;render();};
        render();scene.onBeforeRenderObservable.add(render);
    }
    const obs=scene.onBeforeRenderObservable.add(()=>{
        if(!active||!current||busy)return;
        scene.onBeforeRenderObservable.remove(obs);
        load(active,current).catch(e=>console.warn("Using live light only.",e.message));
    });
})();
