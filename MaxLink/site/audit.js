"use strict";
// Only the live preview and the generated public example can reference a prior GLB.
const audit=(()=>{
    let data=null,modeName="",old=null,token=0,currentMap,oldMap;
    const hidden=new Set(),marks=[],palette=new Map();
    const running=()=>!!modeName;
    const text=value=>$("auditStatus").textContent=value;
    const category=c=>c.kinds.includes("removed")?"removed":c.kinds.includes("added")?"added":"modified";
    const labels={added:"Added",modified:"Modified",removed:"Removed"};
    function counts(el,summary){
        el.replaceChildren();
        for(const [key,label] of Object.entries(labels)){
            const span=document.createElement("span");
            span.className=key;span.textContent=summary[key]+" "+label.toLowerCase();el.append(span);
        }
    }
    // Babylon records the source node on a mesh or on its multi-primitive parent.
    function collect(container,layers){
        const byNode=new Map(),byLayer=new Map();
        for(const [layer,indices] of Object.entries(layers||{}))for(const i of indices)byLayer.set(i,layer);
        const entries=[];
        for(const mesh of container.meshes){
            if(!mesh.getTotalVertices())continue;
            let id,scheme;
            for(let n=mesh;n;n=n.parent){
                const paths=(n._internalMetadata?.gltf??n.metadata?.gltf)?.pointers||[];
                const node=paths.find(p=>/^\/nodes\/\d+$/.test(p));
                if(node&&id===undefined)id=Number(node.split("/")[2]);
                const match=/^Scheme_([a-z0-9]{1,16})_.{1,60}?__/i.exec(n.name);
                if(match)scheme=match[1].toUpperCase();
            }
            const row={mesh,layer:byLayer.get(id),scheme,visible:mesh.isVisible,collision:mesh.checkCollisions};
            entries.push(row);
            if(id===undefined)continue;
            if(!byNode.has(id))byNode.set(id,[]);
            byNode.get(id).push(row);
        }
        return {entries,byNode};
    }
    function visible(row){
        return row.visible&&!hidden.has(row.layer)&&(!row.scheme||row.scheme===$("scheme").value);
    }
    function showLayers(){
        for(const r of currentMap.entries){
            r.mesh.isVisible=r.visible&&!hidden.has(r.layer);
            r.mesh.checkCollisions=r.collision&&r.mesh.isVisible;
        }
        $("showAll").disabled=!hidden.size;
    }
    function updateLayers(){
        close();inspection.close();pins.cancel();presentation.stop();
        library.clear();sceneObjects.showLayers(showLayers);library.render();refreshGeometry();inspection.loaded();
    }
    function buildLayers(first){
        const names=Object.keys(data?.layers||{}).sort();
        if(first){hidden.clear();$("includeLayers").checked=false;}
        for(const name of hidden)if(!names.includes(name))hidden.delete(name);
        $("layers").hidden=!names.length||(names.length===1&&names[0]==="Unassigned");
        $("layerExport").hidden=!!current.static;
        $("layerRows").replaceChildren();
        for(const name of names){
            const label=document.createElement("label"),box=document.createElement("input"),count=document.createElement("span");
            box.type="checkbox";box.checked=!hidden.has(name);box.setAttribute("aria-label",name);
            count.textContent=data.layers[name].length;
            label.append(box,document.createTextNode(name),count);
            box.onchange=()=>{
                reviewTools.layerEdit();
                if(box.checked)hidden.delete(name);else hidden.add(name);
                updateLayers();reviewTools.sync();
            };
            $("layerRows").append(label);
        }
        showLayers();
    }
    function load(model,first){
        data=model.audit;
        currentMap=collect(active,data?.layers);
        buildLayers(first);text("");
        $("revisionPanel").hidden=!data;
        if(!data)return;
        if(first&&model.demo&&new URLSearchParams(location.hash.slice(1)).get("compare")==="1")
            setTimeout(()=>{if(!client.presenting())open();},0);
        const summary=data.history?.[0];
        $("revisionTitle").textContent=summary?"Revision "+model.revision:"Model layers";
        $("history").hidden=$("performance").hidden=!summary;
        $("compareRevs").hidden=$("counts").hidden=!data.previous;
        if(!summary)return;
        if(data.previous)counts($("counts"),summary);
        $("logRows").replaceChildren(...data.history.map(row=>{
            const li=document.createElement("li");
            li.textContent="R"+row.revision+" · "+new Date(row.updated).toLocaleString();
            const small=document.createElement("small");
            small.textContent="+"+row.added+" added · "+row.modified+" edited · −"+row.removed+" removed";
            li.append(small);return li;
        }));
        const metrics=[(model.info.bytes/1048576).toFixed(2)+" MB",model.info.triangles.toLocaleString()+" source triangles",
            data.bridgeMs+" ms bridge processing",data.handles+" Max IDs matched"];
        if(data.exportMs!==undefined)metrics.unshift((data.exportMs/1000).toFixed(2)+" s Max export");
        if(data.unmatched)metrics.push(data.unmatched+" ambiguous or unnamed nodes skipped");
        if(model.info.bytes>50*1048576)metrics.push("Check texture sizes before sharing.");
        if(model.info.triangles>500000)metrics.push("Test a lighter export on mobile.");
        $("timings").textContent=metrics.join("\n");
    }
    function clearMarks(){
        for(const m of marks)m.dispose();
        marks.length=0;
    }
    function highlight(row,key){
        const src=row.mesh;
        if(!visible(row)||!src.isEnabled()||!src.geometry)return;
        if(!palette.has(key)){
            const m=new B.PBRMaterial("Review "+key,scene);
            m.albedoColor=B.Color3.FromHexString({added:"#00835f",modified:"#e89620",removed:"#c43754"}[key]).toLinearSpace();
            m.emissiveColor=m.albedoColor.scale(.35);m.backFaceCulling=false;m.roughness=.9;m.metallic=0;
            m.transparencyMode=key==="removed"?2:0;
            if(key==="removed")m.alpha=.72;
            palette.set(key,m);
        }
        // A separate mesh can highlight one instance without recoloring its siblings.
        const overlay=new B.Mesh("Change "+key,scene);
        src.geometry.applyToMesh(overlay);overlay.parent=src;
        overlay.material=palette.get(key);overlay.isPickable=false;overlay.useVertexColors=false;
        marks.push(overlay);
        src.isVisible=false;
    }
    function render(which){
        if(!old)return;
        modeName=which;clearMarks();showLayers();
        for(const row of oldMap.entries)row.mesh.isVisible=which==="prior"&&visible(row);
        if(which==="prior")for(const row of currentMap.entries)row.mesh.isVisible=false;
        if(which==="delta"){
            for(const c of data.changes){
                const key=category(c),map=key==="removed"?oldMap:currentMap;
                for(const r of map.byNode.get(c.node)||[])highlight(r,key);
            }
        }
        for(const key of ["prior","delta","latest"])$(key+"View").setAttribute("aria-pressed",String(which===key));
        $("legend").hidden=which!=="delta";
    }
    function close(){
        if(!running())return;
        ++token;clearMarks();showLayers();
        if(old){old.dispose();old=null;oldMap=null;}
        modeName="";$("revisionBar").hidden=true;
        document.body.classList.remove("comparing");
        $("compareRevs").disabled=false;
        text("");library.suspend(false);lighting();
    }
    async function open(){
        const file=data?.previous;
        if(!file||busy||navigating||running()||film.running()||client.presenting())return;
        if(current.static?!(current.demo&&file==="previous.glb"):!/^[a-f0-9]{64}\.glb$/.test(file))return;
        const id=++token;
        presentation.stop();inspection.close();pins.cancel();study.close();mode(orbit);
        library.suspend(true);
        modeName="loading";text("Opening prior model…");$("compareRevs").disabled=true;
        try{
            const container=await B.SceneLoader.LoadAssetContainerAsync("./",file,scene,undefined,".glb");
            if(id!==token){container.dispose();return;}
            old=container;
            for(const mesh of old.meshes){mesh.isPickable=false;mesh.checkCollisions=false;}
            for(const light of old.lights)light.setEnabled(false);
            old.addAllToScene();scene.activeCamera=orbit;
            oldMap=collect(old,data.previousLayers);
            $("changeFocus").replaceChildren(new Option("Locate a change…",""),...data.changes.map((c,i)=>
                new Option(c.name+" · "+c.kinds.join(", "),i)));
            $("changeFocus").disabled=!data.changes.length;
            counts($("legend"),data.history[0]);
            $("revisionBar").hidden=false;
            document.body.classList.add("comparing");study.collapse();
            text("Reviewing R"+data.history[1].revision+" and R"+current.revision+"."+(current.static?"":" Sync waits until Done."));
            lighting();render("delta");
        }catch{
            if(id===token){close();text("Previous model unavailable. Resume sync and retry.");}
        }
    }
    function focus(){
        if(!old||!$("changeFocus").value)return;
        const c=data.changes[Number($("changeFocus").value)];
        const map=category(c)==="removed"?oldMap:currentMap;
        const row=map.byNode.get(c.node)?.find(r=>visible(r)&&r.mesh.isEnabled());
        if(!row){$("changeFocus").options[0].text="Hidden by scheme or layer";$("changeFocus").value="";return;}
        render("delta");
        row.mesh.computeWorldMatrix(true);
        const box=row.mesh.getBoundingInfo().boundingSphere;
        orbit.setTarget(box.centerWorld.clone());orbit.radius=Math.max(2,box.radiusWorld*3.5);
    }
    function init(){
        $("compareRevs").onclick=open;
        $("reviewDone").onclick=close;
        for(const key of ["prior","delta","latest"])$(key+"View").onclick=()=>render(key);
        $("changeFocus").onchange=focus;
        $("showAll").onclick=()=>{
            reviewTools.layerEdit();
            hidden.clear();
            for(const input of $("layerRows").querySelectorAll("input"))input.checked=true;
            updateLayers();
        };
        document.addEventListener("keydown",e=>{if(e.key==="Escape")close();});
        document.addEventListener("click",e=>{
            if(running()&&e.target.closest("button,input,select")&&!e.target.closest("#revisionBar,#compareRevs"))close();
        },true);
        for(const el of ["scheme","look","shots"])$(el).addEventListener("change",close,true);
    }
    function restoreLayers(names){
        hidden.clear();
        for(const name of names)hidden.add(name);
        for(const el of $("layerRows").querySelectorAll("input"))el.checked=!hidden.has(el.getAttribute("aria-label"));
        updateLayers();
    }
    return {init,load,close,running,restoreLayers,hidden:()=>[...hidden],
        layerMap:()=>new Map(currentMap.entries.map(row=>[row.mesh,row.layer]))};
})();
