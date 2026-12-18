"use strict";
// A separate shot list references tour views, leaving the original tour intact.
const film=(()=>{
    let shots=[],run=null,live=null,key="",refs=[],custom=false;
    const status=text=>$("filmStatus").textContent=text;
    const views=()=>presentation.views();
    // Blueprint's named cameras sit in separate rooms. Interpolating across
    // that list cuts through walls. User-authored paths retain smooth moves.
    const make=view=>({view,hold:1.5,move:3.5,ease:current?.showcase==="blueprint"&&view<presentation.fixedCount()?"cut":"smooth"});
    const valid=s=>s&&Number.isInteger(s.view)&&!!views()[s.view]&&
        ["smooth","linear","cut"].includes(s.ease)&&[s.hold,s.move].every(x=>Number.isFinite(x)&&x>=.5&&x<=15);
    const usable=a=>Array.isArray(a)&&a.length>=2&&a.length<=40&&a.every(valid);
    const span=(s,i)=>s.hold+(i===shots.length-1||s.ease==="cut"?0:s.move);
    const total=()=>shots.reduce((sum,s,i)=>sum+span(s,i),0);
    const mime=()=>$("filmFormat").value;
    function sync(){
        const list=views();
        if(!custom)shots=list.map((v,i)=>make(i));
        else if(refs.length){
            shots=shots.map(s=>({...s,view:list.indexOf(refs[s.view])})).filter(s=>s.view>=0);
            if(shots.length<2){custom=false;shots=list.map((v,i)=>make(i));}
        }
        refs=list;
    }
    function load(data,first){
        key=data.static?"maxlink:film:1:"+JSON.stringify([location.pathname,data.hash]):
            "maxlink:film:2:"+projectKey(data);
        if(first){
            refs=[];custom=false;
            let saved;
            try{saved=JSON.parse(localStorage.getItem(key));}catch{}
            shots=usable(saved)?saved:data.review?.sequence;
            custom=usable(shots);
        }
        sync();
    }
    function update(){
        previous=snapshot();
        $("clipAdd").disabled=shots.length>=40;
        $("clipRemove").disabled=shots.length<=2;
        $("filmDuration").textContent=total().toFixed(1)+" s";
        $("filmAdd").disabled=shots.length>=40;
        $("filmPlay").disabled=shots.length<2;
        $("liveRecord").disabled=!canvas.captureStream||!mime();
        $("filmRecord").disabled=shots.length<2||$("liveRecord").disabled;
        $("mapRoute").disabled=views().length>38;
        $("mapRoute").title=$("mapRoute").disabled?"Remove saved views to free at least two stops.":"";
        try{
            if(custom)localStorage.setItem(key,JSON.stringify(shots));
            else localStorage.removeItem(key);
        }catch{status("Browser storage unavailable. Export tour settings to keep edits.");}
    }
    let previous="";
    const snapshot=()=>JSON.stringify({shots,custom});
    function change(reset=false){
        custom=!reset;
        if(previous&&previous!==snapshot()){
            editLog.store("Edit camera sequence",previous,snapshot,state=>{
                ({shots,custom}=JSON.parse(state));
                draw();
                if(timeline){pauseTimeline();drawTimeline(Math.min(timeline.time,total()));}
            });
        }
        update();
    }
    function draw(){
        const list=$("filmList");list.replaceChildren();
        shots.forEach((shot,i)=>{
            const row=document.createElement("div");row.className="shot";
            const label=document.createElement("b");label.textContent=i+1;row.append(label);
            function field(title,el){
                const wrap=document.createElement("label");wrap.textContent=title;wrap.append(el);
                el.setAttribute("aria-label",title+" "+(i+1));row.append(wrap);
            }
            const select=document.createElement("select");
            views().forEach((v,j)=>select.add(new Option(v.name,j)));
            select.value=shot.view;select.onchange=()=>{shot.view=Number(select.value);change();};
            field("View",select);
            function seconds(name,title){
                const input=document.createElement("input");input.type="number";input.min=.5;input.max=15;
                input.step=.5;input.value=shot[name];
                input.onchange=()=>{
                    input.value=shot[name]=Math.min(15,Math.max(.5,Number(input.value)||.5));change();
                };
                field(title,input);return input;
            }
            seconds("hold","Hold");
            const transition=document.createElement("select");
            for(const k of ["smooth","linear","cut"])transition.add(new Option(k[0].toUpperCase()+k.slice(1),k));
            transition.value=shot.ease;field("Transition",transition);
            const move=seconds("move","Move");
            transition.disabled=i===shots.length-1;
            move.disabled=transition.disabled||shot.ease==="cut";
            transition.onchange=()=>{
                shot.ease=transition.value;move.disabled=shot.ease==="cut";change();
            };
            const actions=document.createElement("div");actions.className="inline";
            function action(text,title,disabled,fn){
                const btn=document.createElement("button");btn.textContent=text;btn.disabled=disabled;
                btn.setAttribute("aria-label",title+" shot "+(i+1));btn.title=title;
                btn.onclick=()=>{fn();change();draw();};actions.append(btn);
            }
            action("↑","Raise",!i,()=>shots.splice(i-1,0,shots.splice(i,1)[0]));
            action("↓","Lower",i===shots.length-1,()=>shots.splice(i+1,0,shots.splice(i,1)[0]));
            action("×","Remove",shots.length<=2,()=>shots.splice(i,1));
            row.append(actions);list.append(row);
        });
        update();
    }
    function open(){
        if(!current||busy||navigating||run||live)return;
        library.close();
        presentation.stop();inspection.close();study.close();pins.cancel();study.collapse();
        sync();status(!mime()||!canvas.captureStream?"Recording unavailable here. Preview or try desktop Chrome.":"");
        draw();$("filmDialog").showModal();
    }
    function useRoute(points){
        const offset=views().length;
        const route=points.map((p,i)=>{
            const before=points[i-1],after=points[i+1];
            const heading=(a,b)=>{const d=b.subtract(a);d.y=0;return d.normalize();};
            const next=after?heading(p,after):heading(before,p);
            const dir=before?heading(before,p).add(next):next;
            const aim=dir.lengthSquared()<.001?next:dir.normalize();
            return {name:"Route "+(offset+i+1),mode:"walk",eye:p.asArray(),target:p.add(aim.scale(3)).asArray()};
        });
        if(!presentation.appendRoute(route))return;
        refs=views();custom=true;
        shots=points.map((p,i)=>({
            view:offset+i,hold:i===0||i===points.length-1?1:.5,ease:"linear",
            move:points[i+1]?Math.max(.5,Math.min(15,Math.round(V.Distance(p,points[i+1])/1.25*2)/2)):1
        }));
        open();
        status("Route saved as views. Preview for walls and tight turns. Choose Cut to skip a crossing.");
    }
    function pose(time){
        let i=0;
        while(i<shots.length-1&&time>=span(shots[i],i)){time-=span(shots[i],i);i++;}
        const s=shots[i],a=refs[s.view],b=refs[shots[i+1]?.view];
        const t=!b||s.ease==="cut"?0:Math.max(0,Math.min(1,(time-s.hold)/s.move));
        const u=s.ease==="smooth"?t*t*(3-2*t):t;
        const eye=v=>V.FromArray(v.eye);
        const dir=v=>V.FromArray(v.target).subtract(eye(v)).normalize();
        const start=eye(a),point=u?V.Lerp(start,eye(b),u):start;
        let direction=dir(a);
        if(u){
            const end=dir(b),dot=V.Dot(direction,end);
            if(dot<-.9999){
                const side=V.Cross(direction,Math.abs(direction.y)>.9?B.Axis.X:B.Axis.Y).normalize();
                direction=direction.scale(Math.cos(u*Math.PI)).add(side.scale(Math.sin(u*Math.PI)));
            }else if(dot>.9999)direction=V.Lerp(direction,end,u).normalize();
            else{
                const angle=Math.acos(dot);
                direction=direction.scale(Math.sin((1-u)*angle)).add(end.scale(Math.sin(u*angle))).normalize();
            }
        }
        walk.position.copyFrom(point);walk.setTarget(point.add(direction));
        walk.cameraDirection.setAll(0);walk.cameraRotation.set(0,0);
    }
    // The dock uses the same shots and interpolation as the encoder. The playhead
    // is transient. Only shot edits are written to the existing sequence.
    let timeline=null;
    const atShot=i=>shots.slice(0,i).reduce((t,s,j)=>t+span(s,j),0);
    function pauseTimeline(){
        timeline.last=null;$("timelinePlay").textContent="Play";
    }
    function seek(value,follow=true){
        const time=timeline.time=Math.min(total(),Math.max(0,value));
        const track=$("timelineTrack"),scroller=$("timelineScroll");
        let index=0,start=0;
        while(index<shots.length-1&&time>=start+span(shots[index],index)){
            start+=span(shots[index],index);index++;
        }
        $("timelineSeek").max=total();$("timelineSeek").value=time;
        $("timelineTime").textContent=time.toFixed(1)+" / "+total().toFixed(1)+" s";
        $("timelineName").textContent=refs[shots[index].view].name;
        const x=time*timeline.pixels;
        track.style.setProperty("--cursor",x+"px");
        if(follow&&(x<scroller.scrollLeft||x>scroller.scrollLeft+scroller.clientWidth-4))
            scroller.scrollLeft=Math.max(0,x-scroller.clientWidth*.3);
        if(index!==timeline.index){
            timeline.index=index;
            const s=shots[index],last=index===shots.length-1;
            for(const [j,el] of [...track.children].entries())el.classList.toggle("current",index===j);
            $("timelineView").value=s.view;$("timelineEase").value=s.ease;
            $("timelineHold").value=s.hold;$("timelineMove").value=s.move;
            $("timelineEarlier").disabled=index===0;
            $("timelineLater").disabled=$("timelineEase").disabled=last;
            $("timelineMove").disabled=last||s.ease==="cut";
        }
        if(timeline.preserve)return;
        pose(time);
        if(timeline.editor){
            const point=walk.position.clone();
            walk.getViewMatrix(true);
            presentation.apply({mode:"orbit",eye:point.asArray(),target:point.add(walk.getForwardRay().direction.scale(3)).asArray()});
        }
    }
    function drawTimeline(time){
        const track=$("timelineTrack");
        const px=timeline.pixels=Math.max(42,($("timelineScroll").clientWidth-2)/total());
        track.replaceChildren();
        shots.forEach((s,i)=>{
            const clip=document.createElement("div"),start=atShot(i);
            const name=refs[s.view].name;
            const label=document.createElement("button");
            label.textContent=(i+1)+" · "+name;
            label.title=name+" · "+start.toFixed(1)+" s";
            label.onclick=()=>{pauseTimeline();seek(start);};
            clip.append(label);
            for(const field of ["hold","move"]){
                if(field==="move"&&(s.ease==="cut"||i===shots.length-1))continue;
                const part=document.createElement("div"),grip=document.createElement("span");
                part.className=field;
                const size=()=>{
                    part.style.width=s[field]*px+"px";
                    const name=field==="hold"?"Hold":"Move";
                    part.dataset.text=s[field]*px>=72?name+" "+s[field]+"s":s[field]*px>=41?s[field]+"s":"";
                };
                size();
                part.title=(field==="hold"?"Hold":"Move")+" · "+s[field]+" s";
                part.onclick=e=>{
                    if(e.target===grip)return;
                    pauseTimeline();seek(start+(field==="move"?s.hold:0)+e.offsetX/px);
                };
                grip.title="Drag to adjust "+field;
                grip.onpointerdown=e=>{
                    if(e.button!==0||!e.isPrimary)return;
                    e.preventDefault();pauseTimeline();seek(start,false);
                    const initial=s[field],origin=e.clientX;
                    grip.setPointerCapture(e.pointerId);
                    grip.onpointermove=event=>{
                        if(event.pointerId!==e.pointerId)return;
                        const seconds=Math.round((initial+(event.clientX-origin)/px)*2)/2;
                        s[field]=Math.max(.5,Math.min(15,seconds));
                        size();
                        $(field==="hold"?"timelineHold":"timelineMove").value=s[field];
                        seek(start,false);
                    };
                    grip.onlostpointercapture=()=>{
                        grip.onpointermove=null;
                        if(!timeline)return;
                        if(initial!==s[field])change();
                        drawTimeline(start);
                    };
                    grip.onpointercancel=()=>{s[field]=initial;};
                };
                part.append(grip);clip.append(part);
            }
            track.append(clip);
        });
        timeline.index=-1;seek(time);
    }
    function timelineSize(){
        if(!timeline)return;
        if(timeline.editor)timeline.preserve=true;
        else document.body.style.setProperty("--dock",$("timeline").offsetHeight+"px");
        engine.resize();
        drawTimeline(timeline.time);
        timeline.preserve=false;
    }
    function dock(open){
        const el=$("timeline");
        if(!open){
            if(!timeline?.editor)return;
            pauseTimeline();timeline=null;el.close();el.classList.remove("dockedTimeline","floating");
            el.style.removeProperty("left");el.style.removeProperty("top");
            $("timelineDone").textContent="Back to shots";
            for(const id of ["clipAdd","clipRemove","timelineFloat"])$(id).hidden=true;
            return;
        }
        sync();update();
        if(!shots.length)return;
        const first=shots.findIndex(s=>s.view===Number($("editorCamera").value));
        timeline={editor:true,time:atShot(Math.max(0,first)),last:null};
        $("timelineView").replaceChildren(...refs.map((v,i)=>new Option(v.name,i)));
        el.classList.add("dockedTimeline");el.show();
        $("timelineDone").textContent="Hide";
        for(const id of ["clipAdd","clipRemove","timelineFloat"])$(id).hidden=false;
        $("timelineFloat").textContent="Undock";
        pauseTimeline();timelineSize();
    }
    function selectDock(view){
        if(!timeline?.editor)return;
        const index=shots.findIndex(s=>s.view===view);
        if(index<0)return;
        timeline.preserve=true;seek(atShot(index));timeline.preserve=false;
    }
    function pauseDock(){if(timeline?.editor&&timeline.last!==null)pauseTimeline();}
    function openTimeline(){
        if(!shots.length||run||live)return;
        timeline={before:presentation.currentPose("Return"),time:0,last:null};
        $("filmDialog").close();document.body.classList.add("editingFilm");
        mode(walk);walk.detachControl();
        $("timelineView").replaceChildren(...refs.map((v,i)=>new Option(v.name,i)));
        $("timeline").showModal();pauseTimeline();timelineSize();
    }
    function closeTimeline(){
        if(!timeline)return;
        const before=timeline.before;
        timeline=null;$("timeline").close();
        document.body.classList.remove("editingFilm");document.body.style.removeProperty("--dock");
        engine.resize();walk.attachControl(canvas,true);presentation.apply(before);
        draw();$("filmDialog").showModal();
    }
    function timelineControls(){
        $("timelineOpen").onclick=openTimeline;
        $("timelineDone").onclick=()=>timeline?.editor?editor.toggleTimeline():closeTimeline();
        $("clipAdd").onclick=()=>{
            pauseTimeline();
            const i=timeline.index+1;
            shots.splice(i,0,make(Number($("editorCamera").value)));
            change();drawTimeline(atShot(i));
        };
        $("clipRemove").onclick=()=>{
            pauseTimeline();
            const i=timeline.index;
            shots.splice(i,1);change();drawTimeline(atShot(Math.min(i,shots.length-1)));
        };
        $("timeline").oncancel=e=>{e.preventDefault();closeTimeline();};
        $("timelineSeek").oninput=e=>{pauseTimeline();seek(Number(e.target.value));};
        $("timelinePlay").onclick=()=>{
            if(timeline.last!==null)return pauseTimeline();
            if(timeline.time===total())seek(0);
            timeline.last=performance.now();$("timelinePlay").textContent="Pause";
        };
        for(const [id,field] of [["View","view"],["Hold","hold"],["Move","move"],["Ease","ease"]]){
            const el=$("timeline"+id);
            el.onfocus=()=>{if(timeline)pauseTimeline();};
            el.onchange=()=>{
                const i=timeline.index;
                shots[i][field]=field==="ease"?el.value:field==="view"?Number(el.value):
                    Math.max(.5,Math.min(15,Number(el.value)||.5));
                change();drawTimeline(atShot(i));
            };
        }
        for(const [id,step] of [["Earlier",-1],["Later",1]])$("timeline"+id).onclick=()=>{
            pauseTimeline();
            const i=timeline.index;
            shots.splice(i+step,0,shots.splice(i,1)[0]);
            change();drawTimeline(atShot(i+step));
        };
        window.addEventListener("resize",timelineSize);
        document.addEventListener("visibilitychange",()=>{if(document.hidden&&timeline)pauseTimeline();});
    }
    function finish(cancelled=false){
        if(!run)return;
        const job=run;run=null;job.cancelled=cancelled;
        if(job.recorder&&job.recorder.state!=="inactive")job.recorder.stop();
        else job.stream?.getTracks().forEach(t=>t.stop());
        document.body.classList.remove("filming");
        if(job.height){
            document.body.classList.remove("fixedFilm");
            engine.resize();
        }
        for(const el of document.querySelectorAll("header,aside,.bar,#tour,#view,#finishes"))el.inert=false;
        $("filming").hidden=true;
        walk.attachControl(canvas,true);
        presentation.apply(job.before);
        if(!job.recorder||cancelled){if(!$("filmDialog").open)$("filmDialog").showModal();status(cancelled?"Sequence cancelled.":"Preview complete.");}
    }
    function download(recorder,parts){
        if(!parts.length){$("reviewStatus").textContent="Recording was empty. Try a shorter sequence.";return;}
        const link=document.createElement("a");
        link.download="MaxLink-walkthrough."+(recorder.mimeType.includes("mp4")?"mp4":"webm");
        link.href=URL.createObjectURL(new Blob(parts,{type:recorder.mimeType}));
        link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    }
    // Free walking uses the current canvas and leaves WASD, mouse and touch active.
    function stopLive(){
        const job=live;if(!job)return;
        live=null;
        if(job.recorder.state!=="inactive")job.recorder.stop();
        clearInterval(job.timer);
        $("stopLive").hidden=true;
        document.body.classList.remove("liveCapture");
        for(const el of document.querySelectorAll("header,aside,.bar,#tour,#finishes"))el.inert=false;
        if(document.pointerLockElement===canvas)document.exitPointerLock();
    }
    // Scale the bitrate with the actual drawing buffer, including high-DPI
    // and viewer-sized recordings. Preserve fine grilles and moving fabrics.
    function videoRate(){
        const pixels=engine.getRenderWidth()*engine.getRenderHeight();
        return Math.round(Math.min(64000000,Math.max(10000000,pixels*12)));
    }
    function recordLive(){
        let stream;
        try{
            stream=canvas.captureStream(30);
            const recorder=new MediaRecorder(stream,{mimeType:mime(),videoBitsPerSecond:videoRate()});
            const parts=[],started=performance.now();
            const job={recorder};
            recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data);};
            recorder.onerror=()=>{job.failed=true;if(live===job)stopLive();};
            recorder.onstop=()=>{
                stream.getTracks().forEach(t=>t.stop());
                if(job.failed){open();status("Recording stopped by the browser. Try another format.");}
                else download(recorder,parts);
            };
            recorder.start(1000);live=job;
            $("filmDialog").close();
            if(scene.activeCamera!==walk)$("walk").click();
            document.body.classList.add("liveCapture");
            for(const el of document.querySelectorAll("header,aside,.bar,#tour,#finishes"))el.inert=true;
            const clock=()=>{
                const seconds=Math.floor((performance.now()-started)/1000);
                $("stopLive").textContent="Stop recording · "+Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
            };
            clock();job.timer=setInterval(clock,500);$("stopLive").hidden=false;canvas.focus();
        }catch{
            stopLive();stream?.getTracks().forEach(t=>t.stop());
            status("Could not record. Try another format or browser.");
        }
    }
    function start(record){
        if(run||!usable(shots))return;
        const job={elapsed:0,prepared:0,before:presentation.currentPose("Return"),last:null,started:performance.now(),
            height:Number($("filmSize").value)};
        try{
            run=job;
            if(job.height){
                const width=job.height*16/9;
                document.body.classList.add("fixedFilm");
                engine.setSize(width,job.height,true);
                if(engine.getRenderWidth()!==width||engine.getRenderHeight()!==job.height)throw Error("Resolution unsupported");
            }
            if(record){
                job.stream=canvas.captureStream(30);
                const recorder=job.recorder=new MediaRecorder(job.stream,{mimeType:mime(),
                    videoBitsPerSecond:videoRate()});
                const parts=[];
                recorder.onstart=()=>{job.ready=true;};
                recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data);};
                recorder.onerror=()=>{if(run===job){finish(true);status("Recording stopped by the browser.");}};
                recorder.onstop=()=>{
                    job.stream.getTracks().forEach(t=>t.stop());
                    if(job.cancelled)return;
                    download(recorder,parts);
                };
            }
            $("filmDialog").close();
            document.body.classList.add("filming");$("filming").hidden=false;
            for(const el of document.querySelectorAll("header,aside,.bar,#tour,#view,#finishes"))el.inert=true;
            mode(walk);walk.detachControl();pose(0);
            $("filmTime").textContent="Preparing…";
        }catch{
            if(run)finish(true);
            job.stream?.getTracks().forEach(t=>t.stop());
            status("Could not start capture. Try a smaller size or another format.");
        }
    }
    function tick(){
        if(timeline&&timeline.last!==null){
            const now=performance.now();
            seek(timeline.time+(now-timeline.last)/1000);
            timeline.last=now;
            if(timeline.time===total())pauseTimeline();
        }
        if(!run)return;
        const now=performance.now();
        if(run.last===null){
            const waiting=($("look").value==="hdr"&&!scene.environmentTexture)||
                (current.showcase==="blueprint"&&!$("loading").hidden);
            if(!waiting&&!run.starting&&scene.isReady())run.prepared++;
            if(waiting||(!run.starting&&run.prepared<3)){
                if(now-run.started>20000){finish(true);status("Scene still loading. Try again after it has settled.");}
                return;
            }
            if(run.recorder&&!run.ready){
                if(now-run.started>25000){finish(true);status("The video encoder did not start.");return;}
                if(!run.starting){
                    run.starting=true;
                    try{run.recorder.start(1000);}catch{finish(true);status("Video capture unavailable.");}
                }
                return;
            }
        }else run.elapsed+=(now-run.last)/1000;
        run.last=now;
        if(run.elapsed>=total()){finish();return;}
        pose(run.elapsed);
        $("filmTime").textContent=(run.recorder?"Recording ":"Preview ")+run.elapsed.toFixed(1)+" / "+total().toFixed(1)+" s";
    }
    function init(){
        if(typeof MediaRecorder!=="undefined"){
            for(const [name,candidates] of [["WebM",["video/webm;codecs=vp8","video/webm;codecs=vp9","video/webm"]],
                ["MP4",["video/mp4;codecs=avc1.42E01E","video/mp4"]]]){
                const type=candidates.find(v=>MediaRecorder.isTypeSupported(v));
                if(type)$("filmFormat").add(new Option(name,type));
            }
        }
        timelineControls();
        $("editFilm").onclick=$("videoTool").onclick=open;
        $("mapRoute").onclick=()=>{
            $("filmDialog").close();
            inspection.mapRoute(40-views().length,useRoute);
        };
        $("liveRecord").onclick=recordLive;
        $("stopLive").onclick=stopLive;
        $("filmFormat").onchange=update;
        $("filmClose").onclick=()=>$("filmDialog").close();
        $("filmAdd").onclick=()=>{shots.push(make(Math.max(0,$("shots").selectedIndex%refs.length)));change();draw();$("filmList").lastChild.scrollIntoView();};
        $("filmReset").onclick=()=>{custom=false;sync();change(true);draw();};
        $("filmPlay").onclick=()=>start(false);$("filmRecord").onclick=()=>start(true);
        $("filmCancel").onclick=()=>finish(true);
        document.addEventListener("keydown",e=>{if(live&&e.key==="Escape")stopLive();else if(run&&e.key==="Escape"){e.preventDefault();finish(true);}});
        document.addEventListener("visibilitychange",()=>{if(document.hidden){stopLive();finish(true);}});
    }
    function write(data){sync();if(custom&&usable(shots))data.sequence=shots;}
    function restore(sequence){
        refs=views();custom=!!sequence;shots=custom?sequence.map(s=>({...s})):refs.map((_,i)=>make(i));
        if($("filmDialog").open)draw();else update();
    }
    return {init,load,tick,write,restore,dock,selectDock,pauseDock,timelineSize,running:()=>!!timeline&&(!timeline.editor||timeline.last!==null)||!!run||!!live,fixed:()=>!!run?.height};
})();
