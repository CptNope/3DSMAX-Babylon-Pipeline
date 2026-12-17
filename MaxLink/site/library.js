"use strict";
const library=(()=>{
    const labels=Object.fromEntries(Object.entries(assetRules.catalog).map(([id,[label]])=>[id,label]));
    const empty=()=>({version:1,rules:[],substitutions:[]});
    const models=new Map(),placed=new Map(),replaced=new Map();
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
    const pending=new Map();
    let surfaces=false,editing=false,surfaceTap=null;
    // Present the mapped finishes first without renumbering saved choices.
    const picks=()=>surfaces?textures.catalog.map((entry,id)=>[id,entry])
        .sort(([a],[b])=>Number(a<8)-Number(b<8)):Object.entries(assetRules.catalog);
    function filter(){
        const terms=$("stockSearch").value.toLowerCase().trim().split(/\s+/),family=$("stockCategory").value;
        let n=0;
        for(const b of $("stock").children){
            b.hidden=!!(family&&b.dataset.family!==family)||!terms.every(t=>b.dataset.tags.includes(t));
            if(!b.hidden)n++;
        }
        $("stockCount").textContent=n+(surfaces?" finish"+(n===1?"":"es"):" model"+(n===1?"":"s"));
        $("stockReset").hidden=n>0;
        $("stock").scrollTop=$("stock").scrollLeft=0;
    }
    function grid(){
        const entries=picks();
        $("stockSearch").value="";
        $("stockSearch").placeholder=surfaces?"Search finishes":"Search models";
        $("stockCategory").replaceChildren(new Option("All types",""),
            ...[...new Set(entries.map(([,entry])=>entry[1]))].map(name=>new Option(name,name)));
        $("stock").replaceChildren(...entries.map(([id,entry])=>{
            const [label,family]=entry,b=document.createElement("button"),name=document.createElement("span");
            b.type="button";name.textContent=label;
            b.dataset.tags=entry.join(" ").toLowerCase();b.dataset.family=family;
            if(surfaces){
                b.dataset.finish=id;b.append(textures.swatch(id));
                b.onclick=()=>{presentation.preview(id);syncSurface();};
            }else{
                b.dataset.preset=id;
                if(assetRules.detailed[id]){
                    const img=new Image();img.alt="";img.draggable=false;img.src="vendor/"+id+".webp";
                    b.append(img);
                }else b.append(thumbnail(models.get(id)[0]));
                b.onclick=()=>arm(id);
                b.ondragstart=e=>{
                    if(replace){e.preventDefault();return;}
                    arm(id);
                    e.dataTransfer.setData("application/x-maxlink-preset",id);e.dataTransfer.effectAllowed="copy";
                };
            }
            b.append(name);
            return b;
        }));
        filter();
    }
    function refreshMatches(){
        if(!surfaces)return;
        const choices=presentation.suggestions(),name=$("material").value,pick=choices.get(name);
        const index=[...choices.keys()].indexOf(name),choice=presentation.finishChoice();
        $("catalogMatch").hidden=!choices.size;
        $("matchNext").hidden=choices.size===1&&!!pick;
        $("matchNext").textContent=(index<0?"Show":(index+1)+"/"+choices.size)+" →";
        $("matchTry").hidden=!pick;
        $("matchName").textContent=pick?.label||choices.size+(choices.size===1?" suggestion":" suggestions");
        $("matchReason").textContent=!pick?"No match here":pick.saved?"Saved match":pick.embedded?"In the export":
            pick.direct?(pick.profile?"V-Ray":"Match")+" · "+(pick.confidence||"Direct"):"Similar finish";
        $("matchInfo").title=pick?.saved?"Your choice on this device":pick?.reason||"";
        const forget=pick?.saved&&(choice<0||choice===pick.id);
        $("matchRemember").hidden=!pick;
        $("matchRemember").disabled=choice<0&&!forget;
        $("matchRemember").textContent=forget?"Forget":pick?.saved?"Update":"Remember";
        $("matchRemember").title=forget?"Remove this saved suggestion":"Suggest this finish across projects on this device";
        const id=choice>=0?choice:pick?.id,fit=presentation.scaleInfo(id);
        $("scaleStatus").hidden=!fit;
        if(fit){
            const dimensions=textures.dimensions(id).map(n=>Number(n.toFixed(3))).join(" × ");
            const issue={missing:"Missing UVs",mixed:"Mixed UV density",collapsed:"Collapsed UVs",skew:"Skewed UVs",
                complex:"Large mesh",range:"Extreme repeat",unsupported:"Dynamic geometry",invalid:"Invalid UVs"};
            $("scaleStatus").dataset.review=String(!fit.scale);
            $("scaleStatus").textContent=fit.scale?(choice<0&&!pick?.embedded?"Suggested":"Auto")+" tile · "+dimensions+" m":
                (issue[fit.state]||"Check UVs")+" · Review in Max";
            $("scaleStatus").title=fit.scale?"UV repeats · "+fit.scale.map(n=>Number(n.toPrecision(4))).join(" × "):
                "Automatic scaling skipped. Inspect map channel 1 before publishing.";
        }
        if(pick){
            const selected=choice===pick.id,embedded=pick.embedded&&choice<0;
            $("matchTry").disabled=selected||embedded;
            $("matchTry").textContent=embedded?"In use":selected?"Applied":"Try";
            $("matchTry").title="Preview "+pick.label+" on "+name;
        }
    }
    function syncSurface(){
        const target=$("surfaceTarget"),choice=presentation.finishChoice(),missing=!target.options.length;
        target.value=$("material").value;
        $("surfaceKeep").checked=$("retain").checked;
        $("surfaceKeep").disabled=target.disabled=missing;
        $("surfaceReset").disabled=missing||choice<0;
        refreshMatches();
        for(const b of $("stock").children){
            const id=Number(b.dataset.finish);
            b.disabled=missing||($("texture").disabled&&id>=5);
            b.setAttribute("aria-pressed",String(id===choice));
        }
        $("surfaceHint").textContent=missing?"No named, opaque materials in this view.":
            $("texture").disabled?"Only paint is available. Textures need UV channel 1.":
            (choice<0?"Original":textures.catalog[choice][0])+" · Tap a surface or select a material above.";
    }
    function switchMode(mode){
        stopDrag(true);
        const was=surfaces;
        editing=mode==="edit";sceneObjects.cancel();
        surfaces=mode==="materials";replace=mode==="replace";
        if(was!==surfaces&&models.size)grid();
        select(null);
    }
    async function populate(){
        const assets=await B.SceneLoader.LoadAssetContainerAsync("./","vendor/library.glb",scene,undefined,".glb");
        for(const id of assetRules.presets){
            if(assetRules.detailed[id])continue;
            const mesh=assets.meshes.find(n=>n.name===id);
            if(!mesh?.geometry)throw Error("Missing starter model.");
            models.set(id,[mesh]);
        }
        grid();
    }
    function fetchModel(id){
        if(models.has(id))return Promise.resolve();
        if(!pending.has(id)){
            const request=B.SceneLoader.LoadAssetContainerAsync("./","vendor/"+id+".glb",scene,undefined,".glb")
                .then(assets=>{
                    const parts=assets.meshes.filter(m=>m.geometry&&m.getTotalVertices());
                    if(!parts.length)throw Error("Missing geometry.");
                    models.set(id,parts);
                }).finally(()=>pending.delete(id));
            pending.set(id,request);
        }
        return pending.get(id);
    }
    async function ensure(){
        if(!loading){
            say("Loading models…");
            loading=populate().catch(err=>{loading=null;models.clear();throw err;});
        }
        await loading;
    }
    function make(row){
        let root;
        for(const src of models.get(row.preset)){
            const mesh=new B.Mesh((root?"Part / ":"Layout / ")+targetName(row),scene);
            src.geometry.applyToMesh(mesh);mesh.material=src.material;
            mesh.receiveShadows=true;mesh.checkCollisions=true;mesh.isPickable=true;
            if(root)mesh.parent=root;else root=mesh;
        }
        return root;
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
        const height=Math.max(...models.get(row.preset).map(m=>m.getBoundingInfo().boundingBox.maximum.y));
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
        const missing=[...new Set(items().map(r=>r.preset).filter(id=>!models.has(id)))];
        if(missing.length){
            const origin=key;
            Promise.all(missing.map(fetchModel)).then(()=>{
                if(key===origin){render();lighting();update();}
            }).catch(()=>say("Download failed. Reopen Assets to retry."));
        }
        const nodes=new Set(active.meshes.map(m=>m.name));
        for(const row of layout.rules){
            if(nodes.has(row.node)||!models.has(row.preset))continue;
            const mesh=make(row);position(mesh,row);placed.set(row,mesh);
        }
        if(layout.substitutions.length){
            for(const target of candidates()){
                const row=assetRules.match(target.name,layout.substitutions);
                if(row&&models.has(row.preset))substitute(target,row);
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
        editLog.store("Edit asset layout",snapshot,stored,prior=>{
            layout=JSON.parse(prior);select(null);change();
        });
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
        if(items().some(r=>pending.has(r.preset)))return say("Loading model…");
        if(replace){
            const prefix=$("assetPrefix").value.trim();
            const n=count(prefix);
            say(!prefix?"Match objects by name, such as Chair.":n+" matching "+(n===1?"object":"objects")+" in this view.");
            $("applyRule").disabled=!prefix||!preset;
        }else if(moving)say("Choose a new spot on a level surface.");
        else if(armed)say("Tap a level surface to place the "+labels[preset].toLowerCase()+".");
        else if(selected)say("Drag the model to move it.");
        else say("Drag a model into the scene. Use Edit to move existing objects.");
    }
    function update(){
        $("replaceFields").hidden=!replace;
        $("placeMode").setAttribute("aria-pressed",String(!replace&&!surfaces&&!editing));
        $("replaceMode").setAttribute("aria-pressed",String(replace));
        $("materialMode").setAttribute("aria-pressed",String(surfaces));
        $("objectMode").setAttribute("aria-pressed",String(editing));
        $("library").classList.toggle("editingObjects",editing);
        $("objectFields").hidden=!editing;
        sceneObjects.refresh();
        $("assetAction").hidden=surfaces||editing;
        $("surfaceFields").hidden=$("surfaceHint").hidden=!surfaces;
        if(editing){document.body.classList.remove("dropping");return;}
        if(surfaces){
            document.body.classList.remove("dropping");
            $("surfaceTarget").replaceChildren(...Array.from($("material").options,o=>new Option(o.text,o.value)));
            syncSurface();
            return;
        }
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
        fetchModel(id).catch(()=>say("Download failed. Choose the model to retry."));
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
        // Allow decor on placed and replacement tables. Exclude the moving object.
        if(ground){
            for(const [row,root] of placed)if(row!==selected)base.add(root);
            for(const {mesh} of replaced.values())base.add(mesh);
        }
        const result=scene.pick(x-box.left,y-box.top,m=>m.isVisible&&m.isEnabled()&&m.isPickable&&
            (ground?base.has(m)||base.has(m.parent):own.has(m)||own.has(m.parent)));
        if(!ground)return [...placed].find(([,m])=>m===result?.pickedMesh||m===result?.pickedMesh?.parent)?.[0];
        const normal=result?.getNormal(true);
        if(!result?.pickedPoint||!normal||normal.y<.72)return null;
        return sceneObjects.snapPoint(result.pickedPoint.asArray().map(round));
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
        if(editor.active()){editor.exit();return;}
        if(!open())return;
        stopDrag(true);
        sceneObjects.cancel();$("library").hidden=true;
        $("assetToggle").setAttribute("aria-expanded","false");
        document.body.classList.remove("arranging","dropping");
        moving=armed=false;
        engine.resize();
    }
    async function show(){
        if(!current||navigating||film.running())return;
        inspection.close();audit.close();pins.cancel();study.close();presentation.stop();
        if(scene.activeCamera===walk){
            // Preserve the interior viewpoint when entering the editor.
            const eye=walk.position.clone(),look=walk.getForwardRay().direction;
            mode(orbit);orbit.setTarget(eye.add(look.scale(2)));orbit.setPosition(eye);
        }else mode(orbit);
        study.collapse();
        $("library").hidden=false;$("assetToggle").setAttribute("aria-expanded","true");
        document.body.classList.add("arranging");
        engine.resize();
        try{
            await ensure();
            if(items().some(r=>!models.has(r.preset)))render();
            update();
        }
        catch{say("Models unavailable. Close and reopen Assets to retry.");}
    }
    async function linkedStock(){
        const hash=location.hash;
        await show();
        if(!open()||hash!==location.hash||editing||replace)return;
        const stock=new URLSearchParams(hash.slice(1)).get("stock");
        if(!stock)return;
        const target=[...$("stock").children].find(b=>(surfaces?b.dataset.finish:b.dataset.preset)===stock);
        if(!target)return;
        $("stockSearch").value=target.textContent;
        filter();
        if(!surfaces)arm(stock);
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
        sceneObjects.init();
        $("objectMode").onclick=()=>switchMode("edit");
        $("placeMode").onclick=()=>switchMode("place");
        $("replaceMode").onclick=()=>switchMode("replace");
        $("materialMode").onclick=()=>switchMode("materials");
        $("stockSearch").oninput=$("stockCategory").onchange=filter;
        $("stockReset").onclick=()=>{$("stockSearch").value=$("stockCategory").value="";filter();};
        $("surfaceTarget").onchange=e=>{presentation.selectMaterial(e.target.value);syncSurface();};
        $("matchTry").onclick=()=>{
            const pick=presentation.suggestions().get($("material").value);
            if(pick){presentation.preview(pick.embedded?-1:pick.id);syncSurface();}
        };
        $("matchRemember").onclick=()=>{
            const ok=presentation.remember();
            syncSurface();
            $("surfaceHint").textContent=!ok?"Could not save to this browser.":
                presentation.suggestions().get($("material").value)?.saved?
                    "Saved as a suggestion across projects on this device.":"Saved suggestion removed.";
        };
        $("matchNext").onclick=()=>{
            const names=[...presentation.suggestions().keys()];
            if(!names.length)return;
            presentation.selectMaterial(names[(names.indexOf($("material").value)+1)%names.length]);
            syncSurface();
        };
        $("surfaceReset").onclick=()=>{presentation.preview(-1);syncSurface();};
        $("surfaceKeep").onchange=e=>{
            $("retain").checked=e.target.checked;
            $("retain").dispatchEvent(new Event("change"));syncSurface();
        };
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
        for(const id of ["assetYaw","assetScale"]){
            $(id).oninput=()=>{
                if(!selected)return;
                if(!prior)prior=stored();
                selected.yaw=sceneObjects.snap("Angle",Number($("assetYaw").value));
                selected.scale=sceneObjects.snap("Scale",Number($("assetScale").value));
                $("assetYaw").value=selected.yaw;$("assetScale").value=selected.scale;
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
            if(!open()||editing||replace||!e.isPrimary||e.button!==0||busy)return;
            if(surfaces){surfaceTap={id:e.pointerId,x:e.clientX,y:e.clientY};return;}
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
            if(surfaceTap?.id===e.pointerId){
                const {x,y}=surfaceTap;surfaceTap=null;
                if(!open()||!surfaces||Math.hypot(x-e.clientX,y-e.clientY)>5)return;
                const rect=canvas.getBoundingClientRect(),pick=scene.pick(x-rect.left,y-rect.top);
                const name=presentation.materialName(pick?.pickedMesh?.material);
                if(name){
                    if(name!==$("material").value)presentation.selectMaterial(name);
                    syncSurface();
                }else $("surfaceHint").textContent="Choose a named, opaque scene material from the list.";
                return;
            }
            if(!drag||e.pointerId!==drag.id)return;
            e.stopImmediatePropagation();
            if(!drag.row)drop(e.clientX,e.clientY);
            stopDrag(false);
        },true);
        canvas.addEventListener("pointercancel",()=>stopDrag(true),true);
        document.addEventListener("keydown",e=>{
            if(!open()||e.key!=="Escape"||document.querySelector("dialog[open]:not(.dockedTimeline)"))return;
            if(drag)stopDrag(true);
            else if(armed||moving)select(null);
            else if(!editor.active())close();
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
        window.addEventListener("hashchange",()=>{if(wantsEditor()){switchMode(editorMode());linkedStock();}});
    }
    const editorMode=()=>new URLSearchParams(location.hash.slice(1)).get("assets");
    const wantsEditor=()=>["1","materials","edit"].includes(editorMode());
    function load(data,first){
        suspended=false;
        sceneObjects.bind(data);
        if(first){
            key="maxlink:layout:1:"+projectKey(data);
            serial=0;replace=false;prior=null;
            try{layout=validate(JSON.parse(localStorage.getItem(key)||'{"version":1,"rules":[]}'));}
            catch{layout=empty();}
            select(null);
        }
        if(items().length){
            const origin=key;
            ensure().then(()=>{if(origin===key){render();lighting();update();}})
                .catch(()=>say("Could not load saved models."));
        }
        if(first&&wantsEditor()&&!client.presenting()){switchMode(editorMode());linkedStock();}
        else if(open())update();
    }
    function suspend(on){
        suspended=on;
        if(on){close();clear();sceneObjects.suspend(true);}
        else{sceneObjects.suspend(false);render();}
    }
    function cast(generator){
        for(const mesh of placed.values())generator.addShadowCaster(mesh,true);
        for(const {mesh} of replaced.values())generator.addShadowCaster(mesh,true);
    }
    async function prepare(data){
        const result=validate(data);
        const ids=new Set([...result.rules,...result.substitutions].map(row=>row.preset));
        if(ids.size){await ensure();await Promise.all([...ids].map(fetchModel));}
        return result;
    }
    function restore(data){
        layout=structuredClone(data);
        selected=null;armed=moving=false;preset="";prior=null;
        render();save();
    }
    // Placement meshes can be rebuilt by the shelf. Resolve them by their layout
    // name on each edit, without retaining stale Babylon objects in undo history.
    function placements(){
        return [...placed].map(([row,mesh])=>({name:"@place/"+row.node,label:row.node,
            placement:row,root:mesh,pieces:[mesh,...mesh.getChildMeshes()].map(source=>({source})),
            overlays:[],whole:[],parts:[],size:mesh.getBoundingInfo().boundingBox.extendSize.scale(2)}));
    }
    function recompose(fn){
        if(!layout.substitutions.length){fn();return;}
        clear();fn();render();
    }
    return {init,load,close,cast,suspend,render,show,switchMode,recompose,refresh:update,prepare,restore,placements,position,snapshot:()=>JSON.parse(stored()),refreshMatches,clear:()=>{stopDrag(true);clear();},dragging:()=>!!drag};
})();
