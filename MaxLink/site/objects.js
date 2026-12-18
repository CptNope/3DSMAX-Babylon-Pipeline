"use strict";
// A revision-local draft. Whole nodes keep their geometry and instancing.
// Blueprint also supplies disjoint vertex spans in its world-space furniture batches.
const sceneObjects=(()=>{
    let originals=[],rows=[],sources=new Map(),edits=new Map(),selected,move=false,tap,key;
    const extras=new Map(),hidden=new Map(),masked=new Set();
    const handles={};
    let tool="translate",anchor,drag=null,preview,slot="all",serial=0;
    const activeTab=()=>!$("library").hidden&&!$("objectFields").hidden;
    const say=text=>$("objectHint").textContent=text;
    const entry=row=>row.placement??edits.get(row.name)??{at:row.base.asArray(),yaw:0,scale:1};
    const round=v=>Number(v.toFixed(3));
    const picks=new Set(),snapIds=["Grid","Angle","Scale"];
    let sets=new Map(),layers=new Map(),multi=false,visibleRows=[],movingGroup=null,groupMarkers=[],previewPlan=null;
    const visibleRowsOnly=()=>rows.filter(r=>!edits.get(r.name)?.deleted);
    const allRows=()=>visibleRowsOnly().concat(library.placements());
    const members=()=>allRows().filter(r=>picks.has(r.name));
    function reselect(){
        const available=new Map(allRows().map(r=>[r.name,r]));
        for(const name of picks)if(!available.has(name))picks.delete(name);
        selected=available.get(picks.has(selected?.name)?selected.name:[...picks].at(-1));
    }
    function choose(names,add=false,frame=false){
        if(editor.active()&&!activeTab())library.switchMode("edit");
        if(editor.active())film.pauseDock();
        detach();move=false;slot="all";
        if(!add)picks.clear();
        const remove=add&&names.every(n=>picks.has(n));
        for(const name of names)remove?picks.delete(name):picks.add(name);
        selected=null;reselect();update();
        if(frame&&selected)focus();
        if(frame&&selected&&editor.active())editor.panel("properties");
    }
    function snap(type,value){
        const step=Number($("snap"+type).value);
        const n=step?round(Math.sign(value)*Math.round(Math.abs(value)/step+1e-9)*step):value;
        return type==="Scale"?Math.min(5,Math.max(.1,n)):n;
    }
    const snapPoint=at=>at.map((v,i)=>i===1?v:snap("Grid",v));
    const preferences=()=>({sets:[...sets],snap:snapIds.map(t=>$("snap"+t).value)});
    function savePreferences(){
        const labels=preferences().snap.map((v,i)=>Number(v)?[round(v*100)+" cm",v+"°",round(v*100)+"%"][i]:"").filter(Boolean);
        $("snapSummary").textContent=labels.join(" · ")||"Off";
        try{localStorage.setItem(key+":tools",JSON.stringify(preferences()));}catch{}
    }
    function restorePreferences(data){
        sets=new Map(data.sets);
        snapIds.forEach((t,i)=>$("snap"+t).value=data.snap[i]);
        savePreferences();
    }
    function folder(row){
        if(row.placement)return "Placed assets";
        if(row.copyOf)return "Copies";
        const m=row.pieces[0].source;
        if(current.showcase==="blueprint"){
            const room=row.name.split(" ")[0];
            return ({Living:"Living room",Family:"Family room",Main:"Main suite",Yard:"Garden",Dining:"Dining room",
                Bedroom:row.name.split(" ").slice(0,2).join(" "),Guest:"Guest room",Light:"Lighting"})[room]||room;
        }
        const parent=m.parent?.name;
        return layers.get(m)||(parent&&parent!=="__root__"?parent:"Scene");
    }
    function tree(){
        if(!activeTab()&&!editor.active())return;
        const host=$("tree"),scroll=host.scrollTop;
        const expanded=new Set([...host.querySelectorAll("details[open]")].map(el=>el.dataset.key));
        const query=$("treeSearch").value.toLowerCase().trim();
        const groups=new Map(),all=allRows(),lookup=new Map(all.map(r=>[r.name,r]));
        visibleRows=[];
        for(const r of all){
            const group=folder(r);
            if(![group,r.label||r.name].join(" ").toLowerCase().includes(query))continue;
            visibleRows.push(r);
            if(!groups.has(group))groups.set(group,[]);
            groups.get(group).push(r);
        }
        host.replaceChildren();
        const tag=(name,text)=>{const el=document.createElement(name);if(text)el.textContent=text;return el;};
        function branch(title,list,saved=false){
            if(!list.length&&!saved)return;
            const names=list.map(r=>r.name),chosen=names.filter(n=>picks.has(n)).length;
            const node=tag("details"),head=tag("summary"),box=tag("input");
            node.dataset.key=(saved?"set/":"folder/")+title;
            node.open=expanded.has(node.dataset.key)||!!query;
            box.type="checkbox";box.checked=!!list.length&&chosen===list.length;
            box.indeterminate=chosen>0&&!box.checked;box.disabled=!list.length;
            box.setAttribute("aria-label","Select "+title);
            box.onchange=()=>choose(names,true);
            head.append(box,tag("b",title),tag("span",String(list.length)));
            if(saved){
                const del=tag("button","×");
                del.setAttribute("aria-label","Forget set "+title);
                del.onclick=e=>{e.preventDefault();recordSet("Remove selection set");sets.delete(title);savePreferences();tree();};
                head.append(del);
            }
            node.append(head);host.append(node);
            function expand(){
                if(!node.open||node.children.length>1)return;
                for(const row of list){
                    const line=tag("div"),check=tag("input"),name=row.label||row.name;
                    const button=tag("button",name);
                    line.className="treeRow";check.type="checkbox";check.checked=picks.has(row.name);
                    check.setAttribute("aria-label","Select "+name);check.onchange=()=>choose([row.name],true);
                    button.title=name;button.onclick=e=>choose([row.name],multi||e.shiftKey||e.ctrlKey||e.metaKey,true);
                    line.append(check,button);node.append(line);
                }
            }
            node.ontoggle=expand;expand();
        }
        if(!query)for(const [name,ids] of sets)branch(name,ids.map(id=>lookup.get(id)).filter(Boolean),true);
        for(const [label,list] of [...groups].sort(([a],[b])=>a.localeCompare(b)))branch(label,list);
        if(!host.children.length)host.append(tag("p","No matching objects."));
        host.scrollTop=scroll;
        $("treeCount").textContent=visibleRows.length+" objects";
        const removed=originals.filter(r=>edits.get(r.name)?.deleted);
        $("removed").hidden=!removed.length;$("removedCount").textContent=removed.length;
        $("removedList").replaceChildren(...removed.map(r=>{
            const line=tag("div"),button=tag("button","Restore");
            line.className="treeRow";button.setAttribute("aria-label","Restore "+r.name);
            button.onclick=()=>{
                const next=new Map(edits),value={...next.get(r.name)};
                delete value.deleted;next.set(r.name,value);
                change(next,false,null,"Restore "+r.name);choose([r.name]);
            };
            line.append(tag("span",r.name),button);return line;
        }));
        $("treeAll").disabled=!visibleRows.length;
        $("selectionCount").textContent=picks.size+" selected";
        $("clearPick").disabled=!picks.size;
        $("saveSet").disabled=!picks.size||!$("setName").value.trim();
    }
    function recordSet(label){
        editLog.store(label,new Map(sets),()=>new Map(sets),state=>{sets=new Map(state);savePreferences();tree();});
    }
    function initTree(){
        $("treeSearch").oninput=$("setName").oninput=tree;
        $("treeAll").onclick=()=>choose(visibleRows.map(r=>r.name));
        $("clearPick").onclick=()=>choose([]);
        $("multiPick").onclick=()=>{
            multi=!multi;$("multiPick").setAttribute("aria-pressed",String(multi));
        };
        $("saveSet").onclick=()=>{
            const label=$("setName").value.trim();
            if(!sets.has(label)&&sets.size>=50)return say("Remove a saved set before adding another.");
            recordSet("Save selection set");sets.set(label,[...picks]);$("setName").value=$("treeSearch").value="";
            savePreferences();tree();
        };
        for(const t of snapIds)$("snap"+t).onchange=savePreferences;
    }
    function register(name,nodes,parts=[]){
        let low=new V(Infinity,Infinity,Infinity),high=low.negate();
        const include=p=>{low=V.Minimize(low,p);high=V.Maximize(high,p);};
        const whole=nodes.map(mesh=>{
            const world=mesh.computeWorldMatrix(true).clone(),box=mesh.getBoundingInfo().boundingBox;
            include(box.minimumWorld);include(box.maximumWorld);
            return {mesh,world,position:mesh.position.clone(),scale:mesh.scaling.clone(),
                rotation:mesh.rotationQuaternion?.clone(),angles:mesh.rotation.clone()};
        });
        for(const [mesh,start,end] of parts){
            if(!sources.has(mesh))sources.set(mesh,{
                indices:mesh.getIndices(true,true),positions:new Float32Array(mesh.getVerticesData("position")),
                normals:new Float32Array(mesh.getVerticesData("normal"))});
            const data=sources.get(mesh);
            for(let i=start;i<end;i++)include(V.FromArray(data.positions,i*3));
        }
        const base=low.add(high).scale(.5);base.y=low.y;
        const pieces=whole.map(o=>({source:o.mesh,world:o.world}));
        for(const [source,start,end] of parts)pieces.push({source,start,end,world:B.Matrix.IdentityReadOnly});
        rows.push({name,whole,parts,base,size:high.subtract(low),pieces});
    }
    function bind(data){
        release();sources.clear();rows=[];serial=0;slot="all";edits.clear();editLog.clear();tap=null;selected=null;move=false;
        const meshes=active.meshes.filter(m=>m.getTotalVertices());
        if(data.showcase==="blueprint"&&data.objects){
            const props=meshes.filter(m=>m.name==="Prop"),byName=new Map(meshes.map(m=>[m.name,m]));
            for(const item of data.objects)register(item.label,item.props.map(i=>props[i]),
                item.parts.map(([key,a,b])=>[byName.get("Furniture "+key),a,b]));
        }else if(!active.animationGroups?.length){
            const names=new Map();
            for(const m of meshes)names.set(m.name,names.has(m.name)?null:m);
            for(const [name,m] of names){
                if(!name||!m||m.skeleton||m.morphTargetManager||m.hasThinInstances||m.getChildren().length||
                    !assetRules.match(name,[{prefix:name}])||/^(Swing |Steps |Shell |Fence |Trunks|Canopy)/i.test(name))continue;
                register(name,[m]);
            }
        }
        rows.sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
        key="maxlink:objects:1:"+projectKey(data)+":"+data.hash;
        originals=rows.slice();
        picks.clear();layers=audit.layerMap();multi=false;
        $("multiPick").setAttribute("aria-pressed","false");
        $("treeSearch").value=$("setName").value="";
        const defaults={sets:[],snap:["0","0","0"]};
        try{restorePreferences(JSON.parse(localStorage.getItem(key+":tools"))||defaults);}
        catch{restorePreferences(defaults);}
        const saved=readDraft();
        for(const [name,e] of saved){
            if(typeof name!=="string"||name.length>300||!e||!Array.isArray(e.at)||e.at.length!==3||
                !e.at.every(x=>Number.isFinite(x)&&Math.abs(x)<1e6)||
                ![e.yaw,e.pitch??0,e.roll??0].every(x=>Number.isFinite(x)&&Math.abs(x)<=180)||
                !Number.isFinite(e.scale)||e.scale<.1||e.scale>5)continue;
            const source=originals.find(r=>r.name===(e.copyOf??name));
            if(!source||e.deleted&&e.copyOf||e.copyOf&&(originals.some(r=>r.name===name)||++serial>100))continue;
            const finishes={};
            source.pieces.forEach((_,i)=>{
                const id=e.finishes?.[i];
                if(Number.isInteger(id)&&textures.catalog[id])finishes[i]=id;
            });
            edits.set(name,{...e,finishes});
        }
        list();
        $("objectStore").textContent="Saved in this browser for this revision. Baked lighting stays in place.";
        suspend(false);update();
    }
    function readDraft(){
        try{return new Map(JSON.parse(localStorage.getItem(key)||"[]"));}catch{return new Map();}
    }
    function list(){
        rows=originals.slice();
        for(const [name,e] of edits)if(e.copyOf){
            const source=originals.find(r=>r.name===e.copyOf);
            rows.push({...source,name,copyOf:source.name,whole:[],parts:[]});
        }
        selected=rows.find(r=>r.name===selected?.name);
        $("objectList").replaceChildren(new Option("Choose an object ("+rows.length+")",""),
            ...rows.flatMap((row,i)=>edits.get(row.name)?.deleted?[]:[new Option(row.name,i)]));
    }
    const radians=degrees=>(degrees||0)*Math.PI/180;
    const rotation=e=>B.Quaternion.RotationYawPitchRoll(radians(e?.yaw),radians(e?.pitch),radians(e?.roll));
    function place(mesh,world,transform){
        let local=world.multiply(transform);
        if(mesh.parent)local=local.multiply(mesh.parent.computeWorldMatrix(true).clone().invert());
        mesh.rotationQuaternion??=B.Quaternion.Identity();
        local.decompose(mesh.scaling,mesh.rotationQuaternion,mesh.position);
        mesh.computeWorldMatrix(true);
    }
    // Extract only the requested piece. Shared finishes and vertex buffers on
    // unrelated furniture stay untouched. Props can share the original geometry.
    function isolate(row,part,i,id){
        const {source,start,end}=part;
        const mesh=new B.Mesh("Edit / "+row.name+" / "+i,scene);
        if(start===undefined){
            (source.sourceMesh||source).geometry.applyToMesh(mesh);
        }else{
            const data=sources.get(source);
            for(const kind of source.getVerticesDataKinds()){
                const stride=source.getVertexBuffer(kind).getSize();
                const values=kind==="position"?data.positions:kind==="normal"?data.normals:source.getVerticesData(kind);
                mesh.setVerticesData(kind,values.slice(start*stride,end*stride),false,stride);
            }
            mesh.setIndices(data.indices.filter(j=>j>=start&&j<end).map(j=>j-start));
        }
        mesh.receiveShadows=true;
        let material;
        if(id!==undefined){
            const [label,,,tint]=textures.catalog[id];
            material=new B.PBRMaterial(row.name+" / "+label,scene);
            material.metallic=0;material.roughness=.72;
            if(id<5)material.albedoColor=B.Color3.FromHexString(tint).toLinearSpace();
            else{
                mesh.setPreTransformMatrix(part.world);
                textures.apply(textures.capture(material,true,[mesh]),id);
                mesh.setPreTransformMatrix(B.Matrix.Identity());
            }
        }
        const info={row,part,i,material};
        extras.set(mesh,info);
        row.overlays.push(mesh);
    }
    function hide(mesh){
        hidden.set(mesh,{visible:mesh.isVisible,collisions:mesh.checkCollisions});
        mesh.isVisible=false;mesh.checkCollisions=false;
    }
    function syncExtras(){
        const concept=document.body.classList.contains("concept");
        for(const [mesh,{part:{source},material}] of extras){
            const original=hidden.get(source);
            mesh.isVisible=source.isEnabled()&&(original?.visible??source.isVisible);
            mesh.checkCollisions=mesh.isVisible&&(original?.collisions??source.checkCollisions);
            mesh.material=concept||!material?source.material:material;
            mesh.useVertexColors=!material&&source.useVertexColors;
        }
    }
    function clearExtras(){
        for(const [mesh,state] of hidden){
            mesh.isVisible=state.visible;mesh.checkCollisions=state.collisions;
        }
        hidden.clear();
        for(const mesh of masked)mesh.setIndices(sources.get(mesh).indices);
        masked.clear();
        for(const [mesh,{material}] of extras){
            shadows?.removeShadowCaster(mesh,false);
            mesh.dispose();material?.dispose();
        }
        extras.clear();
        for(const row of rows)row.overlays=[];
    }
    function rebuildExtras(){
        clearExtras();
        const omit=new Map();
        for(const row of rows){
            const e=edits.get(row.name);
            if(!e)continue;
            row.pieces.forEach((part,i)=>{
                const id=e.finishes?.[i];
                if(!e.deleted&&!e.copyOf&&id===undefined)return;
                if(!e.deleted)isolate(row,part,i,id);
                if(e.copyOf)return;
                const {source,start,end}=part;
                if(start===undefined)hide(source);
                else{
                    if(!omit.has(source))omit.set(source,new Uint8Array(source.getTotalVertices()));
                    omit.get(source).fill(1,start,end);
                }
            });
            if(row.overlays.length)apply(row,e,true);
        }
        for(const [mesh,skip] of omit){
            const remaining=sources.get(mesh).indices.filter(j=>!skip[j]);
            if(!remaining.length)hide(mesh);
            else{masked.add(mesh);mesh.setIndices(remaining);}
        }
        syncExtras();
        if(shadows)cast(shadows);
        shadows?.getShadowMap().resetRefreshCounter();
    }
    function cast(generator){
        for(const mesh of extras.keys())generator.addShadowCaster(mesh,false);
    }
    function showLayers(show){
        clearExtras();show();rebuildExtras();
    }
    function release(){
        detach();clearExtras();
    }
    function apply(row,e,overlaysOnly=false,buffers){
        if(row.placement){library.position(row.root,e||row.placement);return;}
        const pos=V.FromArray(e?.at??row.base.asArray()),k=e?.scale??1;
        const turn=B.Matrix.Compose(V.One(),rotation(e),V.Zero());
        const transform=B.Matrix.Translation(...row.base.negate().asArray()).multiply(B.Matrix.Scaling(k,k,k))
            .multiply(turn).multiply(B.Matrix.Translation(...pos.asArray()));
        for(const m of row.overlays||[])place(m,extras.get(m).part.world,transform);
        if(overlaysOnly)return;
        for(const original of row.whole){
            const m=original.mesh;
            if(!e){
                m.position.copyFrom(original.position);m.scaling.copyFrom(original.scale);
                m.rotationQuaternion=original.rotation?.clone()??null;m.rotation.copyFrom(original.angles);
                m.computeWorldMatrix(true);
            }else place(m,original.world,transform);
        }
        for(const [mesh,start,end] of row.parts){
            const data=sources.get(mesh);
            // Always start from the original span, preserving neighbouring objects.
            if(!buffers.has(mesh))buffers.set(mesh,[mesh.getVerticesData("position",false,true),mesh.getVerticesData("normal",false,true)]);
            const [p,n]=buffers.get(mesh);
            const v=V.Zero();
            for(let j=3*start;j<3*end;j+=3){
                V.TransformCoordinatesFromFloatsToRef(data.positions[j],data.positions[j+1],data.positions[j+2],transform,v);
                v.toArray(p,j);
                V.TransformNormalFromFloatsToRef(data.normals[j],data.normals[j+1],data.normals[j+2],turn,v);
                v.toArray(n,j);
            }
        }
    }
    // Blueprint batches geometry by material. Upload each affected buffer once
    // per gesture update even when dozens of selected objects share it.
    function applyGroup(group,state){
        const buffers=new Map();
        for(const row of group)apply(row,state(row),false,buffers);
        for(const [mesh,[p,n]] of buffers){
            mesh.setVerticesData("position",p,false,3);mesh.setVerticesData("normal",n,false,3);
            mesh.refreshBoundingInfo();mesh.computeWorldMatrix(true);
            for(const sub of mesh.subMeshes)sub._lastColliderWorldVertices=null;
        }
        shadows?.getShadowMap().resetRefreshCounter();
    }
    function suspend(on){
        if(on)release();
        applyGroup(originals.filter(r=>edits.has(r.name)),r=>on?null:edits.get(r.name));
        if(!on)rebuildExtras();
    }
    function syncFields(e){
        $("objectYaw").value=e.yaw;$("objectScale").value=e.scale;
        $("objectDegrees").textContent=e.yaw+"°";$("objectFactor").textContent=e.scale+"×";
        $("objectPitch").value=e.pitch??0;$("objectRoll").value=e.roll??0;
        e.at.forEach((v,i)=>$("object"+"XYZ"[i]).value=round(v));
    }
    function surfaces(){
        const indices=selected.pieces.map((_,i)=>i);
        return slot==="all"?indices:[Number(slot)];
    }
    function finishFields(){
        const e=entry(selected),parts=selected.pieces;
        const names=parts.map(({source},i)=>{
            const label=source.name.startsWith("Furniture ")?source.name.slice(10):source.material?.name;
            return (i+1)+" · "+(label||"Surface");
        });
        $("objectPart").replaceChildren(new Option("Entire object","all"),...names.map((n,i)=>new Option(n,i)));
        if(!names[slot])slot="all";
        $("objectPart").value=slot;
        const group=members();
        $("objectPart").disabled=group.length>1;
        const targets=surfaces();
        const uv=group.length>1?group.every(r=>r.pieces.every(p=>p.source.isVerticesDataPresent("uv"))):targets.every(i=>parts[i].source.isVerticesDataPresent("uv"));
        const values=new Set(group.flatMap(r=>(group.length>1?r.pieces.map((_,i)=>i):targets).map(i=>entry(r).finishes?.[i]??-1)));
        const id=values.size===1?[...values][0]:-2;
        const select=$("objectFinish");
        select.replaceChildren(new Option("Use scene finish","-1"));
        if(id===-2){const mixed=new Option("Mixed finishes","-2");mixed.disabled=true;select.add(mixed);}
        textures.catalog.forEach(([name],i)=>{
            const o=new Option(name,i);o.disabled=i>=5&&!uv;select.add(o);
        });
        select.value=String(id);
        $("objectChip").replaceChildren(...(id<0?[]:[textures.swatch(id)]));
        $("objectChip").hidden=id<0;
    }
    function update(){
        reselect();tree();
        const group=members(),placed=group.filter(r=>r.placement).length;
        groupMarkers=group.filter(r=>r.name!==selected?.name).map(row=>({row,el:document.createElement("span")}));
        $("groupMarkers").replaceChildren(...groupMarkers.map(item=>item.el));
        $("objectList").value=selected&&!selected.placement?String(rows.indexOf(selected)):"";
        $("objectControls").hidden=!selected;
        $("editorFrame").disabled=!selected;
        $("selectionDetails").hidden=!selected||!editor.active();
        if(selected){
            const e=entry(selected);
            $("activeName").textContent=group.length>1?group.length+" objects":selected.label||selected.name;
            $("activeBounds").textContent=group.length>1?"Pivot · "+(selected.label||selected.name):
                selected.size.asArray().map(v=>(v*e.scale).toFixed(2)).join(" × ")+" m";
        }
        $("objectClear").disabled=!edits.size;
        $("objectMove").setAttribute("aria-pressed",String(move));
        $("objectMove").textContent=move?"Cancel":"Place on";
        $("objectDelete").disabled=!group.length;
        $("objectReset").hidden=!!placed||group.some(r=>r.copyOf);
        $("pieceFinish").hidden=!!placed;
        $("objectPitch").disabled=$("objectRoll").disabled=!!placed;
        $("objectCopy").disabled=rows.length-originals.length+group.length-placed>100||library.placements().length+placed>500;
        for(const t of ["translate","rotate","scale"])$(t+"Handle").setAttribute("aria-pressed",String(tool===t&&!move));
        attach();
        if(!selected)return say(rows.length||library.placements().length?"Tap an object or choose one below.":"No separate editable objects in this export.");
        $("objectReset").disabled=!group.some(r=>edits.has(r.name));
        syncFields(entry(selected));if(!placed)finishFields();
        say(move?"Tap a level surface to place the base.":group.length>1?"Pivot · "+(selected.label||selected.name):document.body.classList.contains("concept")?
            "Switch to Materials or HDR to see finishes.":tool==="rotate"?"Drag a ring to rotate around the base.":
            tool==="scale"?"Drag any handle to resize proportionally.":"Drag an arrow or plane to move.");
    }
    function change(next,undo=false,layout,label="Transform selection"){
        if(!undo){
            const read=()=>({edits,names:[...picks],layout:layout?library.snapshot():null});
            editLog.store(label,read(),read,prior=>{
                change(prior.edits,true,prior.layout);
                choose(prior.names);
            });
        }
        visual.invalidate();
        let rebuild=false;
        for(const [name,value] of edits){
            const other=next.get(name);
            if(value.deleted!==other?.deleted||value.copyOf!==other?.copyOf||value.finishes!==other?.finishes)rebuild=true;
        }
        for(const [name,value] of next)if(!edits.has(name)&&(value.deleted||value.copyOf||value.finishes))rebuild=true;
        applyGroup(rows.filter(r=>edits.get(r.name)!==next.get(r.name)),r=>next.get(r.name));
        edits=next;move=false;
        if(layout){library.restore(layout);lighting();}
        if(rebuild){
            list();library.recompose(rebuildExtras);inspection.loaded();lighting();
        }
        try{if(edits.size)localStorage.setItem(key,JSON.stringify([...edits]));else localStorage.removeItem(key);}
        catch{$("objectStore").textContent="Storage unavailable. Changes last until reload.";}
        update();
    }
    function groupPose(fields,surface=false){
        const current=entry(selected),goal={...current,...fields};
        if(fields.at)goal.at=fields.at.map((v,i)=>Math.abs(v-current.at[i])<.00051?current.at[i]:surface&&i===1?v:snap("Grid",v));
        for(const axis of ["yaw","pitch","roll"])if(axis in fields)
            goal[axis]=snap("Angle",fields[axis]);
        if("scale" in fields)goal.scale=snap("Scale",fields.scale);
        const group=movingGroup||members();
        const delta=rotation(goal).multiply(rotation(current).conjugate());
        const turn=B.Matrix.Compose(V.One(),delta,V.Zero()),pivot=V.FromArray(current.at);
        const scale=goal.scale/current.scale;
        const plans=new Map();
        for(const row of group){
            const source=entry(row);
            if(row.name===selected.name){plans.set(row.name,goal);continue;}
            const out={...source};
            const offset=V.FromArray(source.at).subtract(pivot).scale(scale);
            out.at=V.TransformNormal(offset,turn).add(V.FromArray(goal.at)).asArray();
            out.scale=source.scale*scale;
            if(out.scale<.099999||out.scale>5.000001)return null;
            out.scale=Math.min(5,Math.max(.1,out.scale));
            if(["yaw","pitch","roll"].some(k=>k in fields)){
                const angles=delta.multiply(rotation(source)).toEulerAngles();
                const degrees=n=>round(n*180/Math.PI);
                out.pitch=degrees(angles.x);out.yaw=degrees(angles.y);out.roll=degrees(angles.z);
                if(row.placement)out.yaw=((source.yaw+goal.yaw-current.yaw+540)%360+360)%360-180;
            }
            plans.set(row.name,out);
        }
        return plans;
    }
    function transform(fields,surface=false){
        const plan=groupPose(fields,surface);
        if(!plan){update();say("Scale would take an object outside 0.1× to 5×.");return;}
        const next=new Map(edits);
        let layout;
        for(const row of members()){
            const e=plan.get(row.name);
            if(row.placement){
                layout??=library.snapshot();
                Object.assign(layout.rules.find(r=>r.node===row.label),{at:e.at,yaw:e.yaw,scale:e.scale});
            }else next.set(row.name,e);
        }
        change(next,false,layout);
    }
    function duplicate(){
        const group=members(),next=new Map(edits),names=[];
        const span=group.map(r=>({x:entry(r).at[0],radius:r.size.x*entry(r).scale/2}));
        const dx=Math.max(.25,Math.max(...span.map(s=>s.x+s.radius))-Math.min(...span.map(s=>s.x-s.radius))+.12);
        let layout;
        for(const row of group){
            const e=entry(row),at=e.at.slice();at[0]+=dx;
            if(row.placement){
                layout??=library.snapshot();
                let node;
                do node=row.label.slice(0,100)+" · Copy "+(++serial);
                while(layout.rules.some(r=>r.node===node)||active.meshes.some(m=>m.name===node));
                layout.rules.push({...row.placement,node,at});names.push("@place/"+node);
            }else{
                const copyOf=row.copyOf||row.name;
                let name;
                do name=copyOf+" · Copy "+(++serial);while(rows.some(r=>r.name===name));
                next.set(name,{...e,at,copyOf});names.push(name);
            }
        }
        change(next,false,layout,"Duplicate selection");choose(names,false,true);
    }
    function applyFinish(id){
        const next=new Map(edits);
        for(const r of members()){
            const e=entry(r),finishes={...e.finishes};
            for(const i of r.pieces.keys())if(slot==="all"||i===Number(slot)){
                if(id<0)delete finishes[i];else finishes[i]=id;
            }
            next.set(r.name,{...e,finishes});
        }
        change(next,false,null,"Change finish");
    }
    function remove(){
        const group=members();
        if(!group.length)return;
        const next=new Map(edits);
        let layout;
        for(const row of group){
            if(row.placement){
                layout??=library.snapshot();
                layout.rules=layout.rules.filter(r=>r.node!==row.label);
            }else if(row.copyOf)next.delete(row.name);
            else next.set(row.name,{...entry(row),deleted:true});
        }
        change(next,false,layout,"Delete "+(group.length>1?group.length+" objects":group[0].label||group[0].name));
        choose([]);
    }
    // The proxy sits at the shared floor pivot. Babylon handles ray/plane
    // intersections while each gesture commits a single reversible draft edit.
    function detach(){
        previewPlan=null;
        if(drag){applyGroup(movingGroup,entry);movingGroup=drag=preview=null;}
        for(const g of Object.values(handles))if(g.attachedMesh)g.attachedMesh=null;
    }
    function attach(){
        detach();
        if(!activeTab()||!selected||move)return;
        if(!anchor){
            anchor=new B.Mesh("Object handles",scene);
            anchor.isPickable=false;anchor.rotationQuaternion=B.Quaternion.Identity();
        }
        const e=entry(selected);
        anchor.position.copyFromFloats(...e.at);
        anchor.rotationQuaternion.copyFrom(tool==="translate"?B.Quaternion.Identity():rotation(e));
        anchor.scaling.setAll(tool==="scale"?e.scale:1);
        anchor.computeWorldMatrix(true);
        if(!handles[tool]){
            const g=handles[tool]=tool==="translate"?new B.PositionGizmo(undefined,2):
                tool==="rotate"?new B.RotationGizmo(undefined,64,false,2):new B.ScaleGizmo(undefined,2);
            // Keep a usable hit area when the asset sheet narrows a phone viewport.
            const factor=Math.min(2,Math.max(1,540/canvas.clientHeight));
            g.scaleRatio=(tool==="rotate"?1.32:.94)*factor;
            if(tool==="translate")g.planarGizmoEnabled=true;
            if(tool==="scale")for(const axis of [g.xGizmo,g.yGizmo,g.zGizmo])axis.uniformScaling=true;
            g.onDragStartObservable.add(()=>{tap=null;drag=selected;movingGroup=members();preview=null;});
            g.onDragObservable.add(()=>{
                if(!drag)return;
                const degrees=n=>Math.round(n*180/Math.PI);
                const angles=anchor.rotationQuaternion.toEulerAngles();
                const patch=tool==="translate"?{at:anchor.position.asArray().map(round)}:
                    tool==="scale"?{scale:Math.min(5,Math.max(.1,round(anchor.scaling.x)))}:
                    {pitch:degrees(angles.x),yaw:degrees(angles.y),roll:degrees(angles.z)};
                if(tool==="rotate"&&movingGroup.some(r=>r.placement)){delete patch.pitch;delete patch.roll;}
                const plan=groupPose(patch);
                if(!plan)return;
                preview=patch;previewPlan=plan;
                applyGroup(movingGroup,r=>plan.get(r.name));
                syncFields(plan.get(drag.name));
            });
            g.onDragEndObservable.add(()=>{
                if(!drag)return;
                drag=movingGroup=previewPlan=null;
                const result=preview;preview=null;
                if(result)transform(result);else update();
            });
        }
        if(tool==="rotate"){
            const full=!members().some(r=>r.placement);
            handles[tool].xGizmo.isEnabled=handles[tool].zGizmo.isEnabled=full;
        }
        handles[tool].attachedMesh=anchor;
    }
    function pick(x,y,add){
        const box=canvas.getBoundingClientRect();
        const hit=scene.pick(x-box.left,y-box.top,m=>m.isEnabled()&&m.isVisible&&m.isPickable&&
            !(move&&(selected.whole.some(p=>p.mesh===m)||extras.get(m)?.row===selected)));
        const mesh=hit?.pickedMesh;
        if(!mesh)return say("Tap a visible object or surface.");
        const vertex=mesh.getIndices()?.[hit.faceId*3]??hit.faceId*3;
        const row=extras.get(mesh)?.row||library.placements().find(r=>r.pieces.some(p=>p.source===mesh))||rows.find(r=>r.whole.some(p=>p.mesh===mesh)||
            r.parts.some(([m,a,b])=>mesh===m&&vertex>=a&&vertex<b));
        if(move){
            if(picks.has(row?.name)||!(hit.getNormal(true)?.y>.72))return say("Choose a flat surface beside the object.");
            transform({at:hit.pickedPoint.asArray()},true);return;
        }
        if(row||!add)choose(row?[row.name]:[],add);
        if(!row)say("This surface is fixed or grouped. Try Materials, or use Place for added assets.");
    }
    function focus(){
        const group=members();
        const center=r=>V.FromArray(entry(r).at).add(new V(0,r.size.y*entry(r).scale/2,0));
        const p=group.reduce((sum,r)=>sum.addInPlace(center(r)),V.Zero()).scaleInPlace(1/group.length);
        mode(orbit);
        const extent=Math.max(...group.map(r=>r.size.length()*entry(r).scale+V.Distance(center(r),p)*2));
        const radius=Math.max(.55,extent*1.35);
        const from=orbit.position.subtract(p),angle=Math.atan2(from.z,from.x);
        const ignore=new Set(group.flatMap(r=>[...r.pieces.map(a=>a.source),...r.overlays]));
        // Prefer the side we are already viewing. If that puts a wall between
        // the object and the camera, try the adjacent angles around the pivot.
        let best=0,eye;
        for(const offset of [0,1,-1,2,-2,3,-3,4]){
            const a=angle+offset*Math.PI/4;
            const dir=new V(Math.cos(a),.39,Math.sin(a)).normalize();
            const hit=scene.pickWithRay(new B.Ray(p,dir,radius+.15),m=>
                m.isPickable&&m.isEnabled()&&m.isVisible&&!ignore.has(m));
            const distance=hit?.hit?Math.min(radius,hit.distance-.12):radius;
            if(distance>best){best=distance;eye=p.add(dir.scale(distance));}
            if(best>=radius*.95)break;
        }
        orbit.setTarget(p);
        if(eye)orbit.setPosition(eye);
        else orbit.radius=radius;
        orbit.getViewMatrix(true);
    }
    function mark(){
        const label=$("objectMarker");
        $("groupMarkers").hidden=!activeTab()||!groupMarkers.length;
        if(!activeTab()||!selected||!selected.placement&&!selected.overlays?.some(m=>m.isVisible)&&!selected.whole.some(p=>p.mesh.isVisible&&p.mesh.isEnabled())&&
            !selected.parts.some(([m])=>m.isVisible&&m.isEnabled())){
            label.hidden=$("groupMarkers").hidden=true;return;
        }
        const e=previewPlan?.get(selected.name)||entry(selected),p=V.FromArray(e.at);
        p.y+=selected.size.y*e.scale/2;
        const w=canvas.clientWidth,h=canvas.clientHeight;
        const viewport=new B.Viewport(0,0,w,h);
        const project=v=>V.Project(v,B.Matrix.IdentityReadOnly,scene.getTransformMatrix(),viewport);
        for(const {row,el} of groupMarkers){
            const state=previewPlan?.get(row.name)||entry(row),v=V.FromArray(state.at);
            v.y+=row.size.y*state.scale/2;
            const pt=project(v);
            el.hidden=pt.z<0||pt.z>1||pt.x<0||pt.x>w||pt.y<0||pt.y>h;
            if(!el.hidden)el.style.transform="translate("+pt.x+"px,"+pt.y+"px)";
        }
        const point=project(p);
        label.hidden=point.z<0||point.z>1||point.x<0||point.x>w||point.y<0||point.y>h;
        if(label.hidden)return;
        const title=(selected.label||selected.name)+(picks.size>1?" + "+(picks.size-1):"");
        if(label.textContent!==title)label.textContent=title;
        label.style.left=Math.min(w-64,Math.max(64,point.x))+"px";
        label.style.top=Math.max(48,point.y)+"px";
    }
    function init(){
        initTree();scene.onAfterRenderObservable.add(mark);
        scene.onBeforeRenderObservable.add(syncExtras);
        $("objectPart").onchange=e=>{slot=e.target.value;finishFields();};
        $("objectFinish").onchange=e=>applyFinish(Number(e.target.value));
        $("objectCopy").onclick=duplicate;
        $("objectDelete").onclick=remove;
        $("objectReset").onclick=()=>{
            const next=new Map(edits);for(const name of picks)next.delete(name);change(next,false,null,"Reset selection");
        };
        for(const t of ["translate","rotate","scale"])$(t+"Handle").onclick=()=>{
            tool=t;move=false;update();
        };
        for(const field of ["Pitch","Roll"])$("object"+field).onchange=e=>{
            const v=e.target.valueAsNumber;
            if(!Number.isFinite(v)||Math.abs(v)>180){update();return;}
            transform({[field.toLowerCase()]:v});
        };
        $("objectList").onchange=e=>{const row=rows[e.target.value];choose(row?[row.name]:[],multi&&!!row,true);};
        $("objectMove").onclick=()=>{move=!move;update();};
        $("objectFocus").onclick=focus;
        $("objectClear").onclick=()=>change(new Map(),false,null,"Reset scene edits");
        for(const [id,field,out,unit] of [["objectYaw","yaw","objectDegrees","°"],["objectScale","scale","objectFactor","×"]]){
            $(id).oninput=()=>{$(out).textContent=$(id).value+unit;};
            $(id).onchange=()=>transform({[field]:Number($(id).value)});
        }
        for(const [i,axis] of [..."XYZ"].entries())$("object"+axis).onchange=e=>{
            const v=e.target.valueAsNumber;
            if(!Number.isFinite(v)||Math.abs(v)>=1e6){update();return;}
            const at=entry(selected).at.slice();at[i]=v;transform({at});
        };
        canvas.addEventListener("pointerdown",e=>{
            if(activeTab()&&e.isPrimary&&e.button===0)tap={id:e.pointerId,x:e.clientX,y:e.clientY};
        },true);
        canvas.addEventListener("pointerup",e=>{
            if(!tap||tap.id!==e.pointerId)return;
            const {x,y}=tap;tap=null;
            if(activeTab()&&!busy&&Math.hypot(e.clientX-x,e.clientY-y)<5)pick(x,y,multi||e.shiftKey||e.ctrlKey||e.metaKey);
        },true);
        canvas.addEventListener("pointercancel",()=>{tap=null;});
    }
    function snapshot(){
        const available=new Set([...rows.map(r=>r.name),...library.snapshot().rules.map(r=>"@place/"+r.node)]);
        const clean=ids=>ids.filter(id=>available.has(id));
        return {...preferences(),sets:[...sets].map(([name,ids])=>[name,clean(ids)]),edits:[...edits],selection:clean([...picks]),tool,multi};
    }
    function validate(data,layout){
        const base=new Map(originals.map(row=>[row.name,row]));
        const names=new Set([...base.keys(),...layout.rules.map(row=>"@place/"+row.node)]);
        const fail=()=>{throw Error("Check object names, transforms, finishes and selection sets.");};
        if(!Array.isArray(data?.edits)||data.edits.length>base.size+100||
            !Array.isArray(data.snap)||data.snap.length!==3||!snapIds.every((t,i)=>
                Array.from($("snap"+t).options).some(o=>o.value===data.snap[i]))||
            !["rotate","scale","translate"].includes(data.tool)||typeof data.multi!=="boolean")fail();
        const seen=new Set();
        let copies=0;
        for(const [name,e] of data.edits){
            const source=base.get(e.copyOf??name);
            if((e.deleted!==undefined&&(typeof e.deleted!=="boolean"||e.copyOf))||!source||!name||typeof name!=="string"||name.length>300||seen.has(name)||
               (e.copyOf!==undefined&&(!e.copyOf||names.has(name)||++copies>100))||
               !Array.isArray(e.at)||e.at.length!==3||!e.at.every(n=>Number.isFinite(n)&&Math.abs(n)<1e6)||
               ![e.yaw,e.pitch??0,e.roll??0].every(d=>Number.isFinite(d)&&Math.abs(d)<=180)||
               !Number.isFinite(e.scale)||e.scale<.1||e.scale>5)fail();
            for(const [i,id] of Object.entries(e.finishes??{})){
                if(!/^(0|[1-9][0-9]*)$/.test(i)||!source.pieces[i]||!Number.isInteger(id)||!textures.catalog[id])fail();
            }
            names.add(name);seen.add(name);
        }
        const selection=ids=>Array.isArray(ids)&&ids.length<=names.size&&ids.every(id=>names.has(id));
        if(!selection(data.selection)||!Array.isArray(data.sets)||data.sets.length>50||
            !data.sets.every(([label,ids])=>typeof label==="string"&&label.trim()&&label.length<=40&&selection(ids)))fail();
    }
    function restore(data){
        detach();picks.clear();selected=null;slot="all";tool=data.tool;multi=data.multi;
        $("multiPick").setAttribute("aria-pressed",String(multi));
        $("treeSearch").value="";
        restorePreferences(data);
        change(new Map(data.edits),true);editLog.clear();
        choose(data.selection);
    }
    // Shared furniture batches cannot move by subrange. Only group the
    // meshes a single editor row owns, including copied or refinished parts.
    function assemblies(){
        return rows.map(row=>[...row.whole.map(p=>p.mesh),...(row.overlays||[])]);
    }
    // The editable object's local up axis follows its rotation and scale.
    const fixtureNames=()=>rows.filter(r=>!entry(r).deleted&&
        /(?:^|[ _·-])(?:light\d*|lamps?|pendant|sconce|lantern|downlight|spotlight|chandelier|ceiling fan)(?:\d*|s)(?:$|[ _·-])/i.test(r.name)).map(r=>r.name);
    function fixture(name){
        const row=rows.find(r=>r.name===name);
        if(!row||entry(row).deleted)return null;
        const e=entry(row),height=row.size.y;
        const down=/^Light[12] Lamp|downlight|pendant|ceiling fan|spotlight/i.test(name);
        const y=down?-.045:height*(/lamp/i.test(name)&&!/^Outdoor/i.test(name) ? .8 : .52);
        const point=V.FromArray(e.at).add(new V(0,y*e.scale,0).applyRotationQuaternion(rotation(e)));
        const visible=[...row.whole.map(p=>p.mesh),...(row.overlays||[])].some(m=>m.isEnabled()&&m.isVisible)||row.parts.length>0;
        return {point,down,visible};
    }
    function surface(hit){
        const m=hit.pickedMesh,overlay=extras.get(m);
        const vertex=m.getIndices()?.[hit.faceId*3]??hit.faceId*3;
        const iFor=row=>row.pieces.findIndex(p=>p.source===m&&(p.start===undefined||vertex>=p.start&&vertex<p.end));
        const row=overlay?.row||rows.find(r=>!r.copyOf&&iFor(r)>=0);
        if(!row)return null;
        const i=overlay?.i??iFor(row);
        return {name:row.name,i,source:row.pieces[i].source};
    }
    function paintPart({name,i},id){
        const row=rows.find(r=>r.name===name);
        if(!row?.pieces[i]||entry(row).deleted)return;
        const e=entry(row),finishes={...e.finishes};
        if(id<0)delete finishes[i];else finishes[i]=id;
        change(new Map(edits).set(name,{...e,finishes}),false,null,"Finish · "+name);
    }
    const partFinish=({name,i})=>edits.get(name)?.finishes?.[i]??-1;
    function fixtureMeshes(name){
        const row=rows.find(r=>r.name===name);
        return row?[...row.whole.map(p=>p.mesh),...(row.overlays||[])]:[];
    }
    return {fixtureNames,fixture,fixtureMeshes,surface,partFinish,paintPart,snapshot,validate,restore,init,bind,suspend,release,cast,showLayers,snap,snapPoint,assemblies,extras:()=>[...extras.keys()],dragging:()=>!!drag,
        refresh:()=>{if(activeTab())update();else{detach();if(editor.active())tree();}},cancel:()=>{tap=null;move=false;detach();}};
})();
