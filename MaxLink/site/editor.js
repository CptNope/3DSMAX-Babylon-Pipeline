"use strict";
// Each entry swaps its saved state with the current state. This keeps redo
// symmetrical even for gestures whose final value is known only on pointer-up.
const editLog=(()=>{
    const past=[],future=[];
    let restoring=false;
    function update(){
        for(const id of ["undoEdit","objectUndo","assetUndo"])$(id).disabled=!past.length;
        for(const id of ["redoEdit","objectRedo","assetRedo"])$(id).disabled=!future.length;
        $("undoEdit").title=past.length?"Undo "+past.at(-1).label+" (Ctrl+Z)":"Undo (Ctrl+Z)";
        $("redoEdit").title=future.length?"Redo "+future.at(-1).label+" (Ctrl+Shift+Z)":"Redo (Ctrl+Shift+Z)";
    }
    function clear(){past.length=future.length=0;update();}
    function store(label,state,read,apply){
        if(restoring)return;
        past.push({label,state,read,apply});
        if(past.length>30)past.shift();
        future.length=0;update();
    }
    function step(redo=false){
        const from=redo?future:past,to=redo?past:future;
        if(!from.length||busy||library.dragging()||sceneObjects.dragging())return;
        const entry=from.at(-1),state=entry.read();
        film.pauseDock();
        restoring=true;
        try{
            entry.apply(entry.state);entry.state=state;
            from.pop();to.push(entry);update();
        }finally{restoring=false;}
    }
    function init(){
        for(const id of ["undoEdit","objectUndo","assetUndo"])$(id).onclick=()=>step();
        for(const id of ["redoEdit","objectRedo","assetRedo"])$(id).onclick=()=>step(true);
        clear();
    }
    function list(){
        return {index:past.length,items:[...past,...future.slice().reverse()].map(e=>e.label)};
    }
    return {init,store,clear,step,list};
})();

const editor=(()=>{
    let enabled=false,visible=false,previousTree=true,full=false;
    const homes=new Map();
    function properties(show){
        if(show){
            for(const el of [$("look"),$("lightControl"),$("shade").parentElement,$("renderPanel")]){
                const mark=document.createComment("review control");
                el.before(mark);homes.set(el,mark);$("sceneProperties").append(el);
            }
        }else{
            for(const [el,mark] of homes)mark.replaceWith(el);
            homes.clear();
        }
        $("sceneProperties").hidden=!show;
    }
    const compact=()=>matchMedia("(max-width:940px)").matches;
    const tag=(type,text)=>{const el=document.createElement(type);el.textContent=text;return el;};
    function panel(id){
        if(visible&&matchMedia("(max-width:680px)").matches)setTimeline(false);
        document.body.dataset.editorPanel=id;
        $("showTree").setAttribute("aria-pressed",String(id==="scene"));
        $("showProps").setAttribute("aria-pressed",String(id==="properties"));
    }
    function source(){
        if(!current)return;
        $("sourceMode").dataset.live=String(!current.static&&follow&&$("sync").textContent==="Watching folder");
        $("sourceMode").textContent=current.static?"Snapshot":!follow?"Sync paused":
            $("sync").textContent==="Watching folder"?"Live · R"+current.revision:$("sync").textContent;
    }
    function setTimeline(on){
        if(visible===on)return;
        visible=on;film.dock(on);
        $("editorTimeline").setAttribute("aria-pressed",String(visible));
        document.body.classList.toggle("hasTimeline",visible);
        requestAnimationFrame(()=>{engine.resize();if(visible)film.timelineSize();});
    }
    const toggleTimeline=()=>setTimeline(!visible);
    function info(title){
        film.pauseDock();
        const dialog=$("editorInfo"),body=$("editorContent");
        body.replaceChildren();$("editorInfoName").textContent=title;
        if(!dialog.open)dialog.showModal();
        return body;
    }
    function action(body,label,fn){
        const button=tag("button",label);
        button.onclick=()=>{$("editorInfo").close();fn();};
        body.append(button);return button;
    }
    function history(){
        const body=info("Edit history"),{items,index}=editLog.list();
        body.append(tag("p","Choose a point to undo or redo changes. History resets when you load a project or model revision."));
        const steps=tag("div","");steps.id="historySteps";body.append(steps);
        ["Starting state",...items].forEach((name,i)=>{
            const button=action(steps,i+" · "+name,()=>{
                for(let n=0;n<Math.abs(index-i);n++)editLog.step(i>index);
            });
            button.disabled=i===index;
            if(i===index)button.append(tag("b","Current"));
            if(i>index)button.className="undone";
        });
        steps.children[index].scrollIntoView({block:"nearest"});
    }
    function explainSource(){
        const body=info(current.static?"Published snapshot":"Local live preview");
        body.append(tag("p",current.static?"This project shows a published export. Changes in 3ds Max appear after the site is rebuilt and published.":
            "The bridge watches exported GLBs. The viewer checks for updates every 1.5 seconds. Leave the timeline paused and close dialogs to receive updates."));
        body.append(tag("p","For live review, run Start Preview.cmd on the design computer. In 3ds Max, run max/MaxLink.py and turn on Sync full scene on save. Also sync after edits settle is experimental."));
        body.append(tag("p","Object changes, removals and project files belong to one model revision. Save your configuration before switching revisions."));
        if(!current.static)action(body,follow?"Pause sync":"Resume sync",()=>{$("follow").click();source();});
    }
    function keys(){
        const body=info("Editor shortcuts");
        if(compact()){
            const row=tag("div","");row.className="inline";body.append(row);
            action(row,"History",history);action(row,"Source",explainSource);
            action(row,"Save / load",()=>workspace.open());
            if(document.fullscreenEnabled)action(row,"Full screen",fullscreen);
        }
        for(const [key,command] of [
            ["W / E / R","Move, rotate or scale"],["F","Frame selection"],["Shift + click","Add or remove an object"],
            ["Ctrl + D","Duplicate selection"],["Delete","Remove selection"],["Ctrl + Z","Undo"],
            ["Ctrl + Shift + Z / Ctrl + Y","Redo"],["Ctrl + S","Save / load project"],
            ["T","Show or hide timeline"],["Space","Play or pause timeline"],["Esc","Clear selection or exit editor"]
        ]){
            const row=tag("div","");row.className="keyRow";
            row.append(tag("kbd",key),tag("span",command));body.append(row);
        }
        body.append(tag("p","On Mac, use Command in place of Ctrl."));
    }
    function rebind(){
        if(!enabled)return;
        const dock=visible;
        setTimeline(false);
        $("editorTitle").textContent=current.title;
        $("editorCamera").replaceChildren(...presentation.views().map((v,i)=>new Option(v.name,i)));
        $("editorCamera").value=$("shots").value==="shared"?"0":$("shots").value;
        library.switchMode("edit");
        if(scene.activeCamera===walk){
            const p=presentation.currentPose("Editor");
            presentation.apply({...p,mode:"orbit"});
        }
        if(dock)setTimeline(true);
        source();
    }
    function open(){
        if(enabled||!current||navigating||film.running())return;
        if(client.presenting())$("present").click();
        presentation.stop();inspection.close();audit.close();study.close();study.collapse();pins.cancel();
        previousTree=$("hierarchy").open;$("hierarchy").open=true;
        $("editorRail").append($("hierarchy"),$("removed"),$("selectionBar"));
        enabled=true;document.body.classList.add("authoring");
        for(const id of ["editorBar","editorRail","editorTabs","editorView"])$(id).hidden=false;
        $("shelfName").textContent="Properties";
        $("objectMode").textContent="Inspect";
        properties(true);panel("scene");
        library.show();rebind();
        setTimeline(!compact()&&innerHeight>=680);
        canvas.focus();engine.resize();
    }
    function exit(){
        if(!enabled)return;
        setTimeline(false);enabled=false;properties(false);
        if(full&&document.fullscreenElement)document.exitFullscreen().catch(()=>{});
        document.body.classList.remove("authoring");
        delete document.body.dataset.editorPanel;
        $("objectFields").prepend($("hierarchy"),$("removed"),$("selectionBar"));
        $("hierarchy").open=previousTree;
        for(const id of ["editorBar","editorRail","editorTabs","editorView","selectionDetails"])$(id).hidden=true;
        $("shelfName").textContent="Asset library";$("objectMode").textContent="Edit";
        library.close();
        canvas.focus();engine.resize();
    }
    function loaded(data,first){
        if(enabled)rebind();
        else if(first&&new URLSearchParams(location.hash.slice(1)).get("editor")==="1")open();
    }
    async function fullscreen(){
        try{
            if(document.fullscreenElement)await document.exitFullscreen();
            else{await document.documentElement.requestFullscreen();full=true;}
        }catch{$("editorFull").title="Full screen unavailable in this browser";}
    }
    function floatTimeline(){
        const el=$("timeline"),floating=el.classList.toggle("floating");
        $("timelineFloat").textContent=floating?"Dock":"Undock";
        el.style.removeProperty("left");el.style.removeProperty("top");
        film.timelineSize();
    }
    function dragTimeline(){
        const el=$("timeline"),head=el.querySelector(".timelineHead");
        let drag;
        head.addEventListener("pointerdown",e=>{
            if(!enabled||!el.classList.contains("floating")||e.button!==0||e.target.closest("button"))return;
            const rect=el.getBoundingClientRect();
            drag={id:e.pointerId,x:e.clientX-rect.left,y:e.clientY-rect.top};
            head.setPointerCapture(e.pointerId);
        });
        head.addEventListener("pointermove",e=>{
            if(!drag||drag.id!==e.pointerId)return;
            el.style.left=Math.max(0,Math.min(innerWidth-el.offsetWidth,e.clientX-drag.x))+"px";
            el.style.top=Math.max(0,Math.min(innerHeight-el.offsetHeight,e.clientY-drag.y))+"px";
        });
        head.addEventListener("lostpointercapture",()=>{drag=null;});
        window.addEventListener("resize",()=>{
            if(enabled&&el.classList.contains("floating")){
                el.style.removeProperty("left");el.style.removeProperty("top");
            }
        });
    }
    function shortcut(e){
        if(!enabled||busy||e.altKey||e.isComposing||e.target.closest?.("input,textarea,select,[contenteditable]")||
            document.querySelector("dialog[open]:not(.dockedTimeline)")||sceneObjects.dragging()||library.dragging())return;
        const ctrl=e.ctrlKey||e.metaKey,key=e.key.toLowerCase();
        const edit=id=>()=>{
            if($("objectFields").hidden)library.switchMode("edit");
            if(!$("objectControls").hidden)$(id).click();
        };
        const fn=ctrl?({z:()=>editLog.step(e.shiftKey),y:()=>editLog.step(true),s:()=>workspace.open(),d:edit("objectCopy")})[key]:
            ({w:edit("translateHandle"),e:edit("rotateHandle"),r:edit("scaleHandle"),f:edit("objectFocus"),
             delete:edit("objectDelete"),backspace:edit("objectDelete"),t:toggleTimeline,"?":keys,
             " ":()=>{if(!visible)setTimeline(true);$("timelinePlay").click();},
             escape:()=>{if(!$("clearPick").disabled)$("clearPick").click();else exit();}})[key];
        if(typeof fn!=="function")return;
        e.preventDefault();e.stopImmediatePropagation();
        if(!e.repeat)fn();
    }
    function init(){
        editLog.init();dragTimeline();
        $("hierarchy").ontoggle=()=>{if(enabled&&!$("hierarchy").open)$("hierarchy").open=true;};
        const propertyValues=new Map();
        const read=el=>el.type==="checkbox"?el.checked:el.value;
        for(const id of ["look","shade","lightPreset"]){
            const el=$(id);
            for(const event of ["focus","pointerdown"])el.addEventListener(event,()=>propertyValues.set(el,read(el)));
            el.addEventListener("change",()=>{
                if(!enabled||!propertyValues.has(el)||propertyValues.get(el)===read(el))return;
                editLog.store("Change scene settings",propertyValues.get(el),()=>read(el),value=>{
                    if(el.type==="checkbox")el.checked=value;else el.value=value;
                    propertyValues.set(el,value);
                    el.dispatchEvent(new Event("change"));
                });
                propertyValues.set(el,read(el));
            });
        }
        $("editorTool").onclick=open;$("editorExit").onclick=exit;
        $("editorFull").hidden=!document.fullscreenEnabled;$("editorFull").onclick=fullscreen;
        document.addEventListener("fullscreenchange",()=>{if(!document.fullscreenElement)full=false;});
        $("editorKeys").onclick=$("showKeys").onclick=keys;
        $("historyOpen").onclick=history;
        $("editorInfoClose").onclick=()=>$("editorInfo").close();
        $("editorTimeline").onclick=toggleTimeline;$("timelineFloat").onclick=floatTimeline;
        $("showTree").onclick=()=>panel("scene");$("showProps").onclick=()=>panel("properties");
        $("editorSave").onclick=()=>{film.pauseDock();workspace.open();};
        $("editorVideo").onclick=()=>{exit();$("videoTool").click();};
        $("editorFrame").onclick=()=>{film.pauseDock();$("objectFocus").click();};
        $("sourceMode").onclick=explainSource;
        new MutationObserver(source).observe($("sync"),{childList:true});
        $("editorCamera").onchange=e=>{
            film.pauseDock();
            presentation.visit(Number(e.target.value));
            film.selectDock(Number(e.target.value));
            if(scene.activeCamera===walk)presentation.apply({...presentation.currentPose("Editor"),mode:"orbit"});
        };
        $("timeline").addEventListener("pointerdown",e=>{if(enabled)e.stopPropagation();});
        canvas.addEventListener("pointerdown",()=>{if(enabled)film.pauseDock();},true);
        window.addEventListener("keydown",shortcut,true);
        window.addEventListener("hashchange",()=>{
            if(new URLSearchParams(location.hash.slice(1)).get("editor")==="1")open();
        });
    }
    return {init,loaded,rebind,open,exit,panel,toggleTimeline,active:()=>enabled};
})();
