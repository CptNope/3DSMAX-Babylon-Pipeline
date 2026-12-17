"use strict";
// All dimensions are in glTF world metres. Inspection state never goes back to Max.
const inspection=(()=>{
    let route=null;
    let kind="",measuring=false,plan,previous,guideText,zoom=1,drag=null,base=0;
    let meshes=[],pickable=new Set(),levels=[],offsets=[],savedOrbit,clip=null,reversed=false;
    let points=[],lines=[],linesDirty=false,frameKey="",sliderPending=false;
    const modes=["plan","section","explode","measure"];
    const isPlan=()=>kind==="plan";
    const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
    const bounds=m=>m.getBoundingInfo().boundingBox;
    const format=d=>$("units").value==="ft"?(d/.3048).toFixed(2)+" ft":d.toFixed(3)+" m";
    const unit=(axis,side)=>new V(axis==="x"?side:0,axis==="y"?side:0,axis==="z"?side:0);
    function message(text){$("guide").textContent=text;}
    function mapRoute(limit,commit){
        activate("plan");
        if(!isPlan())return;
        route={stops:[],limit,commit};
        if(current.showcase==="blueprint")zoomPlan(1.55);
        document.body.classList.add("mapping");
        $("routeBar").hidden=false;
        $("closeTool").textContent="Cancel";
        refreshRoute();
    }
    function refreshRoute(error){
        const {stops,limit}=route;
        frameKey="";
        $("routeLines").hidden=!stops.length;
        $("routeUndo").disabled=!stops.length;
        $("routeFinish").disabled=stops.length<2;
        const metres=stops.reduce((n,p,i)=>i?n+V.Distance(stops[i-1],p):0,0);
        $("routeInfo").textContent=error||(stops.length?
            stops.length+" / "+limit+" stops · "+metres.toFixed(1)+" m":"Tap floors to add stops");
        message("Place stops at turns and doorways. Use route replaces the shot list and adds saved views.");
    }
    function drawRoute(project,width,height){
        if(!route?.stops.length)return;
        const layer=$("routeLines"),scale=Math.min(2,devicePixelRatio||1);
        layer.width=Math.round(width*scale);layer.height=Math.round(height*scale);
        const pen=layer.getContext("2d"),path=route.stops.map(project);
        pen.scale(scale,scale);pen.beginPath();
        for(const p of path)pen.lineTo(p.x,p.y);
        pen.lineWidth=6;pen.strokeStyle="white";pen.stroke();
        pen.lineWidth=3;pen.strokeStyle="#006073";pen.stroke();
        pen.font="600 12px IBM Plex Sans, sans-serif";pen.textAlign="center";pen.textBaseline="middle";
        path.forEach((p,i)=>{
            pen.beginPath();pen.arc(p.x,p.y,9,0,2*Math.PI);
            pen.fillStyle="#006073";pen.fill();pen.lineWidth=2;pen.strokeStyle="white";pen.stroke();
            pen.fillStyle="white";pen.fillText(String(i+1),p.x,p.y);
        });
    }
    function instructions(){
        if(measuring){
            message(points.length===0?"Pick the first point"+(isPlan()?" in plan":" on the model"):
                points.length===1?"Pick the second point":(isPlan()?"Plan distance":"3D distance")+" · Pick again to start over");
        }else if(isPlan())message("Drag to pan · Zoom with + / − · Tap a floor to walk there");
        else if(kind==="section")message("Slide the cut · Drag to orbit · Flip to see the other side");
        else if(kind==="explode")message("Move the slider to separate parts by height · Drag to orbit");
    }
    function controls(){
        for(const name of modes)$(name+"Tool").setAttribute("aria-pressed",String(name==="measure"?measuring:kind===name));
        $("toolOptions").hidden=!kind;
        $("planZoom").hidden=!isPlan();
        $("floors").hidden=!isPlan()||measuring;
        $("axis").hidden=$("reverse").hidden=kind!=="section";
        $("units").hidden=$("clearMeasure").hidden=!measuring;
        $("amount").hidden=$("amountLabel").hidden=measuring;
        $("amount").setAttribute("aria-label",kind==="explode"?"Vertical separation":isPlan()?"Plan cut above floor":"Section position");
        document.body.classList.toggle("measuring",measuring);
        document.body.classList.toggle("planning",isPlan());
        // Do not capture a temporary orthographic camera or displaced objects as a saved stop.
        for(const id of ["saveView","share","qr","downloadReview"])$(id).disabled=!!kind || (id==="saveView" && $("shots").options.length>=40);
        instructions();
    }
    function loaded(){
        meshes=active.meshes.concat(sceneObjects.extras()).filter(m=>m.isEnabled()&&m.isVisible&&m.getTotalVertices()>0);
        pickable=new Set(meshes);
        levels=[];
        for(const m of [...floors].sort((a,b)=>bounds(a).maximumWorld.y-bounds(b).maximumWorld.y)){
            const y=bounds(m).maximumWorld.y;
            const last=levels.at(-1);
            if(last && y-last.y<.15){last.area+=m.getTotalVertices();continue;}
            levels.push({y,area:m.getTotalVertices()});
        }
        if(!levels.length)levels.push({y:bottom,area:0});
        $("floors").replaceChildren(...levels.map((l,i)=>new Option(
            (l.area?"Level "+(i+1):"Model base")+" · "+l.y.toFixed(2)+" m",String(i))));
        $("tools").hidden=false;
        $("explodeTool").disabled=meshes.length<2;
        $("explodeTool").title=meshes.length<2?"Export at least two separate parts":"Separate model parts vertically";
        controls();
    }
    function fitPlan(){
        if(!isPlan())return;
        const aspect=Math.max(.01,canvas.clientWidth/Math.max(1,canvas.clientHeight));
        const half=Math.max(extent.z,extent.x/aspect,.1)*.66/zoom;
        plan.orthoLeft=-half*aspect;plan.orthoRight=half*aspect;
        plan.orthoTop=half;plan.orthoBottom=-half;
        frameKey="";
    }
    function zoomPlan(factor){
        zoom=clamp(zoom*factor,.4,35);fitPlan();
    }
    function startPlan(){
        previous=scene.activeCamera;
        previous.detachControl();
        scene.activeCamera=plan;
        plan.position.set(center.x,bottom+extent.y+Math.max(2,extent.length()),center.z);
        plan.rotation.set(-Math.PI/2,0,0);
        plan.maxZ=Math.max(100,extent.length()*5);
        zoom=1;fitPlan();
        $("floors").selectedIndex=0;
        if(floors.length){
            // Prefer the largest tagged surface instead of the first tread or threshold.
            const largest=floors.reduce((a,b)=>{
                const area=m=>bounds(m).extendSizeWorld.x*bounds(m).extendSizeWorld.z;
                return area(a)>area(b)?a:b;
            });
            const y=bounds(largest).maximumWorld.y;
            const i=levels.findLastIndex(l=>l.y<=y+.001);
            $("floors").selectedIndex=Math.max(0,i);
        }
        $("amount").value="480";
    }
    function slice(){
        const axis=isPlan()?"y":$("axis").value;
        const fraction=Number($("amount").value)/1000;
        const sign=reversed?-1:1;
        base=levels[$("floors").selectedIndex]?.y??bottom;
        const coordinate=isPlan()?base+Math.max(.01,fraction*2.5):center[axis]+extent[axis]*(fraction-.5);
        clip={axis,coordinate,sign};
        scene.clipPlane=new B.Plane(...unit(axis,sign).asArray(),-coordinate*sign);
        visual.edges();
        $("amountLabel").textContent=(isPlan()?"+":"")+(isPlan()?coordinate-base:coordinate).toFixed(2)+" m";
        linesDirty=true;
        frameKey="";
    }
    // Intersect stored triangles with the world plane. Large scenes retain GPU clipping
    // even when the optional linework exceeds the CPU budget.
    function sliceEdges(){
        linesDirty=false;lines=[];
        const {axis,coordinate}=clip;
        let budget=300000;
        for(const mesh of meshes){
            const box=bounds(mesh);
            if(box.minimumWorld[axis]>=coordinate || box.maximumWorld[axis]<=coordinate)continue;
            const positions=mesh.getVerticesData("position"),indices=mesh.getIndices();
            if(!positions||mesh.material?.alpha<.5 ||mesh.material?.subSurface?.isRefractionEnabled||mesh.hasThinInstances)continue;
            const count=indices?.length||positions.length/3;
            budget-=count/3;
            if(budget<0){lines=[];break;}
            const m=mesh.getWorldMatrix(),vertices=[V.Zero(),V.Zero(),V.Zero()];
            for(let i=0;i+2<count;i+=3){
                for(let k=0;k<3;k++){
                    const j=3*(indices?.length?indices[i+k]:i+k);
                    V.TransformCoordinatesFromFloatsToRef(positions[j],positions[j+1],positions[j+2],m,vertices[k]);
                }
                let start=null;
                for(let k=0;k<3;k++){
                    const a=vertices[k],b=vertices[(k+1)%3],x=a[axis]-coordinate,y=b[axis]-coordinate;
                    if((x>0)===(y>0))continue;
                    const point=V.Lerp(a,b,x/(x-y));
                    if(start){lines.push([start,point]);break;}
                    start=point;
                }
            }
        }
    }
    function drawOverlay(){
        if(!kind||navigating)return;
        if(sliderPending){sliderPending=false;adjust();}
        if(!clip&&!points.length)return;
        const width=canvas.clientWidth,height=canvas.clientHeight;
        const camera=scene.activeCamera,transform=scene.getTransformMatrix();
        const next=[width,height,...transform.m].join(",");
        if(next===frameKey&&!linesDirty)return;
        frameKey=next;
        const viewport=new B.Viewport(0,0,width,height),identity=B.Matrix.IdentityReadOnly;
        const project=p=>V.Project(p,identity,transform,viewport);
        drawRoute(project,width,height);
        const layer=$("cutLines");
        if(clip){
            if(linesDirty)sliceEdges();
            const show=isPlan()||(camera.position[clip.axis]-clip.coordinate)*clip.sign>0;
            layer.hidden=!show||!lines.length;
            if(!layer.hidden){
                const scale=Math.min(2,devicePixelRatio||1);
                layer.width=Math.round(width*scale);layer.height=Math.round(height*scale);
                const pen=layer.getContext("2d");
                pen.scale(scale,scale);pen.beginPath();
                for(const [a,b] of lines){
                    const p=project(a),q=project(b);
                    if(p.z<0||q.z<0||p.z>1||q.z>1)continue;
                    pen.moveTo(p.x,p.y);pen.lineTo(q.x,q.y);
                }
                pen.lineCap="round";pen.lineWidth=isPlan()?2:1.6;
                pen.strokeStyle=isPlan()?"#173738":"#08758b";pen.stroke();
            }
        }
        const dim=$("dimension"),label=$("length");
        if(!points.length)return;
        const [a,b]=points.map(project);
        const hidden=[a,b].some(p=>p&&(p.z<0||p.z>1));
        dim.toggleAttribute("hidden",hidden);
        const [line,first,last]=dim.children;
        for(const [marker,p] of [[first,a],[last,b]]){
            marker.style.display=p?"":"none";
            if(p){marker.setAttribute("cx",p.x);marker.setAttribute("cy",p.y);}
        }
        line.setAttribute("d",!b?"":"M"+a.x+" "+a.y+"L"+b.x+" "+b.y);
        label.hidden=!b||hidden;
        if(b){
            label.textContent=format(V.Distance(...points));
            label.style.left=clamp((a.x+b.x)/2,60,width-60)+"px";
            label.style.top=clamp((a.y+b.y)/2,50,height-4)+"px";
        }
    }
    function clear(){
        points=[];$("dimension").setAttribute("hidden","");$("length").hidden=true;
        frameKey="";instructions();
    }
    function prepareExplosion(){
        savedOrbit={target:orbit.target.clone(),radius:orbit.radius};
        const entries=meshes.map(m=>{
            let tag;
            for(let n=m;n;n=n.parent){
                const match=/^Level[_ -](-?\d+)(?:[_ -]|$)/i.exec(n.name);
                if(match){tag=Number(match[1]);break;}
            }
            return {mesh:m,position:m.position.clone(),height:bounds(m).centerWorld.y,tag};
        });
        const tagged=entries.filter(e=>e.tag!==undefined).map(e=>e.tag);
        const explicit=new Set(tagged).size>=2;
        const values=explicit?tagged:entries.map(e=>e.height);
        let lo=Infinity,hi=-Infinity;
        for(const v of values){lo=Math.min(lo,v);hi=Math.max(hi,v);}
        const factors=new Map();
        for(const e of entries){
            const amount=explicit?(e.tag??lo):e.height;
            const t=(amount-lo)/Math.max(hi-lo,1e-6);
            factors.set(e.mesh,explicit?t:Math.round(t*4)/4);
        }
        // Compute all shifts in the original parent coordinate frames. Nested
        // mesh nodes inherit only the difference from their nearest moved ancestor.
        offsets=entries.map(e=>{
            let parent=e.mesh.parent;
            while(parent&&!factors.has(parent))parent=parent.parent;
            const weight=factors.get(e.mesh)-(factors.get(parent)||0);
            const world=new V(0,weight,0);
            const delta=e.mesh.parent?V.TransformNormal(world,e.mesh.parent.getWorldMatrix().clone().invert()):world;
            return {...e,delta};
        });
        if(hi-lo<1e-6)message("Parts share one height. Use Level_0_ and Level_1_ prefixes to group them.");
        $("amount").value="600";
    }
    function adjust(){
        if(kind==="explode"){
            const gap=Math.max(extent.y,extent.length()*.26)*1.6*Number($("amount").value)/1000;
            for(const e of offsets)e.mesh.position.copyFrom(e.position).addInPlace(e.delta.scale(gap));
            orbit.setTarget(savedOrbit.target.add(new V(0,gap*.46,0)));
            orbit.radius=savedOrbit.radius+gap*.75;
            $("amountLabel").textContent=gap.toFixed(2)+" m";
        }else if(isPlan()||kind==="section")slice();
    }
    function close(){
        if(!kind)return;
        if(route){
            route=null;$("routeBar").hidden=$("routeLines").hidden=true;
            document.body.classList.remove("mapping");$("closeTool").textContent="Done";
        }
        if(isPlan()){
            scene.activeCamera=previous;previous.attachControl(canvas,true);
        }
        if(kind==="explode"){
            for(const e of offsets)e.mesh.position.copyFrom(e.position);
            for(const e of offsets)e.mesh.computeWorldMatrix(true);
            orbit.setTarget(savedOrbit.target);orbit.radius=savedOrbit.radius;
        }
        scene.clipPlane=null;clip=null;lines=[];offsets=[];sliderPending=false;
        visual.edges();
        $("cutLines").hidden=true;
        kind="";measuring=false;drag=null;clear();controls();
        $("pad").hidden=scene.activeCamera!==walk||!matchMedia("(pointer: coarse)").matches;
        message(guideText);
    }
    function activate(name){
        if(!active||navigating||busy)return;
        pins.cancel();study.close();
        if(name==="measure"&&isPlan()){
            measuring=!measuring;clear();controls();return;
        }
        const same=kind===name;
        close();
        if(same)return;
        presentation.stop();
        $("panel").classList.remove("show");$("more").setAttribute("aria-expanded","false");
        if(name==="explode"||name==="section")mode(orbit);
        guideText=$("guide").textContent;
        kind=name;measuring=name==="measure";reversed=false;
        $("pad").hidden=true;
        controls();
        if(isPlan())startPlan();
        if(kind==="section"){$("axis").value="x";$("amount").value="500";}
        if(kind==="explode")prepareExplosion();
        adjust();
    }
    function planPoint(x,y){
        const rect=canvas.getBoundingClientRect();
        return new V(plan.position.x+(2*(x-rect.left)/rect.width-1)*plan.orthoRight,base,
            plan.position.z+(2*(y-rect.top)/rect.height-1)*plan.orthoTop);
    }
    function pick(x,y){
        let point;
        if(isPlan()){
            point=planPoint(x,y);
            if(!measuring){
                const ray=new B.Ray(new V(point.x,clip.coordinate,point.z),new V(0,-1,0),clip.coordinate-base+.25);
                let hit=scene.pickWithRay(ray,m=>floors.includes(m));
                if(!hit?.pickedPoint&&route){
                    if(floors.length){refreshRoute("Pick the selected floor");return;}
                    // Untagged exports can still map a path on their model base.
                    hit={pickedPoint:point};
                }
                if(!hit?.pickedPoint){message("Choose a marked floor to walk there, or select Measure.");return;}
                const target=hit.pickedPoint.add(new V(0,1.65,0));
                if(route){
                    const last=route.stops.at(-1);
                    if(route.stops.length>=route.limit)return refreshRoute("View limit reached");
                    if(last&&Math.hypot(last.x-target.x,last.z-target.z)<.15)return refreshRoute("Too close to last stop");
                    route.stops.push(target);refreshRoute();return;
                }
                close();mode(walk);walk.cameraDirection.setAll(0);
                walk.position.copyFrom(target);
                walk.setTarget(new V(target.x,target.y,target.z-1));canvas.focus();
                return;
            }
        }else{
            const rect=canvas.getBoundingClientRect();
            point=scene.pick(x-rect.left,y-rect.top,m=>m.isVisible&&m.isEnabled()&&m.isPickable&&pickable.has(m))?.pickedPoint;
        }
        if(!point){message("Pick a visible surface on the model.");return;}
        if(points.length===2)clear();
        points.push(point.clone());frameKey="";instructions();
    }
    function init(){
        plan=new B.FreeCamera("Floor plan",new V(0,10,0),scene);
        plan.mode=B.Camera.ORTHOGRAPHIC_CAMERA;plan.minZ=.01;
        scene.onAfterRenderObservable.add(drawOverlay);
        new ResizeObserver(fitPlan).observe(canvas);
        for(const name of modes)$(name+"Tool").onclick=()=>activate(name);
        for(const id of ["walk","orbit","reset","vr","play","prev","next"])$(id).addEventListener("click",close,true);
        $("closeTool").onclick=close;
        $("routeUndo").onclick=()=>{route.stops.pop();refreshRoute();};
        $("routeFinish").onclick=()=>{
            const {commit,stops}=route;
            close();commit(stops);
        };
        $("clearMeasure").onclick=clear;
        $("units").onchange=()=>{frameKey="";};
        $("amount").oninput=()=>{sliderPending=true;};
        $("axis").onchange=()=>{reversed=false;$("amount").value="500";slice();};
        $("reverse").onclick=()=>{reversed=!reversed;slice();};
        $("floors").onchange=()=>{clear();slice();};
        $("zoomIn").onclick=()=>zoomPlan(1.25);$("zoomOut").onclick=()=>zoomPlan(.8);
        document.addEventListener("keydown",e=>{if(e.key==="Escape")close();});
        canvas.addEventListener("wheel",e=>{
            if(!isPlan())return;
            e.preventDefault();zoomPlan(e.deltaY<0?1.12:1/1.12);
        },{passive:false});
        canvas.addEventListener("pointerdown",e=>{
            if((!isPlan()&&!measuring)||e.button!==0)return;
            if(!e.isPrimary){drag=null;return;}
            drag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
            if(isPlan())canvas.setPointerCapture(e.pointerId);
        });
        canvas.addEventListener("pointermove",e=>{
            if(!drag||drag.id!==e.pointerId)return;
            const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
            if(!drag.moved&&Math.hypot(dx,dy)<5)return;
            drag.moved=true;
            if(isPlan()){
                plan.position.x-=2*plan.orthoRight*dx/canvas.clientWidth;
                plan.position.z-=2*plan.orthoTop*dy/canvas.clientHeight;
                drag.x=e.clientX;drag.y=e.clientY;
            }
        });
        canvas.addEventListener("pointerup",e=>{
            if(!drag||drag.id!==e.pointerId)return;
            const tap=!drag.moved;drag=null;
            if(tap)pick(e.clientX,e.clientY);
        });
        canvas.addEventListener("pointercancel",()=>{drag=null;});
        canvas.addEventListener("dblclick",e=>{if(kind)e.stopImmediatePropagation();},true);
    }
    return {init,loaded,close,mapRoute};
})();
