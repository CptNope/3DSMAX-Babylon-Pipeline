"use strict";
const library=(()=>{
    const labels={armchair:"Armchair",bench:"Bench",cypress:"Cypress",shrub:"Shrub"};
    const empty=()=>({version:1,rules:[],substitutions:[]});
    const models=new Map(),placed=new Map(),replaced=new Map(),history=[];
    const open=()=>!$("library").hidden;
    const say=text=>$("assetHint").textContent=text;
    const round=n=>Math.round(n*10000)/10000;
    let key="",layout=empty(),replace=false,selected=null,preset="",drag=null;
    let armed=false,moving=false,serial=0,loading=null,suspended=false,prior=null;
    const rot=deg=>deg*Math.PI/180;
    const items=()=>[...layout.rules,...layout.substitutions];
    const keyOf=row=>row?.at?"p:"+row.node:row?"r:"+row.prefix:"";
    const targetName=row=>row?.at?row.node:row?.prefix+"*";
    const isRule=row=>!!row?.prefix;
    const stored=()=>JSON.stringify(layout);
    const choose=id=>items().find(row=>keyOf(row)===id);

    // Draw each product thumbnail from the actual vertex colours and faces.
    // A single orthographic view avoids spinning up extra WebGL contexts.
    function thumbnail(mesh){
        const el=document.createElement("canvas");
        el.width=320;el.height=232;el.setAttribute("aria-hidden","true");
        const ctx=el.getContext("2d"),coords=mesh.getVerticesData("position"),tint=mesh.getVerticesData("color"),
            indices=mesh.getIndices(),normals=mesh.getVerticesData("normal"),stride=mesh.getVertexBuffer("color").getSize();
        const pts=[],faces=[];
        let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
        for(let i=0;i<coords.length;i+=3){
            const [x,y,z]=[coords[i],coords[i+1],coords[i+2]],d=.52*x+.854*z;
            const u=.854*x-.52*z,v=-.944*y+.33*d;
            pts.push([u,v,.944*d+.33*y]);l=Math.min(l,u);r=Math.max(r,u);t=Math.min(t,v);b=Math.max(b,v);
        }
        const k=Math.min(272/(r-l),198/(b-t));
        for(let j=0;j<indices.length;j+=3){
            const i=indices[j],a=pts[i],q=pts[indices[j+1]],c=pts[indices[j+2]];
            const lum=.56+.68*Math.max(0,-.44*normals[3*i]+.82*normals[3*i+1]+.36*normals[3*i+2]);
            const rgb=[0,1,2].map(n=>Math.round(255*Math.pow(tint[i*stride+n]*lum,1/2.2)));
            faces.push({p:[a,q,c],depth:a[2]+q[2]+c[2],fill:"rgb("+rgb.join(",")+")"});
        }
        ctx.fillStyle="#172c3512";ctx.beginPath();ctx.ellipse(160,207,(r-l)*k*.44,10,0,0,Math.PI*2);ctx.fill();
        ctx.lineWidth=.88;ctx.lineJoin="round";
        for(const face of faces.sort((a,b)=>a.depth-b.depth)){
            ctx.beginPath();
            for(const [x,y] of face.p)ctx.lineTo(160+k*(x-(r+l)/2),112+k*(y-(t+b)/2));
            ctx.closePath();ctx.fillStyle=ctx.strokeStyle=face.fill;ctx.fill();ctx.stroke();
        }
        return el;
    }
    async function populate(){
        const assets=await B.SceneLoader.LoadAssetContainerAsync("./","vendor/library.glb",scene,undefined,".glb");
        const shelf=document.createDocumentFragment();
        for(const id of assetRules.presets){
            const mesh=assets.meshes.find(n=>n.name===id);
            if(!mesh?.geometry)throw Error("Missing starter model.");
            const tile=document.createElement("button"),name=document.createElement("span");
            tile.type="button";tile.dataset.preset=id;tile.draggable=true;tile.setAttribute("aria-pressed","false");
            name.textContent=labels[id];tile.append(thumbnail(mesh),name);
            tile.onclick=()=>arm(id);
            tile.ondragstart=e=>{
                if(replace){e.preventDefault();return;}
                arm(id);
                e.dataTransfer.setData("application/x-maxlink-preset",id);e.dataTransfer.effectAllowed="copy";
            };
            shelf.append(tile);models.set(id,mesh);
        }
        $("stock").replaceChildren(shelf);
    }
    async function ensure(){
        if(!loading){
            say("Loading models…");
            loading=populate().catch(err=>{loading=null;models.clear();throw err;});
        }
        await loading;
    }
    function make(row){
        const src=models.get(row.preset),mesh=new B.Mesh("Layout / "+targetName(row),scene);
        src.geometry.applyToMesh(mesh);mesh.material=src.material;
        mesh.receiveShadows=true;mesh.checkCollisions=true;mesh.isPickable=true;
        return mesh;
    }
    function position(mesh,row){
        mesh.position.copyFromFloats(...row.at);mesh.scaling.setAll(row.scale);
        mesh.rotation.y=rot(row.yaw);mesh.computeWorldMatrix(true);
    }
    function candidates(){
        const byName=new Map();
        for(const m of active.meshes){
            if(!m.name||!m.getTotalVertices())continue;
            byName.set(m.name,byName.has(m.name)?null:m);
        }
        return [...byName.values()].filter(m=>m&&m.isEnabled()&&m.isVisible&&!m.skeleton&&!m.morphTargetManager);
    }
    // Keep the real object in its container and overlay the fitted shape.
    // Local axes match the same height-fit convention as assets.mjs.
    function substitute(target,row){
        const world=target.computeWorldMatrix(true);
        const axes=[0,1,2].map(i=>V.FromArray(world.m,i*4));
        const lengths=axes.map(v=>v.length());
        if(lengths.some(n=>n<1e-7))return;
        const y=axes.map(a=>a.normalize().y),k=y.map(Math.abs).indexOf(Math.max(...y.map(Math.abs)));
        const box=target.getBoundingInfo().boundingBox,extent=box.extendSize.asArray()[k];
        if(!extent)return;
        const height=2*models.get(row.preset).getBoundingInfo().boundingBox.extendSize.y;
        const up=[0,0,0];up[k]=Math.sign(y[k]);
        const u=V.FromArray(up),x=k===0?new V(0,0,1):new V(1,0,0),z=V.Cross(x,u);
        // Cancel the target's non-uniform scaling before turning the asset.
        const pivot=new B.Mesh("Fit / "+target.name,scene),mesh=make(row);
        pivot.isPickable=false;pivot.parent=target;
        pivot.position.copyFrom(box.center.subtract(u.scale(extent)));
        pivot.rotationQuaternion=B.Quaternion.RotationQuaternionFromAxis(x,u,z);
        pivot.scaling.set(1/lengths[k===0?2:0],1/lengths[k],1/lengths[k===1?2:1]);
        mesh.parent=pivot;
        const fit=2*extent*lengths[k]/height;
        mesh.scaling.setAll(fit*row.scale);mesh.rotation.y=rot(row.yaw);mesh.computeWorldMatrix(true);
        replaced.set(target,{mesh,pivot,fit,row,visible:target.isVisible,collisions:target.checkCollisions});
        target.isVisible=false;target.checkCollisions=false;
    }
    function clear(){
        for(const [target,old] of replaced){
            old.pivot.dispose();
            if(!target.isDisposed()){target.isVisible=old.visible;target.checkCollisions=old.collisions;}
        }
        replaced.clear();
        for(const mesh of placed.values())mesh.dispose();
        placed.clear();
    }
    function render(){
        clear();
        if(!models.size||suspended||!active||!items().length)return;
        const nodes=new Set(active.meshes.map(m=>m.name));
        for(const row of layout.rules){
            if(nodes.has(row.node))continue;
            const mesh=make(row);position(mesh,row);placed.set(row,mesh);
        }
        if(layout.substitutions.length){
            for(const target of candidates()){
                const row=assetRules.match(target.name,layout.substitutions);
                if(row)substitute(target,row);
            }
        }
    }
    function count(prefix){
        if(!prefix)return 0;
        const matches={prefix};
        return [...candidates(),...replaced.keys()].filter(m=>assetRules.match(m.name,[matches])).length;
    }
    function save(){
        try{
            if(items().length)localStorage.setItem(key,stored());else localStorage.removeItem(key);
            $("assetStore").textContent="Saved in this browser.";
        }catch{$("assetStore").textContent="Storage unavailable. Export to keep edits.";}
    }
    function record(snapshot=stored()){
        if(history.at(-1)!==snapshot)history.push(snapshot);
        if(history.length>30)history.shift();
    }
    function change(){
        render();lighting();save();update();
    }
    function validate(value){
        if(value?.version!==1||!Array.isArray(value.rules)||value.rules.length>500)
            throw Error("Choose a version 1 layout with at most 500 placements.");
        const rules=value.rules.map(row=>assetRules.clean(row));
        if(new Set(rules.map(row=>row.node)).size!==rules.length)throw Error("Each placement needs a different name.");
        return {version:1,rules,substitutions:assetRules.substitutions(value.substitutions)};
    }
    function status(){
        if(!models.size)return;
        if(replace){
            const prefix=$("assetPrefix").value.trim();
            const n=count(prefix);
            say(!prefix?"Match objects by name, such as Chair.":n+" matching "+(n===1?"object":"objects")+" in this view.");
            $("applyRule").disabled=!prefix||!preset;
        }else if(moving)say("Choose a new spot on a level surface.");
        else if(armed)say("Tap a level surface to place the "+labels[preset].toLowerCase()+".");
        else if(selected)say("Drag the model to move it.");
        else say("Drag a model into the scene or tap to place.");
    }
    function update(){
        $("replaceFields").hidden=!replace;
        $("placeMode").setAttribute("aria-pressed",String(!replace));
        $("replaceMode").setAttribute("aria-pressed",String(replace));
        for(const btn of $("stock").children){
            btn.setAttribute("aria-pressed",String(btn.dataset.preset===preset));btn.draggable=!replace;
        }
        $("assetEdit").hidden=!selected;
        $("moveAsset").hidden=replace;
        if(selected){
            $("assetSelected").textContent=targetName(selected);
            $("assetYaw").value=selected.yaw;$("assetScale").value=selected.scale;
            values();
        }
        const all=items();
        $("assetList").replaceChildren(new Option(all.length?"Edit layout ("+all.length+")":"No layout edits",""),
            ...all.map(r=>new Option(targetName(r),keyOf(r))));
        $("assetList").value=keyOf(selected);$("assetList").disabled=!all.length;
        $("assetUndo").disabled=!history.length;
        $("clearLayout").disabled=!all.length;
        document.body.classList.toggle("dropping",open()&&(armed||moving));
        status();
    }
    function values(){
        $("assetDegrees").textContent=$("assetYaw").value+"°";
        $("assetFactor").textContent=$("assetScale").value+"×";
    }
    function select(row){
        moving=armed=false;selected=row;prior=null;
        if(row){
            replace=isRule(row);preset=row.preset;
            if(replace)$("assetPrefix").value=row.prefix;
        }else preset="";
        update();
    }
    function arm(id){
        if(!open())return;
        if(!replace)select(null);
        preset=id;armed=!replace;moving=false;update();
    }
    function applyRule(){
        try{
            const rule=assetRules.clean({prefix:$("assetPrefix").value,preset,
                yaw:selected?.yaw??0,scale:selected?.scale??1},true);
            const list=layout.substitutions.filter(r=>r!==selected&&r.prefix.toLowerCase()!==rule.prefix.toLowerCase());
            if(list.length>=50)throw Error("A layout can have up to 50 rules.");
            record();layout.substitutions=[...list,rule];select(rule);change();
        }catch(e){say(e.message);}
    }
    function hit(x,y,ground){
        const box=canvas.getBoundingClientRect();
        const own=new Set(placed.values()),base=new Set(active.meshes);
        const result=scene.pick(x-box.left,y-box.top,m=>m.isVisible&&m.isEnabled()&&m.isPickable&&
            (ground?base.has(m):own.has(m)));
        if(!ground)return [...placed].find(([,m])=>m===result?.pickedMesh)?.[0];
        const normal=result?.getNormal(true);
        if(!result?.pickedPoint||!normal||normal.y<.72)return null;
        return result.pickedPoint.asArray().map(round);
    }
    function drop(x,y){
        const at=hit(x,y,true);
        if(!at){say("Choose an upward-facing surface.");return;}
        if(moving&&selected){
            record();selected.at=at;moving=false;
        }else{
            if(!preset||layout.rules.length>=500){say("Use up to 500 placements.");return;}
            const names=new Set([...active.meshes.map(m=>m.name),...layout.rules.map(r=>r.node)]);
            let node;
            do node=labels[preset]+" "+(++serial);while(names.has(node));
            record();selected={node,preset,at,yaw:0,scale:1};layout.rules.push(selected);
        }
        armed=false;change();
    }
    function close(){
        if(!open())return;
        stopDrag(true);
        $("library").hidden=true;
        $("assetToggle").setAttribute("aria-expanded","false");
        document.body.classList.remove("arranging","dropping");
        moving=armed=false;
        engine.resize();
    }
    async function show(){
        if(!current||navigating||film.running())return;
        inspection.close();audit.close();pins.cancel();study.close();presentation.stop();
        mode(orbit);study.collapse();
        $("library").hidden=false;$("assetToggle").setAttribute("aria-expanded","true");
        document.body.classList.add("arranging");
        engine.resize();
        try{await ensure();update();}
        catch{say("Models unavailable. Close and reopen Assets to retry.");}
    }
    function stopDrag(cancel){
        if(!drag)return;
        const {row,id,before}=drag;
        drag=null;
        if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
        if(row&&placed.has(row)){
            if(cancel){row.at=before;position(placed.get(row),row);}
            else if(before.some((v,i)=>v!==row.at[i])){
                const after=row.at;row.at=before;record();row.at=after;save();update();
                shadows?.getShadowMap().resetRefreshCounter();
            }
        }
    }
    function init(){
        $("assetToggle").onclick=()=>open()?close():show();
        $("assetDone").onclick=close;
        $("placeMode").onclick=()=>{replace=false;select(null);};
        $("replaceMode").onclick=()=>{replace=true;select(null);};
        $("assetPrefix").oninput=status;
        $("applyRule").onclick=applyRule;
        $("moveAsset").onclick=()=>{moving=!moving;update();};
        $("assetList").onchange=e=>select(choose(e.target.value));
        $("removeAsset").onclick=()=>{
            if(!selected)return;
            record();
            const list=replace?layout.substitutions:layout.rules;
            list.splice(list.indexOf(selected),1);
            select(null);change();
        };
        $("assetUndo").onclick=()=>{
            if(!history.length)return;
            layout=JSON.parse(history.pop());select(null);change();
        };
        for(const id of ["assetYaw","assetScale"]){
            $(id).oninput=()=>{
                if(!selected)return;
                if(!prior)prior=stored();
                selected.yaw=Number($("assetYaw").value);selected.scale=Number($("assetScale").value);
                if(placed.has(selected))position(placed.get(selected),selected);
                else for(const entry of replaced.values())if(entry.row===selected){
                    entry.mesh.scaling.setAll(selected.scale*entry.fit);
                    entry.mesh.rotation.y=rot(selected.yaw);entry.mesh.computeWorldMatrix(true);
                }
                values();shadows?.getShadowMap().resetRefreshCounter();
            };
            $(id).onchange=()=>{
                if(prior&&prior!==stored()){record(prior);save();update();lighting();}
                prior=null;
            };
        }
        canvas.addEventListener("dragover",e=>{
            if(open()&&armed){e.preventDefault();e.dataTransfer.dropEffect="copy";}
        });
        canvas.addEventListener("drop",e=>{
            e.preventDefault();
            if(open()&&armed&&e.dataTransfer.getData("application/x-maxlink-preset")===preset)drop(e.clientX,e.clientY);
        });
        canvas.addEventListener("pointerdown",e=>{
            if(!open()||replace||!e.isPrimary||e.button!==0||busy)return;
            const row=armed||moving?null:hit(e.clientX,e.clientY,false);
            if(!row&&!armed&&!moving)return;
            e.stopImmediatePropagation();e.preventDefault();canvas.setPointerCapture(e.pointerId);
            if(row)select(row);
            drag={row,before:row?.at,id:e.pointerId,x:e.clientX,y:e.clientY};
        },true);
        canvas.addEventListener("pointermove",e=>{
            if(!drag||e.pointerId!==drag.id)return;
            e.stopImmediatePropagation();
            if(!drag.row||Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<4)return;
            const at=hit(e.clientX,e.clientY,true);
            if(at){
                drag.row.at=at;position(placed.get(drag.row),drag.row);
                shadows?.getShadowMap().resetRefreshCounter();
            }
        },true);
        canvas.addEventListener("pointerup",e=>{
            if(!drag||e.pointerId!==drag.id)return;
            e.stopImmediatePropagation();
            if(!drag.row)drop(e.clientX,e.clientY);
            stopDrag(false);
        },true);
        canvas.addEventListener("pointercancel",()=>stopDrag(true),true);
        document.addEventListener("keydown",e=>{
            if(!open()||e.key!=="Escape")return;
            if(drag)stopDrag(true);
            else if(armed||moving)select(null);
            else close();
        });
        $("importLayout").onclick=()=>$("assetFile").click();
        $("clearLayout").onclick=()=>{record();layout=empty();select(null);change();};
        $("assetFile").onchange=async e=>{
            const file=e.target.files[0],origin=key;e.target.value="";
            if(!file)return;
            try{
                if(file.size>512*1024)throw Error("Choose a layout under 512 KiB.");
                const next=validate(JSON.parse(await file.text()));
                if(key!==origin)return;
                record();layout=next;select(null);change();
            }catch(err){say(err instanceof SyntaxError?"Choose a valid layout JSON file.":err.message);}
        };
        $("exportLayout").onclick=()=>{
            const a=document.createElement("a");
            a.href=URL.createObjectURL(new Blob([JSON.stringify(layout,null,2)],{type:"application/json"}));
            a.download="planting.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
        };
        for(const id of ["vr","walk","present","play","more","reset","next","prev"])
            $(id).addEventListener("click",close,true);
        $("shots").addEventListener("change",close,true);
        window.addEventListener("hashchange",()=>{if(wantsEditor())show();});
    }
    const wantsEditor=()=>new URLSearchParams(location.hash.slice(1)).get("assets")==="1";
    function load(data,first){
        suspended=false;
        if(first){
            key="maxlink:layout:1:"+projectKey(data);
            history.length=0;serial=0;replace=false;prior=null;
            try{layout=validate(JSON.parse(localStorage.getItem(key)||'{"version":1,"rules":[]}'));}
            catch{layout=empty();}
            select(null);
        }
        if(items().length){
            const origin=key;
            ensure().then(()=>{if(origin===key){render();lighting();update();}})
                .catch(()=>say("Could not load saved models."));
        }
        if(first&&wantsEditor()&&!client.presenting())show();
    }
    function suspend(on){
        suspended=on;
        if(on){close();clear();}else render();
    }
    function cast(generator){
        for(const mesh of placed.values())generator.addShadowCaster(mesh,false);
        for(const {mesh} of replaced.values())generator.addShadowCaster(mesh,false);
    }
    return {init,load,close,cast,suspend,render,clear:()=>{stopDrag(true);clear();},dragging:()=>!!drag};
})();
