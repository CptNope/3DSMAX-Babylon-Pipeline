"use strict";
// Review files are deliberately separate from the publishable tour settings.
const pins=(()=>{
    const limit=80;
    let rows=[],key="",draft=null,placing=false,start=null,frame="";
    const message=s=>$("pinStatus").textContent=s;
    function cancel(){
        placing=false;start=null;$("pinHint").hidden=true;
        $("pinMode").setAttribute("aria-pressed","false");
        document.body.classList.remove("placing");
    }
    function clean(row){
        if(!row||typeof row.text!=="string"||!row.text.trim()||row.text.length>500||
            !Array.isArray(row.point)||row.point.length!==3||!row.point.every(x=>Number.isFinite(x)&&Math.abs(x)<1e8)||
            !presentation.valid(row.view)||typeof row.scheme!=="string"||
            row.scheme!==""&&![...$("scheme").options].some(o=>o.value===row.scheme))
            throw Error("Invalid review note.");
        const {eye,target,mode}=row.view;
        return {text:row.text.trim(),point:row.point,scheme:row.scheme,view:{name:"Review",eye,target,mode}};
    }
    function edit(row){
        if(navigating||busy)return;
        presentation.stop();inspection.close();cancel();study.collapse();
        if(row.scheme&&row.scheme!==$("scheme").value)study.select(row.scheme);
        presentation.apply(row.view);
        draft=row;
        $("pinDelete").hidden=!rows.includes(row);
        $("pinText").value=row.text;$("pinDialog").showModal();$("pinText").focus();
    }
    function redraw(){
        if(!rows.length||navigating)return;
        const matrix=scene.getTransformMatrix(),w=canvas.clientWidth,h=canvas.clientHeight;
        const signature=[w,h,...matrix.m].join(",");
        if(signature===frame)return;
        frame=signature;
        const viewport=new B.Viewport(0,0,w,h);
        for(const button of $("markers").children){
            const v=V.FromArray(rows[Number(button.dataset.index)].point);
            const p=V.Project(v,B.Matrix.IdentityReadOnly,matrix,viewport);
            button.hidden=p.z<0||p.z>1||p.x<0||p.x>w||p.y<0||p.y>h;
            button.style.left=p.x+"px";button.style.top=p.y+"px";
        }
    }
    function refresh(){
        frame="";
        $("pinCount").textContent=rows.length;
        $("savePins").disabled=!rows.length;
        $("markers").replaceChildren();$("pinRows").replaceChildren();
        rows.forEach((row,i)=>{
            const item=document.createElement("li"),link=document.createElement("button");
            link.textContent=(row.scheme?row.scheme+" · ":"")+row.text;link.onclick=()=>edit(row);
            item.append(link);$("pinRows").append(item);
            if(row.scheme&&row.scheme!==$("scheme").value)return;
            const pin=document.createElement("button");
            pin.textContent=i+1;pin.dataset.index=i;pin.title=row.text;
            pin.setAttribute("aria-label","Note "+(i+1)+". "+row.text);
            pin.hidden=true;pin.onclick=()=>edit(row);$("markers").append(pin);
        });
    }
    function persist(){
        refresh();
        try{localStorage.setItem(key,JSON.stringify(rows));message("Saved on this device.");}
        catch{message("Storage unavailable. Export before closing.");$("pinList").open=true;}
    }
    function load(data){
        const next=data.static?"maxlink:pins:1:"+JSON.stringify([location.pathname,data.hash]):
            "maxlink:pins:2:"+projectKey(data)+":"+data.hash;
        if(next!==key){
            key=next;rows=[];message("");
            try{rows=JSON.parse(localStorage.getItem(key)||"[]").slice(0,limit).map(clean);}
            catch{message("Could not restore saved notes.");}
        }
        refresh();
    }
    function checkpoint(){
        const read=()=>structuredClone(rows);
        editLog.store("Edit review notes",read(),read,value=>{rows=value;persist();});
    }
    function init(){
        scene.onAfterRenderObservable.add(redraw);
        $("pinMode").onclick=()=>{
            if(navigating||busy)return;
            if(placing){cancel();return;}
            if(rows.length>=limit){$("pinList").open=true;message("Up to 80 notes per revision.");return;}
            presentation.stop();inspection.close();study.close();study.collapse();
            placing=true;$("pinMode").setAttribute("aria-pressed","true");
            document.body.classList.add("placing");$("pinHint").hidden=false;
            $("pinHint").textContent="Tap a surface to add a note · Cancel";
        };
        $("pinHint").onclick=cancel;
        for(const id of ["vr","walk","orbit","reset","play"])$(id).addEventListener("click",cancel,true);
        document.addEventListener("keydown",e=>{if(e.key==="Escape")cancel();});
        canvas.addEventListener("pointerdown",e=>{
            start=placing&&e.isPrimary&&e.button===0?[e.clientX,e.clientY]:null;
        });
        canvas.addEventListener("pointerup",e=>{
            if(!placing||!start||Math.hypot(e.clientX-start[0],e.clientY-start[1])>5)return;
            const box=canvas.getBoundingClientRect();
            const hit=scene.pick(e.clientX-box.left,e.clientY-box.top);
            if(!hit?.pickedPoint){$("pinHint").textContent="Choose a model surface · Cancel";return;}
            edit({text:"",point:hit.pickedPoint.asArray(),scheme:$("scheme").value,view:presentation.currentPose("Review")});
        });
        $("pinCancel").onclick=()=>$("pinDialog").close();
        $("pinForm").onsubmit=e=>{
            e.preventDefault();
            const text=$("pinText").value.trim();
            if(!text){$("pinText").value="";$("pinText").reportValidity();return;}
            checkpoint();draft.text=text;
            if(!rows.includes(draft))rows.push(draft);
            persist();$("pinDialog").close();
        };
        $("pinDelete").onclick=()=>{
            if(!rows.includes(draft)||!confirm("Delete this note from this browser?"))return;
            checkpoint();rows=rows.filter(row=>row!==draft);persist();$("pinDialog").close();
        };
        $("savePins").onclick=()=>{
            const data={version:1,hash:current.hash,notes:rows};
            const link=document.createElement("a");
            link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
            link.download="maxlink-notes.json";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
        };
        $("loadPins").onclick=()=>$("pinFile").click();
        $("pinFile").onchange=async e=>{
            const file=e.target.files[0];e.target.value="";
            if(!file)return;
            try{
                if(file.size>512000)throw Error("File too large.");
                const data=JSON.parse(await file.text());
                if(data?.version!==1||data.hash!==current.hash)throw Error("Choose notes for this exact model revision.");
                if(!Array.isArray(data.notes)||data.notes.length>limit)throw Error("Expected up to 80 notes.");
                const merged=new Map([...rows,...data.notes.map(clean)].map(n=>[JSON.stringify(n),n]));
                if(merged.size>limit)throw Error("Up to 80 notes per model.");
                const count=merged.size-rows.length;
                if(count)checkpoint();
                rows=[...merged.values()];persist();
                if(!count)message("No new notes.");
            }catch(err){message(err instanceof SyntaxError?"Choose a MaxLink notes file.":err.message);}
        };
    }
    return {init,load,cancel,refresh,clean,read:()=>rows,restore:list=>{rows=list.map(clean);persist();}};
})();
