"use strict";
// A revision-local draft. Whole nodes keep their geometry and instancing.
// Blueprint also supplies disjoint vertex spans in its world-space furniture batches.
const sceneObjects=(()=>{
    let rows=[],sources=new Map(),edits=new Map(),history=[],selected,move=false,tap,key;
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
                positions:new Float32Array(mesh.getVerticesData("position")),
                normals:new Float32Array(mesh.getVerticesData("normal"))});
            const data=sources.get(mesh);
            for(let i=start;i<end;i++)include(V.FromArray(data.positions,i*3));
        }
        const base=low.add(high).scale(.5);base.y=low.y;
        rows.push({name,whole,parts,base,size:high.subtract(low)});
    }
    function bind(data){
        sources.clear();rows=[];edits.clear();history=[];tap=null;selected=null;move=false;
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
        let saved;
        try{saved=new Map(JSON.parse(localStorage.getItem(key)||"[]"));}catch{}
        for(const row of rows){
            const e=saved?.get(row.name);
            if(e&&Array.isArray(e.at)&&e.at.length===3&&e.at.every(x=>Number.isFinite(x)&&Math.abs(x)<1e6)&&
                Number.isFinite(e.yaw)&&Math.abs(e.yaw)<=180&&Number.isFinite(e.scale)&&e.scale>=.1&&e.scale<=5)
                edits.set(row.name,e);
        }
        $("objectList").replaceChildren(new Option("Choose an object ("+rows.length+")",""),
            ...rows.map((row,i)=>new Option(row.name,i)));
        $("objectStore").textContent="Edits stay in this browser for this revision. Baked lighting stays in place.";
        suspend(false);update();
    }
    function apply(row,e){
        const pos=V.FromArray(e?.at??row.base.asArray()),yaw=(e?.yaw??0)*Math.PI/180,k=e?.scale??1;
        const turn=B.Matrix.RotationY(yaw);
        const transform=B.Matrix.Translation(...row.base.negate().asArray()).multiply(B.Matrix.Scaling(k,k,k))
            .multiply(turn).multiply(B.Matrix.Translation(...pos.asArray()));
        for(const original of row.whole){
            const m=original.mesh;
            if(!e){
                m.position.copyFrom(original.position);m.scaling.copyFrom(original.scale);
                m.rotationQuaternion=original.rotation?.clone()??null;m.rotation.copyFrom(original.angles);
            }else{
                let local=original.world.multiply(transform);
                if(m.parent)local=local.multiply(m.parent.computeWorldMatrix(true).clone().invert());
                m.rotationQuaternion??=B.Quaternion.Identity();
                local.decompose(m.scaling,m.rotationQuaternion,m.position);
            }
            m.computeWorldMatrix(true);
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
        for(const row of rows)if(edits.has(row.name))apply(row,on?null:edits.get(row.name));
    }
    function update(){
        $("objectList").value=selected?String(rows.indexOf(selected)):"";
        $("objectControls").hidden=!selected;
        $("objectUndo").disabled=!history.length;
        $("objectClear").disabled=!edits.size;
        $("objectMove").setAttribute("aria-pressed",String(move));
        $("objectMove").textContent=move?"Cancel":"Move";
        if(!selected)return say(rows.length?"Tap an existing object in the scene or choose one below.":"No separate editable objects in this export.");
        const e=entry(selected);
        $("objectReset").disabled=!edits.has(selected.name);
        $("objectYaw").value=e.yaw;$("objectScale").value=e.scale;
        $("objectDegrees").textContent=e.yaw+"°";$("objectFactor").textContent=e.scale+"×";
        e.at.forEach((v,i)=>$("object"+"XYZ"[i]).value=round(v));
        say(move?"Tap a level surface to place the base.":"Adjust the selected object. Y sets the height.");
    }
    function change(next,undo=false){
        if(!undo){
            history.push(edits);
            if(history.length>30)history.shift();
        }
        for(const r of rows)if(edits.get(r.name)!==next.get(r.name))apply(r,next.get(r.name));
        edits=next;move=false;
        try{if(edits.size)localStorage.setItem(key,JSON.stringify([...edits]));else localStorage.removeItem(key);}
        catch{$("objectStore").textContent="Storage unavailable. Changes last until reload.";}
        visual.invalidate();update();
    }
    function edit(fields){
        const next=new Map(edits);
        if(fields)next.set(selected.name,{...entry(selected),...fields});
        else next.delete(selected.name);
        change(next);
    }
    function pick(x,y){
        const box=canvas.getBoundingClientRect();
        const hit=scene.pick(x-box.left,y-box.top,m=>m.isEnabled()&&m.isVisible&&m.isPickable&&
            !(move&&selected.whole.some(p=>p.mesh===m)));
        const mesh=hit?.pickedMesh;
        if(!mesh)return say("Tap a visible object or surface.");
        const vertex=mesh.getIndices()?.[hit.faceId*3]??hit.faceId*3;
        const row=rows.find(r=>r.whole.some(p=>p.mesh===mesh)||
            r.parts.some(([m,a,b])=>mesh===m&&vertex>=a&&vertex<b));
        if(move){
            if(row===selected||!(hit.getNormal(true)?.y>.72))return say("Choose a flat surface beside the object.");
            edit({at:hit.pickedPoint.asArray()});return;
        }
        selected=row;update();
        if(!row)say("This surface is fixed or grouped. Try Materials, or use Place for added assets.");
    }
    function mark(){
        const label=$("objectMarker");
        if(!activeTab()||!selected||!selected.whole.some(p=>p.mesh.isVisible&&p.mesh.isEnabled())&&
            !selected.parts.some(([m])=>m.isVisible&&m.isEnabled())){
            label.hidden=true;return;
        }
        const e=entry(selected),p=V.FromArray(e.at);
        p.y+=selected.size.y*e.scale/2;
        const w=canvas.clientWidth,h=canvas.clientHeight;
        const point=V.Project(p,B.Matrix.IdentityReadOnly,scene.getTransformMatrix(),new B.Viewport(0,0,w,h));
        label.hidden=point.z<0||point.z>1||point.x<0||point.x>w||point.y<0||point.y>h;
        if(label.hidden)return;
        if(label.textContent!==selected.name)label.textContent=selected.name;
        label.style.left=point.x+"px";label.style.top=point.y+"px";
    }
    function init(){
        scene.onAfterRenderObservable.add(mark);
        $("objectList").onchange=e=>{selected=rows[e.target.value];move=false;update();};
        $("objectMove").onclick=()=>{move=!move;update();};
        $("objectFocus").onclick=()=>{
            const e=entry(selected),p=V.FromArray(e.at);
            p.y+=selected.size.y*e.scale/2;
            mode(orbit);orbit.setTarget(p);orbit.radius=Math.max(.6,selected.size.length()*e.scale*1.5);
        };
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
    return {init,bind,suspend,cancel:()=>{tap=null;move=false;update();}};
})();
