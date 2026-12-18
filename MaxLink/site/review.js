"use strict";
// Additional review tools share the existing scene, finish library and undo stack.
const reviewTools=(()=>{
    const options={pickFinish:["Material picker","materialCard"],editLights:["Scene lights","lightCard"],isolate:["Visibility","visibilityCard"]};
    let activeTool="",tap=null,part=null,shared=null,armed="",selection=0,lights=[],zone="",originalPose;
    const lamps=[];
    const hint=text=>$("reviewHint").textContent=text;
    const node=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el;};
    function button(title,click){
        const b=node("button",title);b.onclick=click;return b;
    }
    function dialog(title){
        const d=$("reviewDialog");
        $("reviewHeading").textContent=title;
        $("reviewBody").replaceChildren();
        if(!d.open)d.showModal();
        return $("reviewBody");
    }
    const currentFinish=()=>part&&$("finishScope").value==="part"?sceneObjects.partFinish(part):presentation.finishChoice();
    function finishControls(){
        const enabled=!!(part||shared),scope=$("finishScope");
        scope.options[0].disabled=!part;scope.options[1].disabled=!shared;
        scope.disabled=!enabled||!part||!shared;
        const list=$("pickedFinish");
        list.disabled=!enabled;
        if(shared&&scope.value==="shared"&&$("material").value!==shared)presentation.selectMaterial(shared);
        const uv=scope.value==="part"?part?.source.isVerticesDataPresent("uv"):!$("texture").disabled;
        for(const o of list.options)o.disabled=Number(o.value)>=5&&!uv;
        list.value=String(enabled?currentFinish():-1);
        for(const chip of $("finishChips").children){
            chip.disabled=!enabled;chip.setAttribute("aria-pressed",String(enabled&&chip.value===list.value));
        }
        if(enabled)hint((scope.value==="part"?"Only this piece changes.":"Updates every use of this material. Object overrides stay in place.")+
            (uv?"":" Texture maps require UVs."));
    }
    function fold(value){
        $("reviewCard").classList.toggle("folded",value);
        $("reviewFold").setAttribute("aria-expanded",String(!value));
        $("reviewFold").textContent=value?"Expand":"Minimize";
        $("reviewCard").scrollTop=0;
    }
    const compact=()=>matchMedia("(max-width:760px), (max-height:500px)").matches;
    function sample(hit){
        fold(false);
        part=sceneObjects.surface(hit);
        const mat=(part?.source||hit.pickedMesh).material;
        shared=presentation.materialName(mat);
        $("pickedName").textContent=[part?.name,mat?.name||"Surface"].filter(Boolean).join(" · ");
        $("finishScope").value=part?"part":"shared";
        finishControls();
        if(!part&&!shared)hint("This surface has no editable finish. Try an opaque wall or a piece of furniture.");
    }
    function paint(id){
        if(!Number.isInteger(id)||id< -1||id>=textures.catalog.length||id===currentFinish())return;
        if(part&&$("finishScope").value==="part")sceneObjects.paintPart(part,id);
        else if(shared){
            if($("material").value!==shared)presentation.selectMaterial(shared);
            presentation.preview(id,true);
        }
        finishControls();
    }
    function initFinishes(){
        const list=$("pickedFinish");
        list.add(new Option("Original finish","-1"));
        const groups=new Map();
        textures.catalog.forEach(([label,family,,color],i)=>{
            if(!groups.has(family)){
                const group=document.createElement("optgroup");group.label=family;
                list.append(group);groups.set(family,group);
            }
            groups.get(family).append(new Option(label,String(i)));
            if(i<5){
                const chip=button("",()=>paint(i));
                chip.value=String(i);chip.title=label;chip.setAttribute("aria-label","Apply "+label+" to picked surface");
                chip.style.backgroundColor=color;$("finishChips").append(chip);
            }
        });
        list.onchange=()=>paint(Number(list.value));$("finishScope").onchange=finishControls;
    }

    // Two light slots leave room for the sun and sky in the standard
    // four-light PBR shader. Flux is isotropic, in lumens.
    const lightState=()=>structuredClone({lights,selection});
    const checkpoint=label=>editLog.store(label,lightState(),lightState,restoreLights);
    function temperature(k){
        const t=k/100,clamp=v=>Math.max(0,Math.min(255,v))/255;
        return new B.Color3(t<=66?1:clamp(329.7*(t-60)**-.133),
            clamp(t<=66?99.47*Math.log(t)-161.12:288.12*(t-60)**-.0755),
            t>=66?1:clamp(138.52*Math.log(t-10)-305.04)).toLinearSpace();
    }
    const beamDefaults={beam:40,soft:25,tilt:0,pan:0};
    const rad=Math.PI/180;
    const direction=s=>new V(Math.sin(s.pan*rad)*Math.sin(s.tilt*rad),-Math.cos(s.tilt*rad),-Math.cos(s.pan*rad)*Math.sin(s.tilt*rad));
    const ceilingName=n=>n.replace(/^Light([12]) Lamp/,"Level $1 downlight").replace(/([a-z])([A-Z])/g,"$1 $2");
    const available=()=>lights.filter(s=>s.on).length<2;
    let bindings=[],guideKey="";
    // Shadow maps belong to Babylon lights, never to the serialized project.
    // Rebuild the caster list when visible objects change. The maps themselves
    // render every frame, including moving doors, lights and edited furniture.
    const shadowMaps=new Map();
    let nextCasters=0;
    function releaseMap(l){
        const generator=shadowMaps.get(l);
        if(!generator)return;
        for(const m of scene.materials)m.allowShaderHotSwapping=false;
        generator.dispose();shadowMaps.delete(l);
    }
    function syncShadows(){
        const allowed=!navigating&&!audit.running()&&engine.webGLVersion>=2;
        const now=performance.now(),refresh=now>=nextCasters;
        if(refresh)nextCasters=now+450;
        for(const [i,l] of lamps.entries()){
            const s=bindings[i];
            if(!allowed||!s.shadow||!l.intensity){releaseMap(l);continue;}
            let map=shadowMaps.get(l);
            if(!map){
                const spot=s.type==="spot",small=matchMedia("(pointer:coarse)").matches;
                l.shadowMinZ=.04;l.shadowMaxZ=40;
                map=new B.ShadowGenerator((spot?1024:512)/(small?2:1),l);
                if(spot)map.usePercentageCloserFiltering=true;
                else map.usePoissonSampling=true;
                map.bias=spot?.00015:.00028;map.normalBias=.005;
                map.useLightFacingNormalBias=true;
                shadowMaps.set(l,map);
            }else if(!refresh)continue;
            const target=map.getShadowMap();
            target.renderList=[];
            library.cast(map);sceneObjects.cast(map);
            const self=s.fixture?sceneObjects.fixtureMeshes(s.fixture):[];
            target.renderList=Array.from(new Set([...target.renderList,...active.meshes])).filter(m=>
                !self.includes(m)&&!m.isDisposed()&&m.isEnabled()&&m.isVisible&&m.getTotalVertices()&&
                castsOpaqueShadow(m)&&!m.name.includes("Lawn"));
        }
    }
    function relight(){
        // Leave two slots on the four-light material for sun and sky.
        bindings=lights.filter(s=>s.on);
        while(lamps.length>bindings.length){const l=lamps.pop();releaseMap(l);l.dispose();}
        bindings.forEach((s,i)=>{
            const spot=s.type==="spot";
            if(lamps[i]&&spot!==(lamps[i] instanceof B.SpotLight)){
                releaseMap(lamps[i]);lamps[i].dispose();lamps[i]=null;
            }
            const title="Review light "+(i+1);
            const l=lamps[i]??(lamps[i]=spot?new B.SpotLight(title,V.Zero(),direction(s),s.beam*rad,1,scene):
                new B.PointLight(title,V.Zero(),scene));
            l.position.copyFromFloats(...s.xyz);
            l.intensityMode=B.Light.INTENSITYMODE_LUMINOUSPOWER;
            l.falloffType=spot?B.Light.FALLOFF_GLTF:B.Light.FALLOFF_PHYSICAL;
            if(spot){
                l.direction.copyFrom(direction(s));l.angle=s.beam*rad;l.innerAngle=l.angle*(1-s.soft/100);
            }
            l.diffuse=temperature(s.k);l.specular.copyFrom(l.diffuse);
            l.intensity=s.power;l.radius=s.radius/100;
        });
        guideKey="";nextCasters=0;followFixtures();
        visual.invalidate();
        if(typeof optics!=="undefined")optics.invalidate();
    }
    function followFixtures(){
        for(let i=0;i<bindings.length;i++){
            const s=bindings[i];
            if(!s.fixture)continue;
            const f=sceneObjects.fixture(s.fixture),l=lamps[i];
            const power=f?.visible?s.power:0;
            if(power!==l.intensity)l.intensity=power;
            if(f&&!f.point.equalsWithEpsilon(l.position,1e-5)){
                l.position.copyFrom(f.point);s.xyz=f.point.asArray();
                if(typeof optics!=="undefined")optics.invalidate();
            }
        }
        if(lamps.length)syncShadows();
    }
    function drawGuide(){
        const layer=$("beamPreview"),s=lights[selection];
        const enabled=activeTool==="editLights"&&s?.on&&s.type==="spot"&&$("beamGuide").checked&&!navigating;
        layer.hidden=!enabled;if(!enabled)return;
        const mat=scene.getTransformMatrix(),w=canvas.clientWidth,h=canvas.clientHeight;
        const key=[w,h,...mat.m,...s.xyz,selection,s.tilt,s.pan,s.beam,s.soft].join(",");
        if(guideKey===key)return;
        guideKey=key;layer.width=w;layer.height=h;
        const pen=layer.getContext("2d"),vp=new B.Viewport(0,0,w,h);
        const origin=V.FromArray(s.xyz),axis=direction(s),end=origin.add(axis.scale(1.5));
        const u=V.Cross(axis,Math.abs(axis.y)>.95?V.Right():V.Up()).normalize(),v=V.Cross(u,axis);
        const project=p=>V.Project(p,B.Matrix.IdentityReadOnly,mat,vp);
        const a=project(origin);
        function segment(p,q){
            if(p.z<0||p.z>1||q.z<0||q.z>1)return;
            pen.moveTo(p.x,p.y);pen.lineTo(q.x,q.y);
        }
        for(const inner of [false,true]){
            const radius=1.5*Math.tan(.5*s.beam*rad*(inner?1-s.soft/100:1));
            pen.beginPath();pen.setLineDash(inner?[4,4]:[]);
            let last;
            for(let i=0;i<=64;i++){
                const t=i*Math.PI/32,p=project(end.add(u.scale(Math.cos(t)*radius)).add(v.scale(Math.sin(t)*radius)));
                if(last)segment(last,p);
                if(!inner&&i%16===0)segment(a,p);
                last=p;
            }
            pen.lineWidth=3;pen.strokeStyle="#162b32aa";pen.stroke();
            pen.lineWidth=1.4;pen.strokeStyle="#ffdc8a";pen.stroke();
        }
    }
    function pickFixture(name){
        const f=sceneObjects.fixture(name);
        if(!f||!f.visible)return hint("Show the fixture layer first.");
        const existing=lights.findIndex(s=>s.fixture===name);
        if(existing>=0)selection=existing;
        else{
            if(lights.length>=80)return hint("Remove a saved light before adding another.");
            checkpoint("Select fixture");selection=lights.length;
            lights.push({fixture:name,xyz:f.point.asArray(),k:3000,power:150,radius:6,on:available(),
                type:f.down?"spot":"point",...beamDefaults});
        }
        armed="";fold(false);relight();lightControls();
    }
    function restoreLights(s){
        ({lights,selection}=structuredClone(s));armed="";relight();lightControls();
    }
    function lightControls(){
        const light=lights[selection],select=$("lightChoice");
        select.replaceChildren(...lights.map((l,i)=>new Option((l.fixture?ceilingName(l.fixture):"Light "+(i+1))+(l.on?"":" · off"),i)));
        const fixtures=$("fixtureSelect");
        if(!fixtures.options.length){
            const names=sceneObjects.fixtureNames();
            fixtures.add(new Option("Fixtures ("+names.length+")",""));
            for(const name of names)fixtures.add(new Option(ceilingName(name),name));
            $("fixtureRow").hidden=!names.length;
        }
        fixtures.value=light?.fixture||"";
        if(!light)select.add(new Option("No lights",""));
        select.selectedIndex=selection;select.disabled=lights.length<2;
        $("lightAdd").disabled=!available()||lights.length>=80;
        $("lightMove").disabled=!light;$("lightFields").hidden=!light;
        for(const id of ["lightMove","lightAdd","fixturePick","lampAim"])$(id).setAttribute("aria-pressed",String(armed===id));
        hint(armed==="fixturePick"?"Tap a fixture in the model.":armed==="lampAim"?"Tap a surface to aim the spotlight.":
            armed?"Tap a surface to place a free light.":!light?"Choose a fixture or tap to place a free light.":
            !light.on&&!available()?"Two lights are on. Switch one off to preview this one.":
            "Live preview · "+bindings.length+" of 2 on. Baked light stays in place.");
        if(!light)return;
        const spot=light.type==="spot";
        $("lampType").value=spot?"spot":"point";
        $("beamFields").hidden=$("lampAim").hidden=!spot;
        $("lightXYZ").hidden=!!light.fixture;
        $("lampAnchor").hidden=!light.fixture;
        const missing=light.fixture&&!sceneObjects.fixture(light.fixture);
        $("lampAnchor").textContent=missing?"Fixture unavailable. Use Move to place a free light.":
            light.fixture?"Linked to "+ceilingName(light.fixture)+". Move detaches the light.":"";
        $("lightToggle").disabled=!!missing||!light.on&&!available();
        if(spot)for(const [id,key] of [["lampBeam","beam"],["lampSoft","soft"],["lampPan","pan"],["lampTilt","tilt"]]){
            $(id).value=light[key];$(id).nextElementSibling.textContent=light[key]+(key==="soft"?"%":"°");
        }
        for(const [id,value,unit] of [["lampPower",light.power," lm"],["lampKelvin",light.k," K"],["lampRadius",light.radius," cm"]]){
            $(id).value=value;$(id).nextElementSibling.textContent=value+unit;
        }
        light.xyz.forEach((v,i)=>$("lamp"+"XYZ"[i]).value=v);
        $("lampShadow").checked=!!light.shadow;
        $("lampShadow").disabled=engine.webGLVersion<2;
        $("shadowNote").textContent=engine.webGLVersion<2?"Requires WebGL 2":light.shadow?
            (spot?"Live spotlight shadows · paused in VR":"Six shadow faces · use a spotlight for faster previews"):"";
        $("lightToggle").textContent=light.on?"Switch off":"Switch on";
    }
    function placeLight(hit){
        if(armed==="fixturePick"){
            const name=sceneObjects.surface(hit)?.name;
            if(!name||!sceneObjects.fixtureNames().includes(name))return hint("Select a named light, pendant, fan or lamp.");
            return pickFixture(name);
        }
        if(armed==="lampAim"){
            const s=lights[selection],d=hit.pickedPoint.subtract(V.FromArray(s.xyz));
            if(d.length()<.02)return hint("Pick a target farther from the source.");
            checkpoint("Aim spotlight");d.normalize();
            s.tilt=Math.round(Math.acos(Math.max(-1,Math.min(1,-d.y)))/rad);s.pan=Math.round(Math.atan2(d.x,-d.z)/rad);
            armed="";fold(false);relight();lightControls();return;
        }
        const n=hit.getNormal(true,true);
        if(!n)return hint("Choose a solid surface.");
        if(V.Dot(n,scene.activeCamera.position.subtract(hit.pickedPoint))<0)n.scaleInPlace(-1);
        const xyz=hit.pickedPoint.add(n.scale(.3)).asArray().map(v=>Number(v.toFixed(2)));
        if(armed==="lightAdd"&&available()&&lights.length<80){
            checkpoint("Place light");selection=lights.length;
            lights.push({xyz,k:3200,power:125,radius:12,on:true});
        }else if(armed==="lightMove"&&lights[selection]){
            checkpoint("Move light");delete lights[selection].fixture;lights[selection].xyz=xyz;
        }
        armed="";fold(false);relight();lightControls();
    }
    function initLights(){
        $("lampShadow").onchange=e=>{
            checkpoint("Fixture shadows");lights[selection].shadow=e.target.checked;relight();lightControls();
        };
        $("lightChoice").onchange=e=>{selection=Number(e.target.value);armed="";lightControls();};
        scene.onBeforeRenderObservable.add(followFixtures);
        scene.onAfterRenderObservable.add(drawGuide);
        $("fixtureSelect").onchange=e=>{if(e.target.value)pickFixture(e.target.value);};
        $("lampType").onchange=e=>{
            const s=lights[selection];
            checkpoint("Change light type");s.type=e.target.value;
            if(!s.beam)Object.assign(s,beamDefaults);
            armed="";relight();lightControls();
        };
        for(const id of ["lightAdd","lightMove","fixturePick","lampAim"])$(id).onclick=()=>{armed=armed===id?"":id;lightControls();if(armed&&compact())fold(true);};
        $("lightToggle").onclick=()=>{
            checkpoint("Switch light");const s=lights[selection];s.on=!s.on;relight();lightControls();
        };
        $("lightDelete").onclick=()=>{
            checkpoint("Remove light");lights.splice(selection,1);selection=0;armed="";relight();lightControls();
        };
        for(const [id,key] of [["lampPower","power"],["lampKelvin","k"],["lampRadius","radius"],["lampBeam","beam"],["lampSoft","soft"],["lampPan","pan"],["lampTilt","tilt"]]){
            const el=$(id);
            let initial;
            el.oninput=()=>{
                initial??=lightState();lights[selection][key]=+el.value;relight();lightControls();
            };
            el.onchange=()=>{
                if(initial)editLog.store("Adjust light",initial,lightState,restoreLights);
                initial=null;
            };
        }
        for(const [i,key] of [..."XYZ"].entries()){
            const el=$("lamp"+key);
            el.onchange=()=>{
                if(Number.isFinite(el.valueAsNumber)&&Math.abs(+el.value)<=1e6){
                    checkpoint("Move light");lights[selection].xyz[i]=+el.value;relight();
                }
                lightControls();
            };
        }
    }


    // Approximate inspection boxes in the measured Blueprint coordinate system.
    // Plan and Section own clipPlane, so leave a crop before inspecting.
    const zones=new Map([
        ["Ground floor",[-5,-.35,-12.3,5,1.75,.02]],["Second floor",[-5,2.94,-12.3,5,4.7,.02]],
        ["Living room",[-4.89,-.15,-4.95,-.1,1.75,.04]],["Kitchen and dining",[.54,-.15,-6.94,4.89,1.75,.04]],
        ["Family room",[-2.45,-.15,-7.83,2.45,1.75,-5]],["Primary bedroom",[-2.45,2.96,-12.3,2.45,4.7,-7.88]],
        ["Primary bath",[.58,2.96,-7.92,2.55,4.7,-4.91]],["Guest bedroom",[-4.92,2.96,-4.9,-.24,4.7,.04]]
    ]);
    const building=()=>current?.showcase==="blueprint";
    function crop(name,frame=true){
        if(name===zone&&!frame)return;
        if(!zone&&!name)return;
        if(name&&!zone)originalPose=presentation.currentPose("Before isolation");
        const rect=zones.get(name);
        zone=name;$("exitZone").hidden=!zone;
        for(let i=0;i<6;i++){
            const v=V.Zero(),sign=i<3?-1:1;
            v["xyz"[i%3]]=sign;
            scene["clipPlane"+(i?i+1:"")]=rect?new B.Plane(v.x,v.y,v.z,-sign*rect[i]):null;
        }
        if(frame&&rect){
            const lo=V.FromArray(rect),hi=V.FromArray(rect,3),target=lo.add(hi).scale(.5);
            const d=V.Distance(lo,hi)*Math.max(1.46,1.25/engine.getAspectRatio(orbit));
            presentation.apply({mode:"orbit",target:target.asArray(),eye:target.add(new V(.32,.86,.43).scale(d)).asArray()});
        }else if(!rect&&frame&&originalPose)presentation.apply(originalPose);
        if(!zone)originalPose=null;
        visual.edges();visual.invalidate();
    }
    function includes(p){
        const b=zones.get(zone);
        return !b||p.asArray().every((n,i)=>n>=b[i]-.001&&n<=b[i+3]+.001);
    }
    const visibility=()=>({hidden:audit.hidden(),zone});
    function restoreVisibility(s){
        inspection.close();
        if(s.zone!==zone)crop(s.zone);
        audit.restoreLayers(s.hidden);
        sync();
    }
    function layerEdit(){editLog.store("Change visibility",visibility(),visibility,restoreVisibility);}
    const layers=()=>Object.keys(current.audit?.layers||{}).sort();
    function changeVisibility(names,next=zone){
        if(next===zone&&names.slice().sort().join("\n")===audit.hidden().sort().join("\n"))return;
        layerEdit();restoreVisibility({hidden:names,zone:next});
    }
    function toggleLayer(name){
        const h=new Set(audit.hidden());
        if(h.has(name))h.delete(name);else h.add(name);
        changeVisibility([...h]);
    }
    function visibilityControls(){
        const names=layers(),hidden=audit.hidden();
        $("focusZone").parentElement.hidden=!building();
        $("focusZone").value=zone;
        for(const [id,name] of [["hideRoof","Roof"],["hideFurniture","Furniture and decor"]]){
            $(id).hidden=!names.includes(name);$(id).setAttribute("aria-pressed",String(hidden.includes(name)));
        }
        $("soloLayers").replaceChildren(...names.map(name=>{
            const row=node("div",""),box=document.createElement("input"),label=node("label","");
            box.type="checkbox";box.checked=!hidden.includes(name);box.onchange=()=>toggleLayer(name);
            label.append(box,document.createTextNode(name));
            const alone=box.checked&&hidden.length===names.length-1;
            const solo=button(alone?"All":"Solo",()=>changeVisibility(alone?[]:names.filter(n=>n!==name)));
            solo.setAttribute("aria-label",(alone?"Show all layers":"Isolate "+name));
            row.append(label,solo);return row;
        }));
        $("resetLayers").disabled=!hidden.length&&!zone;
        hint(!names.length?"No layers in this export.":zone?"Approximate room cut. Show whole building exits the cut.":"Solo shows one layer. Show all restores the building.");
    }
    function initVisibility(){
        $("focusZone").add(new Option("Whole building",""));
        for(const key of zones.keys())$("focusZone").add(new Option(key,key));
        $("focusZone").onchange=e=>{
            changeVisibility(audit.hidden(),e.target.value);
            if(zone&&compact())fold(true);
        };
        $("exitZone").onclick=()=>changeVisibility(audit.hidden(),"");
        $("hideRoof").onclick=()=>toggleLayer("Roof");
        $("hideFurniture").onclick=()=>toggleLayer("Furniture and decor");
        $("resetLayers").onclick=()=>changeVisibility([],"");
    }
    function endZone(){
        if(zone){crop("",false);sync();}
    }

    const tips={
        drawings:["Drawings","Choose Drawings for orthographic plans and elevations. Start a chain, tap the reference points along one axis, then choose Place line and tap the margin. Print at 100% or save the SVG."],
        designs:["Compare designs","Choose Compare to save the current scene as Before. Make changes, return to Compare and save a new option. Open Client review to pin a comment or record a decision on the saved proposal."],
        pickFinish:["Pick a material","Tap a surface. Choose This part only to override one editable piece, or Shared material to update all its uses. A shared choice keeps finishes enabled. Select Original finish to remove it."],
        editLights:["Light the scene","Pick a named fixture or place a free light. Choose Spotlight and aim at a surface. Tilt starts straight down. Beam is the full cone angle. Soft edge controls the transition between the guide rings. Two lights can be on at once. Choose Place or Move, then tap a visible surface. Use X, Y and Z for precise placement in metres. Lower Kelvin values give warmer light. Radius changes specular highlights. Enable Dynamic shadows for moving objects. Spotlights use one shadow map, point lights use six faces. Baked lighting stays unchanged."],
        isolate:["See inside","Hide the roof or furniture, or use Solo to inspect a layer. Blueprint also offers floor and room cuts. These affect the view only. Exit the cut before walking."],
        measure:["Measure","Pick two points for distance or trace a path. Area closes a polygon automatically. Use Plan or Section for a planar survey. In 3D, area projects onto the horizontal plane. Geometry snaps to nearby vertices and edges. Keep stores the result with this project."],
        plan:["Plan","Pick a floor, then drag to pan or pinch to zoom. Tap an open floor to start walking. Choose Measure to draw instead."],
        section:["Section","Choose Y for a horizontal cut or X or Z for a vertical one. Enter the cut coordinate in metres. Flip swaps sides. Measure projects your picks onto the cut plane."],
        explode:["Explode","Enter the separation in metres or drag the slider. Zero restores the original placement. Merged geometry moves together."],
        walk:["Walk","Use WASD or the thumbstick to move. Drag to look around. Press F for mouse capture and Escape to release it."],
        orbit:["Orbit","Drag to rotate. Scroll or pinch to zoom. The camera selector jumps to a named view. Choose Walk to enter the model."]
    };
    function help(){
        const key=activeTool||inspection.context()||(scene.activeCamera===walk?"walk":"orbit");
        const body=dialog(tips[key][0]+" help");
        body.append(node("p",tips[key][1]));
        for(const [id,[label,text]] of Object.entries(tips)){
            if(id===key)continue;
            const d=node("details","");d.append(node("summary",label),node("p",text));body.append(d);
        }
        body.append(node("p","Undo with Ctrl or Command + Z. Add Shift to redo. Use Save / load project to keep changes. Camera navigation and project loads are outside the undo history."));
    }
    function sync(){
        if(activeTool==="pickFinish")finishControls();
        if(activeTool==="editLights")lightControls();
        if(activeTool==="isolate")visibilityControls();
    }
    function close(){
        activeTool=armed="";part=shared=tap=null;
        $("reviewCard").hidden=true;
        document.body.classList.remove("reviewing");
        for(const id of Object.keys(options))$(id).setAttribute("aria-pressed","false");
    }
    function open(id){
        const same=id===activeTool;close();
        if(same||busy||navigating)return;
        presentation.stop();pins.cancel();inspection.close();study.close();study.collapse();audit.close();
        if(document.body.classList.contains("concept"))visual.set("hdr");
        fold(false);activeTool=id;document.body.classList.add("reviewing");
        $("reviewTitle").textContent=options[id][0];$("reviewCard").hidden=false;
        for(const [key,[,tab]] of Object.entries(options)){
            $(key).setAttribute("aria-pressed",String(id===key));$(tab).hidden=id!==key;
        }
        if(id==="pickFinish"){
            $("pickedName").textContent="Pick a surface";
            hint("Click or tap a finish in the model.");
        }
        if(id==="editLights"){
            $("fixtureSelect").replaceChildren();
            if(!lights.length)armed="lightAdd";
        }
        sync();
    }
    function snapshot(){
        const sheets=drawings.snapshot();
        return {lights:structuredClone(lights),zone,dimensions:inspection.saved(),...(sheets?{sheets}:{}),
            ...($("reviewChanged").hidden?{}:{needsReview:true})};
    }
    function validate(s){
        if(s===undefined)return;
        drawings.validate(s?.sheets);
        const xyz=v=>Array.isArray(v)&&v.length===3&&v.every(x=>Number.isFinite(x)&&Math.abs(x)<=1e6);
        const range=(v,lo,hi)=>Number.isFinite(v)&&v>=lo&&v<=hi;
        if(!s||!Array.isArray(s.lights)||s.lights.length>80||s.lights.filter(l=>l?.on).length>2||!s.lights.every(l=>l&&xyz(l.xyz)&&
            (l.fixture===undefined||typeof l.fixture==="string"&&l.fixture.length<=300)&&
            (l.shadow===undefined||typeof l.shadow==="boolean")&&
            (l.type===undefined||l.type==="point"||l.type==="spot")&&
            (l.type!=="spot"&&l.beam===undefined||range(l.beam,5,120)&&range(l.soft,0,95)&&range(l.pan,-180,180)&&range(l.tilt,0,180))&&
            range(l.power,0,3200)&&range(l.k,2000,8000)&&range(l.radius,1,60)&&typeof l.on==="boolean")||
            !(s.zone===""||building()&&zones.has(s.zone))||!Array.isArray(s.dimensions)||s.dimensions.length>50||
            !s.dimensions.every(d=>d&&["distance","path","area"].includes(d.type)&&["m","ft","in","mm"].includes(d.units)&&
                Array.isArray(d.points)&&d.points.length>=(d.type==="area"?3:2)&&d.points.length<=100&&d.points.every(xyz)))
            throw Error("Invalid lights, room cut or measurements.");
    }
    function restore(s){
        close();crop("",false);
        $("reviewChanged").hidden=s?.needsReview!==true;
        const next=structuredClone(s?.lights||[]);
        for(const light of next){
            if(light.fixture&&!sceneObjects.fixture(light.fixture)){
                light.on=false;$("reviewChanged").hidden=false;
            }
        }
        restoreLights({lights:next,selection:0});
        inspection.restoreSaved(s?.dimensions||[]);drawings.restore(s?.sheets);
        if(s?.zone)crop(s.zone,false);
    }
    function loaded(previous){
        // Keep world-space review edits across live updates to the same project.
        // Bind to the new object rows, never the previous Babylon mesh instances.
        if(previous&&(previous.dimensions.length||previous.lights.length||previous.sheets?.dimensions.length))
            previous.needsReview=true;
        restore(previous);
    }
    // Open a review tool from a static walkthrough link without applying edits.
    function openLink(){
        if(!current?.static||busy||navigating||film.running()||editor.active()||client.presenting())return;
        const args=new URLSearchParams(location.hash.slice(1)),tool=args.get("tool");
        if(args.has("assets")||args.has("editor")||args.has("compare"))return;
        if(!tool&&args.get("lens")==="max"&&!args.has("pose")&&args.has("view")){
            const hash=location.hash;
            scene.onAfterRenderObservable.addOnce(()=>{
                if(hash===location.hash&&$("shots").value===args.get("view")&&$("matchLens").hidden===false)
                    renderTools.matchLens();
            });
        }else if(tool==="recovery")workspace.openRecovery();
        else if(tool==="area"){
            $("planTool").click();$("measureTool").click();
            $("dimensionMode").value="area";
            $("dimensionMode").dispatchEvent(new Event("change"));
        }else if(tool==="designs")alternatives.open();
        else if(tool==="material")open("pickFinish");
        else if(tool==="lights")open("editLights");
        else if(tool==="drawings")drawings.open();
        else if(tool==="visibility"){
            open("isolate");
            const room=args.get("zone");
            if(building()&&zones.has(room)){
                crop(room);sync();if(compact())fold(true);
            }
        }
    }
    function initHistory(){
        const ids=["scheme","time","look","shade","lightPreset","sun","envLevel","envAngle","contact","glass","room","wire","ev","verticals","adapt","renderQuality","autoResolution","bearing","elevation","directSun","areaLevel","softness","manualPhoto","fstop","shutter","sensitivity","paneLight","bounceLevel","refine"].filter(id=>$(id));
        const read=()=>ids.map(id=>$(id).type==="checkbox"?$(id).checked:$(id).value);
        function apply(values){
            const old=read();
            ids.forEach((id,i)=>{
                if(old[i]===values[i])return;
                const el=$(id);
                if(el.type==="checkbox")el.checked=values[i];else el.value=values[i];
                el.dispatchEvent(new Event("input"));el.dispatchEvent(new Event("change"));
            });
            // Presets turn on dependent switches. Reinstate explicit choices last.
            for(const [i,id] of ids.entries()){
                const el=$(id);
                if(el.type==="checkbox"&&el.checked!==values[i]){
                    el.checked=values[i];el.dispatchEvent(new Event("change"));
                }
            }
            if($("look").value!==values[ids.indexOf("look")]){
                $("look").value=values[ids.indexOf("look")];$("look").dispatchEvent(new Event("change"));
            }
            renderTools.restore();
        }
        const before=new WeakMap();
        for(const id of [...ids,"enableSun","useStudySun"]){
            const el=$(id);
            if(!el)continue;
            const start=()=>before.set(el,read());
            for(const name of ["pointerdown","focus","keydown"])el.addEventListener(name,start);
            el.addEventListener(el.tagName==="BUTTON"?"click":"change",e=>{
                if(!e.isTrusted||!before.has(el))return;
                const prev=before.get(el),now=read();
                if(now.some((x,i)=>x!==prev[i]))editLog.store("Change "+(el.getAttribute("aria-label")||el.labels?.[0]?.firstChild?.textContent.trim()||"scene settings"),prev,read,apply);
                before.set(el,now);
            });
        }
        window.addEventListener("keydown",e=>{
            if(editor.active()||busy||navigating||e.isComposing||e.altKey||e.target.closest?.("input:not([type=range],[type=checkbox],[type=radio]),textarea,[contenteditable]"))return;
            if($("reviewDialog").open){if(e.key==="Escape"){e.stopImmediatePropagation();$("reviewDialog").close();}return;}
            if(document.querySelector("dialog[open]:not(#filmDialog,#timeline)"))return;
            if(($("filmDialog").open||$("timeline").open)&&!(e.ctrlKey||e.metaKey))return;
            if(e.key==="Escape"){close();return;}
            if(e.key==="?"){e.preventDefault();help();return;}
            if(!(e.ctrlKey||e.metaKey)||!["z","y"].includes(e.key.toLowerCase()))return;
            e.preventDefault();e.stopImmediatePropagation();
            if(!e.repeat)editLog.step(e.shiftKey||e.key.toLowerCase()==="y");
        },true);
    }
    function init(){
        initFinishes();initLights();initVisibility();initHistory();
        $("reviewChecked").onclick=()=>$("reviewChanged").hidden=true;
        for(const id of Object.keys(options))$(id).onclick=()=>open(id);
        $("reviewFold").onclick=()=>fold(!$("reviewCard").classList.contains("folded"));
        $("reviewClose").onclick=close;$("toolHelp").onclick=help;
        $("reviewDismiss").onclick=()=>$("reviewDialog").close();
        document.addEventListener("click",e=>{
            const id=e.target.closest("button")?.id;
            if(["planTool","sectionTool","explodeTool","measureTool","editorTool","videoTool","vr","daylight","assetToggle","pinMode","present","play","projectFile","compareRevs","more"].includes(id))close();
            if(["planTool","sectionTool","explodeTool","editorTool","videoTool","vr","daylight","assetToggle","walk","reset","pinMode","present","play","compareRevs","prev","next"].includes(id))endZone();
        },true);
        $("shots").addEventListener("change",endZone,true);
        canvas.addEventListener("pointerdown",e=>{
            tap=e.isPrimary&&e.button===0&&(activeTool==="pickFinish"||armed)?[e.clientX,e.clientY]:null;
        });
        canvas.addEventListener("pointercancel",()=>tap=null);
        canvas.addEventListener("pointerup",e=>{
            const start=tap;tap=null;
            if(!start||Math.hypot(start[0]-e.clientX,start[1]-e.clientY)>6)return;
            const rect=canvas.getBoundingClientRect();
            const x=e.clientX-rect.left,y=e.clientY-rect.top;
            const filter=m=>m.isEnabled()&&m.isVisible&&m.isPickable;
            const hit=zone?scene.multiPick(x,y,filter)?.filter(h=>h.pickedPoint&&includes(h.pickedPoint)).sort((a,b)=>a.distance-b.distance)[0]:
                scene.pick(x,y,filter);
            if(!hit?.pickedPoint)return hint("Pick a visible surface.");
            if(activeTool==="pickFinish")sample(hit);else if(armed)placeLight(hit);
        });
        canvas.addEventListener("dblclick",e=>{if(activeTool)e.stopImmediatePropagation();},true);
    }
    return {init,loaded,openLink,dialog,close,endZone,snapshot,restore,validate,layerEdit,sync};
})();

// Survey geometry stays in world metres. Saved marks are independent of the
// camera and are only drawn while Measure is active.
const dimensions=(()=>{
    const factor={m:1,mm:.001,in:.0254,ft:.3048};
    const kind=()=>$("dimensionMode").value;
    const needed=t=>t==="area"?3:2;
    let records=[];
    function label(points,type,unit){
        const s=factor[unit],dp=unit==="mm"?0:unit==="m"?3:2;
        let length=0;
        for(let i=1;i<points.length;i++)length+=V.Distance(points[i-1],points[i]);
        if(type!=="area"||points.length<3)return (length/s).toFixed(dp)+" "+unit;
        const n=V.Zero();
        for(let i=1;i<points.length-1;i++)n.addInPlace(V.Cross(points[i].subtract(points[0]),points[i+1].subtract(points[0])));
        return (n.length()/(2*s*s)).toFixed(dp)+" "+unit+"²";
    }
    function render(project,w,h,points){
        const layer=$("surveyOverlay"),scale=Math.min(devicePixelRatio||1,2);
        layer.hidden=!records.length&&(!points.length||kind()==="distance");
        if(layer.hidden)return;
        layer.width=Math.round(w*scale);layer.height=Math.round(h*scale);
        const ctx=layer.getContext("2d");ctx.scale(scale,scale);
        function path(vertices,type,units,live){
            const pts=vertices.map(project);
            if(pts.some(p=>p.z<0||p.z>1))return;
            const color=live?"#007682":"#204360";
            ctx.beginPath();for(const p of pts)ctx.lineTo(p.x,p.y);
            if(type==="area"&&pts.length>=3){ctx.closePath();ctx.fillStyle="#12a5a337";ctx.fill();}
            ctx.lineJoin="round";ctx.lineWidth=5;ctx.strokeStyle="white";ctx.stroke();
            ctx.lineWidth=2.6;ctx.strokeStyle=color;ctx.stroke();
            for(const p of pts){
                ctx.beginPath();ctx.arc(p.x,p.y,4.5,0,Math.PI*2);ctx.fillStyle="white";ctx.fill();ctx.stroke();
            }
            if(pts.length<2)return;
            const text=label(vertices,type,units);
            ctx.font="600 14px system-ui";ctx.textAlign="center";
            const width=ctx.measureText(text).width+18;
            const x=Math.max(width/2,Math.min(w-width/2,pts.reduce((n,p)=>n+p.x,0)/pts.length));
            const y=Math.max(19,Math.min(h-18,pts.reduce((n,p)=>n+p.y,0)/pts.length-16));
            ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x-width/2,y-14,width,27,5);ctx.fill();
            ctx.fillStyle="white";ctx.fillText(text,x,y+5);
        }
        for(const d of records)path(d.points.map(a=>V.FromArray(a)),d.type,d.units,false);
        if(points.length&&kind()!=="distance")path(points,kind(),$("units").value,true);
    }
    function snap(point,axis,lines,hit,x,y){
        const choice=$("snapMeasure").value;
        if(choice==="grid"||choice==="fine"){
            const n=choice==="fine"?100:10;
            for(const a of ["x","y","z"])if(a!==axis)point[a]=Math.round(point[a]*n)/n;
            return point;
        }
        if(choice==="off")return point;
        const strict=choice==="vertex"||choice==="middle";
        let best=strict?null:point,dist=matchMedia("(pointer:coarse)").matches?16:10;
        const viewport=new B.Viewport(0,0,canvas.clientWidth,canvas.clientHeight);
        const project=p=>V.Project(p,B.Matrix.IdentityReadOnly,scene.getTransformMatrix(),viewport);
        if(hit){
            const mesh=hit.pickedMesh,idx=mesh.getIndices(),pos=mesh.getVerticesData("position");
            if(!pos||mesh.hasThinInstances||hit.faceId<0)return best;
            const verts=[0,1,2].map(i=>{
                const j=3*hit.faceId+i;
                return V.TransformCoordinates(V.FromArray(pos,3*(idx?.[j]??j)),mesh.getWorldMatrix());
            });
            lines=verts.map((p,i)=>[p,verts[(i+1)%3]]);
        }
        const matrix=scene.getTransformMatrix().m;
        const depth=p=>matrix[3]*p.x+matrix[7]*p.y+matrix[11]*p.z+matrix[15];
        for(const [a,b] of lines){
            const u=project(a),v=project(b);
            if(u.z<0||u.z>1||v.z<0||v.z>1)continue;
            if(strict){
                const candidates=choice==="vertex"?[a,b]:[V.Lerp(a,b,.5)];
                for(const p of candidates){
                    const q=project(p),delta=Math.hypot(q.x-x,q.y-y);
                    if(delta<dist){best=p.clone();dist=delta;}
                }
                continue;
            }
            const dx=v.x-u.x,dy=v.y-u.y;
            let t=Math.min(1,Math.max(0,((x-u.x)*dx+(y-u.y)*dy)/(dx*dx+dy*dy||1)));
            if(Math.hypot(u.x-x,u.y-y)<6)t=0;
            else if(Math.hypot(v.x-x,v.y-y)<6)t=1;
            const d=Math.hypot(u.x+t*dx-x,u.y+t*dy-y);
            if(d>=dist)continue;
            const k=t*depth(a);best=V.Lerp(a,b,k/(k+(1-t)*depth(b)));dist=d;
        }
        return best;
    }
    const saved=()=>structuredClone(records);
    function restore(value){
        records=structuredClone(value);$("listMeasure").textContent="Saved ("+records.length+")";
        inspection.redraw();
    }
    function checkpoint(title){editLog.store(title,saved(),saved,restore);}
    function keep(points){
        if(points.length<needed(kind())||records.length>=50)return false;
        checkpoint("Keep measurement");
        records.push({points:points.map(p=>p.asArray()),type:kind(),units:$("units").value});
        restore(records);return true;
    }
    function edit(record){
        const body=reviewTools.dialog("Edit "+record.type+" · "+record.units);
        const form=document.createElement("form"),scale=factor[record.units],points=structuredClone(record.points);
        const select=document.createElement("select");
        form.className="pointEdit";select.setAttribute("aria-label","Measurement point");
        points.forEach((_,i)=>select.add(new Option("Point "+(i+1),i)));
        form.append(select);
        const inputs=["X","Y","Z"].map(axis=>{
            const label=document.createElement("label"),field=document.createElement("input");
            label.textContent=axis;field.type="number";field.step="any";field.required=true;
            field.min=-1e6/scale;field.max=1e6/scale;label.append(field);form.append(label);return field;
        });
        const readout=document.createElement("p"),save=document.createElement("button"),cancel=document.createElement("button");
        save.textContent="Apply";cancel.textContent="Cancel";cancel.type="button";cancel.onclick=list;
        form.append(readout,save,cancel);body.append(form);
        const preview=()=>readout.textContent=label(points.map(p=>V.FromArray(p)),record.type,record.units);
        function show(){
            inputs.forEach((field,i)=>field.value=Number((points[select.selectedIndex][i]/scale).toFixed(6)));
            preview();
        }
        const locked=record.type==="area"?[0,1,2].find(i=>points.every(p=>Math.abs(p[i]-points[0][i])<1e-6)):-1;
        if(locked>=0){inputs[locked].disabled=true;inputs[locked].title="Area plane";}
        let index=0;
        select.onchange=()=>{
            if(!form.reportValidity()){select.selectedIndex=index;return;}
            index=select.selectedIndex;show();
        };
        inputs.forEach((field,i)=>field.oninput=()=>{
            if(field.checkValidity()){points[index][i]=field.valueAsNumber*scale;preview();}
        });
        form.onsubmit=e=>{
            e.preventDefault();
            if(points.some((p,i)=>i&&V.Distance(V.FromArray(p),V.FromArray(points[i-1]))<.0001)){
                readout.textContent="Adjacent points must be different.";return;
            }
            if(record.type==="area"&&!(parseFloat(label(points.map(p=>V.FromArray(p)),"area","mm"))>0)){
                readout.textContent="Choose points with a nonzero area.";return;
            }
            checkpoint("Edit measurement");record.points=points;restore(records);list();
        };
        show();
    }
    function list(){
        const body=reviewTools.dialog("Saved measurements");
        if(!records.length)body.textContent="Mark a distance, path or area, then choose Keep. Save the project to reopen these measurements.";
        records.forEach((r,i)=>{
            const row=document.createElement("p"),del=document.createElement("button");
            row.className="reviewLine";
            row.textContent=(i+1)+" · "+r.type+" · "+label(r.points.map(p=>V.FromArray(p)),r.type,r.units);
            del.textContent="Remove";del.onclick=()=>{
                checkpoint("Remove measurement");restore(records.filter(d=>d!==r));list();
            };
            const change=document.createElement("button");
            change.textContent="Edit";change.onclick=()=>edit(r);
            row.append(change,del);body.append(row);
        });
    }
    return {snap,render,kind,keep,list,needed,saved,restore};
})();
