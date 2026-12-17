"use strict";
// A revision-local draft. Whole nodes keep their geometry and instancing.
// Blueprint also supplies disjoint vertex spans in its world-space furniture batches.
const sceneObjects=(()=>{
    let originals=[],rows=[],sources=new Map(),edits=new Map(),history=[],selected,move=false,tap,key;
    const extras=new Map(),hidden=new Map(),masked=new Set();
    const handles={};
    let tool="translate",anchor,drag=null,preview,slot="all",serial=0;
    const activeTab=()=>!$("library").hidden&&!$("objectFields").hidden;
    const say=text=>$("objectHint").textContent=text;
    const entry=row=>edits.get(row.name)??{at:row.base.asArray(),yaw:0,scale:1};
    const round=v=>Number(v.toFixed(3));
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
        release();sources.clear();rows=[];serial=0;slot="all";edits.clear();history=[];tap=null;selected=null;move=false;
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
        const saved=readDraft();
        for(const [name,e] of saved){
            if(typeof name!=="string"||name.length>300||!e||!Array.isArray(e.at)||e.at.length!==3||
                !e.at.every(x=>Number.isFinite(x)&&Math.abs(x)<1e6)||
                ![e.yaw,e.pitch??0,e.roll??0].every(x=>Number.isFinite(x)&&Math.abs(x)<=180)||
                !Number.isFinite(e.scale)||e.scale<.1||e.scale>5)continue;
            const source=originals.find(r=>r.name===(e.copyOf??name));
            if(!source||e.copyOf&&(originals.some(r=>r.name===name)||++serial>100))continue;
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
            ...rows.map((row,i)=>new Option(row.name,i)));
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
                if(!e.copyOf&&id===undefined)return;
                isolate(row,part,i,id);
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
    function apply(row,e,overlaysOnly=false){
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
            const p=mesh.getVerticesData("position",false,true),n=mesh.getVerticesData("normal",false,true);
            const v=V.Zero();
            for(let j=3*start;j<3*end;j+=3){
                V.TransformCoordinatesFromFloatsToRef(data.positions[j],data.positions[j+1],data.positions[j+2],transform,v);
                v.toArray(p,j);
                V.TransformNormalFromFloatsToRef(data.normals[j],data.normals[j+1],data.normals[j+2],turn,v);
                v.toArray(n,j);
            }
            mesh.setVerticesData("position",p,false,3);mesh.setVerticesData("normal",n,false,3);
            mesh.refreshBoundingInfo();mesh.computeWorldMatrix(true);
            for(const sub of mesh.subMeshes)sub._lastColliderWorldVertices=null;
        }
        shadows?.getShadowMap().resetRefreshCounter();
    }
    function suspend(on){
        if(on)release();
        for(const row of originals)if(edits.has(row.name))apply(row,on?null:edits.get(row.name));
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
        const targets=surfaces();
        const uv=targets.every(i=>parts[i].source.isVerticesDataPresent("uv"));
        const values=new Set(targets.map(i=>e.finishes?.[i]??-1));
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
        $("objectList").value=selected?String(rows.indexOf(selected)):"";
        $("objectControls").hidden=!selected;
        $("objectUndo").disabled=!history.length;
        $("objectClear").disabled=!edits.size;
        $("objectMove").setAttribute("aria-pressed",String(move));
        $("objectMove").textContent=move?"Cancel":"Place on";
        $("objectDelete").hidden=!selected?.copyOf;
        $("objectReset").hidden=!!selected?.copyOf;
        $("objectCopy").disabled=rows.length-originals.length>=100;
        for(const t of ["translate","rotate","scale"])$(t+"Handle").setAttribute("aria-pressed",String(tool===t&&!move));
        attach();
        if(!selected)return say(rows.length?"Tap an object or choose one below.":"No separate editable objects in this export.");
        $("objectReset").disabled=!edits.has(selected.name);
        syncFields(entry(selected));finishFields();
        say(move?"Tap a level surface to place the base.":document.body.classList.contains("concept")?
            "Switch to Materials or HDR to see finishes.":tool==="rotate"?"Drag a ring to rotate around the base.":
            tool==="scale"?"Drag any handle to resize proportionally.":"Drag an arrow or plane to move.");
    }
    function change(next,undo=false){
        if(!undo){
            history.push(edits);
            if(history.length>30)history.shift();
        }
        visual.invalidate();
        let rebuild=false;
        for(const [name,value] of edits){
            const other=next.get(name);
            if(value.copyOf!==other?.copyOf||value.finishes!==other?.finishes)rebuild=true;
        }
        for(const [name,value] of next)if(!edits.has(name)&&(value.copyOf||value.finishes))rebuild=true;
        for(const r of rows)if(edits.get(r.name)!==next.get(r.name))apply(r,next.get(r.name));
        edits=next;move=false;
        if(rebuild){list();rebuildExtras();inspection.loaded();}
        try{if(edits.size)localStorage.setItem(key,JSON.stringify([...edits]));else localStorage.removeItem(key);}
        catch{$("objectStore").textContent="Storage unavailable. Changes last until reload.";}
        update();
    }
    function edit(fields){
        const next=new Map(edits);
        if(fields)next.set(selected.name,{...entry(selected),...fields});
        else next.delete(selected.name);
        change(next);
    }
    function duplicate(){
        const e=entry(selected),copyOf=selected.copyOf||selected.name;
        let name;
        do{name=copyOf+" · Copy "+(++serial);}while(rows.some(r=>r.name===name));
        const at=e.at.slice();
        at[0]+=Math.max(.25,selected.size.x*e.scale+.12);
        const next=new Map(edits);
        next.set(name,{...e,at,copyOf});
        change(next);selected=rows.find(r=>r.name===name);update();focus();
    }
    // The proxy sits at the shared floor pivot. Babylon handles ray/plane
    // intersections while each gesture commits a single reversible draft edit.
    function detach(){
        if(drag){apply(selected,entry(selected));drag=preview=null;}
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
            g.onDragStartObservable.add(()=>{tap=null;drag=selected;preview=null;});
            g.onDragObservable.add(()=>{
                if(!drag)return;
                const degrees=n=>Math.round(n*180/Math.PI);
                const angles=anchor.rotationQuaternion.toEulerAngles();
                const patch=tool==="translate"?{at:anchor.position.asArray().map(round)}:
                    tool==="scale"?{scale:Math.min(5,Math.max(.1,round(anchor.scaling.x)))}:
                    {pitch:degrees(angles.x),yaw:degrees(angles.y),roll:degrees(angles.z)};
                preview={...entry(drag),...patch};
                apply(drag,preview);syncFields(preview);
            });
            g.onDragEndObservable.add(()=>{
                if(!drag)return;
                drag=null;
                const result=preview;preview=null;
                if(result)edit(result);
            });
        }
        handles[tool].attachedMesh=anchor;
    }
    function pick(x,y){
        const box=canvas.getBoundingClientRect();
        const hit=scene.pick(x-box.left,y-box.top,m=>m.isEnabled()&&m.isVisible&&m.isPickable&&
            !(move&&(selected.whole.some(p=>p.mesh===m)||extras.get(m)?.row===selected)));
        const mesh=hit?.pickedMesh;
        if(!mesh)return say("Tap a visible object or surface.");
        const vertex=mesh.getIndices()?.[hit.faceId*3]??hit.faceId*3;
        const row=extras.get(mesh)?.row||rows.find(r=>r.whole.some(p=>p.mesh===mesh)||
            r.parts.some(([m,a,b])=>mesh===m&&vertex>=a&&vertex<b));
        if(move){
            if(row===selected||!(hit.getNormal(true)?.y>.72))return say("Choose a flat surface beside the object.");
            edit({at:hit.pickedPoint.asArray()});return;
        }
        selected=row;slot="all";update();
        if(!row)say("This surface is fixed or grouped. Try Materials, or use Place for added assets.");
    }
    function focus(){
        const e=entry(selected),p=V.FromArray(e.at);
        p.y+=selected.size.y*e.scale/2;
        mode(orbit);
        const extent=selected.size.length()*e.scale;
        const radius=Math.max(.55,extent*1.35);
        const from=orbit.position.subtract(p),angle=Math.atan2(from.z,from.x);
        const ignore=new Set([...selected.pieces.map(a=>a.source),...selected.overlays]);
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
        if(!activeTab()||!selected||!selected.overlays?.some(m=>m.isVisible)&&!selected.whole.some(p=>p.mesh.isVisible&&p.mesh.isEnabled())&&
            !selected.parts.some(([m])=>m.isVisible&&m.isEnabled())){
            label.hidden=true;return;
        }
        const e=preview||entry(selected),p=V.FromArray(e.at);
        p.y+=selected.size.y*e.scale/2;
        const w=canvas.clientWidth,h=canvas.clientHeight;
        const point=V.Project(p,B.Matrix.IdentityReadOnly,scene.getTransformMatrix(),new B.Viewport(0,0,w,h));
        label.hidden=point.z<0||point.z>1||point.x<0||point.x>w||point.y<0||point.y>h;
        if(label.hidden)return;
        if(label.textContent!==selected.name)label.textContent=selected.name;
        label.style.left=Math.min(w-64,Math.max(64,point.x))+"px";
        label.style.top=Math.max(48,point.y)+"px";
    }
    function init(){
        scene.onAfterRenderObservable.add(mark);
        scene.onBeforeRenderObservable.add(syncExtras);
        $("objectPart").onchange=e=>{slot=e.target.value;finishFields();};
        $("objectFinish").onchange=e=>{
            const id=Number(e.target.value),finishes={...entry(selected).finishes};
            for(const i of surfaces()){
                if(id<0)delete finishes[i];else finishes[i]=id;
            }
            edit({finishes});
        };
        $("objectCopy").onclick=duplicate;
        $("objectDelete").onclick=()=>edit(null);
        for(const t of ["translate","rotate","scale"])$(t+"Handle").onclick=()=>{
            tool=t;move=false;update();
        };
        for(const field of ["Pitch","Roll"])$("object"+field).onchange=e=>{
            const v=e.target.valueAsNumber;
            if(!Number.isFinite(v)||Math.abs(v)>180){update();return;}
            edit({[field.toLowerCase()]:v});
        };
        $("objectList").onchange=e=>{selected=rows[e.target.value];slot="all";move=false;update();if(selected)focus();};
        $("objectMove").onclick=()=>{move=!move;update();};
        $("objectFocus").onclick=focus;
        $("objectReset").onclick=()=>edit(null);
        $("objectUndo").onclick=()=>change(history.pop(),true);
        $("objectClear").onclick=()=>change(new Map());
        for(const [id,field,out,unit] of [["objectYaw","yaw","objectDegrees","°"],["objectScale","scale","objectFactor","×"]]){
            $(id).oninput=()=>{$(out).textContent=$(id).value+unit;};
            $(id).onchange=()=>edit({[field]:Number($(id).value)});
        }
        for(const [i,axis] of [..."XYZ"].entries())$("object"+axis).onchange=e=>{
            const v=e.target.valueAsNumber;
            if(!Number.isFinite(v)||Math.abs(v)>=1e6){update();return;}
            const at=entry(selected).at.slice();at[i]=v;edit({at});
        };
        canvas.addEventListener("pointerdown",e=>{
            if(activeTab()&&e.isPrimary&&e.button===0)tap={id:e.pointerId,x:e.clientX,y:e.clientY};
        },true);
        canvas.addEventListener("pointerup",e=>{
            if(!tap||tap.id!==e.pointerId)return;
            const {x,y}=tap;tap=null;
            if(activeTab()&&!busy&&Math.hypot(e.clientX-x,e.clientY-y)<5)pick(x,y);
        },true);
        canvas.addEventListener("pointercancel",()=>{tap=null;});
    }
    return {init,bind,suspend,release,cast,showLayers,extras:()=>[...extras.keys()],dragging:()=>!!drag,
        refresh:()=>{if(activeTab())update();else detach();},cancel:()=>{tap=null;move=false;detach();}};
})();
