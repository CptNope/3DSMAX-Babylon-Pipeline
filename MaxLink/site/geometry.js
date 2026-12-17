"use strict";
// Babylon selects a level for each placement. Keep the source mesh for collision and picking.
const geometryReview=(()=>{
    const groups=new Map(),rows=[],labels=new Map();
    const fmt=n=>n.toLocaleString();
    const info=m=>m?.metadata?.gltf?.extras?.maxLinkDetail;
    let enabled=false,touched=0;
    function createLow(main,data,table){
        if(!table||!Number.isInteger(data.far)||data.far<1||data.far>=data.base||
           data.base*3!==main.getTotalIndices()||![2,4].includes(table.indexBytes)||
           typeof table.indices!=="string"||table.indices.length!==4*Math.ceil(data.far*3*table.indexBytes/3))return null;
        const raw=Uint8Array.from(atob(table.indices),c=>c.charCodeAt(0));
        const src=table.indexBytes===2?new Uint16Array(raw.buffer):new Uint32Array(raw.buffer);
        const vertices=main.getTotalVertices();
        if(src.length!==data.far*3||src.some(i=>i>=vertices))return null;
        const remap=new Map(),indices=src.map(i=>{
            if(!remap.has(i))remap.set(i,remap.size);
            return remap.get(i);
        });
        const low=new B.Mesh("Distance · "+main.name,scene);
        try{
            low.setEnabled(false);low.isPickable=false;low.checkCollisions=false;
            for(const key of main.getVerticesDataKinds(true)){
                const input=main.getVerticesData(key,true,true);
                const stride=main.getVertexBuffer(key,true).getSize();
                const values=new Float32Array(remap.size*stride);
                if(input.length!==vertices*stride)throw Error("Unsupported vertex layout");
                for(const [from,to] of remap)for(let j=0;j<stride;j++)values[to*stride+j]=input[from*stride+j];
                low.setVerticesData(key,values,false,stride);
            }
            low.setIndices(indices);
            low.receiveShadows=main.receiveShadows;
            low.material=main.material;
            low.hasVertexAlpha=main.hasVertexAlpha;
            return low;
        }catch(e){low.dispose();throw e;}
    }
    function switchLevels(on){
        if(enabled===on)return;
        enabled=on;
        for(const [main,g] of groups){
            if(on){
                main.useLODScreenCoverage=true;
                if(g.low){main.addLODLevel(g.quest ? .026 : .014,g.low);g.low.setEnabled(true);}
                if(g.hide)main.addLODLevel(g.quest ? .00035 : .00015,null);
            }else{
                if(g.hide)main.removeLODLevel(null);
                if(g.low){main.removeLODLevel(g.low);g.low.setEnabled(false);}
                main.useLODScreenCoverage=g.original;
            }
        }
    }
    function dispose(){
        switchLevels(false);
        for(const g of groups.values())g.low?.dispose();
        groups.clear();rows.length=0;labels.clear();
    }
    function update(){
        const on=$("adaptive").checked&&!audit.running()&&$("toolOptions").hidden&&$("look").value!=="ink";
        switchLevels(on);
        if(!enabled)return;
        for(const [main,{low}] of groups)if(low){
            if(low.material!==main.material)low.material=main.material;
            if(low.useVertexColors!==main.useVertexColors)low.useVertexColors=main.useVertexColors;
        }
    }
    function focus(list){
        if(navigating||film.running())return;
        audit.close();inspection.close();presentation.stop();study.close();pins.cancel();
        const item=list.find(r=>r.mesh.isEnabled()&&r.mesh.isVisible);
        if(!item){$("geometryNote").textContent="Hidden by a layer or design option.";return;}
        mode(orbit);
        const sphere=item.mesh.getBoundingInfo().boundingSphere;
        orbit.setTarget(sphere.centerWorld.clone());orbit.radius=Math.max(.5,sphere.radiusWorld*3.5);
        $("geometryNote").textContent=item.mesh.name;
        $("panel").classList.remove("show");$("more").setAttribute("aria-expanded","false");
    }
    function rank(){
        const list=$("costList"),repeat=$("costOrder").value==="shared";
        list.replaceChildren();
        const items=repeat?[...labels.values()].filter(a=>a.length>1):rows.map(r=>[r]);
        const total=a=>a.reduce((s,r)=>s+r.count,0);
        const sorted=items.map(a=>({a,n:total(a)})).sort((a,b)=>b.n-a.n);
        for(const {a,n} of sorted.slice(0,6)){
            const button=document.createElement("button"),name=document.createElement("span"),count=document.createElement("b");
            const label=a[0].mesh.name||"Unnamed";
            const short=s=>s.replace(/\s+\d+$/,"");
            const same=a.every(r=>short(r.mesh.name)===short(label));
            name.textContent=!repeat?label:same?short(label)+" × "+a.length:label+" + "+(a.length-1);
            count.textContent=fmt(n);
            button.title="Frame "+label+" · "+fmt(n)+" triangles";
            button.append(name,count);button.onclick=()=>focus(a);
            list.append(button);
        }
        if(!items.length)list.textContent="No repeated geometry detected.";
    }
    function draw(){
        if(!$("geoPanel").open||!active||performance.now()-touched<350)return;
        touched=performance.now();
        const cam=scene.activeCamera,visible=scene.getActiveMeshes();
        let total=0,distant=0,base=0;
        for(let i=0;i<visible.length;i++){
            const m=visible.data[i];
            if(!m.isVisible||!m.getTotalVertices())continue;
            // Camera-specific selection stored by the pinned Babylon 9.40 renderer.
            const level=m._internalAbstractMeshDataInfo?._currentLOD?.get(cam)?.[0]??m;
            total+=Math.floor((level.getTotalIndices()||level.getTotalVertices())/3);
            base+=Math.floor((m.getTotalIndices()||m.getTotalVertices())/3);
            if(level!==m&&level!==(m.sourceMesh||m))distant++;
        }
        $("activeCost").textContent=fmt(total);
        $("detailMeter").value=base?Math.min(1,total/base):0;
        $("saving").textContent=base>total?fmt(base-total)+" triangles saved":"Near detail";
        $("saving").hidden=!groups.size;
        $("speed").textContent=Math.round(engine.getFps())+" fps";
        $("farCount").textContent=fmt(distant)+" distant";
    }
    function bind(first){
        dispose();
        const tables=new Map(),sources=new Map();
        for(const mesh of active.meshes){
            if(!mesh.getTotalVertices())continue;
            const data=info(mesh),main=mesh.sourceMesh||mesh;
            if(data?.indices)tables.set(data.shape,data);
            if(!sources.has(main))sources.set(main,[]);
            sources.get(main).push(mesh);
            const row={mesh,count:Math.floor((mesh.getTotalIndices()||mesh.getTotalVertices())/3)};
            rows.push(row);
            const key=data?.shape||main.geometry;
            if(!labels.has(key))labels.set(key,[]);
            labels.get(key).push(row);
        }
        for(const [main,meshes] of sources){
            const d=info(main);
            if(!d||main.getLODLevels().length||main.subMeshes.length!==1||
               meshes.some(m=>/^(floor|walkable|keep_)/i.test(m.name)))continue;
            let low=null;
            if(d.far<d.base)try{low=createLow(main,d,tables.get(d.shape));}catch{low=null;}
            const hide=d.hide===true&&meshes.every(m=>/^Detail_/i.test(m.name));
            if(low||hide)groups.set(main,{low,hide,quest:d.quest,original:main.useLODScreenCoverage});
        }
        const geo=current.processing?.geometry;
        const extra=[...labels.values()].reduce((n,g)=>n+g.length-1,0);
        $("placedCost").textContent=fmt(rows.reduce((s,r)=>s+r.count,0));
        $("repeatCount").textContent=fmt(extra);
        $("geometryNote").textContent="";
        $("adaptiveRow").hidden=!groups.size;
        if(first)$("adaptive").checked=true;
        $("profileName").textContent=geo?.profile||current.device||"Scene";
        $("detailMeter").hidden=!groups.size;
        const link=$("otherDevice"),variants={Desktop:"./quest/",Quest:current.showcase==="quest"?"../?project=courtyard":"../"};
        link.hidden=!current.paired||!Object.hasOwn(variants,current.device);
        if(!link.hidden){
            link.textContent=current.device==="Quest"?"Open desktop":"Open Quest";
            link.href=variants[current.device]+"#performance=1";
        }
        if(first&&new URLSearchParams(location.hash.slice(1)).get("performance")==="1"){
            $("geoPanel").open=true;
            if(matchMedia("(max-width:950px)").matches){
                $("panel").classList.add("show");$("more").setAttribute("aria-expanded","true");
            }
        }
        $("costOrder").value=extra?"shared":"objects";
        rank();update();touched=0;
    }
    function init(){
        $("adaptive").onchange=update;
        $("costOrder").onchange=rank;
        scene.onBeforeRenderObservable.add(update);
        scene.onAfterRenderObservable.add(draw);
    }
    return {init,bind,dispose};
})();
