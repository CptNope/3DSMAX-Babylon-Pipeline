"use strict";
// A project file is a local, revision-bound edit document. It contains no
// asset URLs. Only the packaged catalog and the already loaded model are used.
const workspace=(()=>{
    const dialog=$("workspaceDialog");
    let prior=null,loading=false,revision="",bake=new URLSearchParams(location.hash.slice(1)).get("baked")!=="0";
    const say=text=>$("workspaceFeedback").textContent=text;
    const check=(ok,message="Invalid or incomplete project configuration.")=>{if(!ok)throw Error(message);};
    const controls=["look","lightPreset","sun","shade","envLevel","envAngle","glass","contact","room","wire",
        "adaptive","verticals","adapt","ev","firm","clientStart","includeLayers","time","units","quality","travel","filmSize","filmFormat"];
    const renderDefaults={autoResolution:true,renderQuality:"review",directSun:false,bearing:"70",elevation:"24"};
    if($("bounceLevel"))Object.assign(renderDefaults,{bounceLevel:"100",refine:"16",paneLight:true,...photo.defaults});
    controls.push(...Object.keys(renderDefaults));
    const value=el=>el.type==="checkbox"?el.checked:el.value;
    const prefix=()=>"maxlink:workspace:1:"+current.hash+":";
    const label=()=>$("workspaceName").value.trim()||current.title.slice(0,70);
    const limit=8*1024*1024;
    function capture(notes){
        const review=presentation.snapshot();film.write(review);
        const data={format:"MaxLink",version:1,hash:current.hash,name:label(),saved:new Date().toISOString(),
            tools:reviewTools.snapshot(),settings:Object.fromEntries(controls.map(k=>[k,value($(k))])),baked:bake,hidden:audit.hidden(),
            sunSite:study.site(),scheme:$("scheme").value,layout:library.snapshot(),objects:sceneObjects.snapshot(),
            review,notes:notes?pins.read():null};
        return structuredClone(data);
    }
    function validate(data){
        check(data?.format==="MaxLink"&&data.version===1,"Select a MaxLink project JSON file.");
        check(data.hash===current.hash,"This project needs a different model revision. Open the matching scene first.");
        check(typeof data.name==="string"&&data.name.length<=70&&typeof data.baked==="boolean");
        // Earlier version 1 files predate the render controls.
        data.settings={...renderDefaults,...data.settings};
        for(const id of controls){
            const el=$(id),v=data.settings[id];
            if(el.type==="checkbox")check(typeof v==="boolean");
            else{
                check(typeof v==="string"&&v.length<=100);
                if(id==="filmFormat")continue; // Encoders vary by device.
                if(el.options)check([...el.options].some(o=>o.value===v));
                else if(el.type==="range")check(v.trim()&&Number.isFinite(+v)&&+v>=+el.min&&+v<=+el.max);
                else check(v.length<=el.maxLength);
            }
        }
        const site=data.sunSite;
        for(const k of ["day","lat","lon","offset","north"]){
            const field=$(k).cloneNode();
            check(k==="day"?typeof site[k]==="string":Number.isFinite(site[k]));
            field.value=site[k];check(field.checkValidity(),"Invalid sun study settings.");
        }
        check(data.scheme===""?!$("scheme").options.length:[...$("scheme").options].some(o=>o.value===data.scheme));
        check(Array.isArray(data.hidden)&&data.hidden.every(k=>typeof k==="string"&&Object.hasOwn(current.audit?.layers||{},k)));
        const r=data.review;
        check(Array.isArray(r.views)&&r.views.every(presentation.valid)&&presentation.valid(r.pose),"Invalid viewpoint.");
        const count=presentation.fixedCount()+r.views.length;
        const view=n=>Number.isInteger(n)&&n>=0&&n<count;
        check(count<=40&&view(r.index));
        if(r.sequence!==undefined)check(Array.isArray(r.sequence)&&r.sequence.length>=2&&r.sequence.length<=40&&
            r.sequence.every(s=>view(s.view)&&["cut","linear","smooth"].includes(s.ease)&&
            [s.hold,s.move].every(t=>Number.isFinite(t)&&t>=.5&&t<=15)),"Invalid camera timeline.");
        const materials=new Set([...$("material").options].map(o=>o.value));
        const finish=id=>Number.isInteger(id)&&!!textures.catalog[id];
        check((materials.has(r.material)||!materials.size&&r.material==="")&&(r.shade===-1||finish(r.shade)));
        check(r.finishes===null||Array.isArray(r.finishes)&&r.finishes.length<=100&&
            r.finishes.every(([name,id])=>materials.has(name)&&finish(id)),"Invalid material choices.");
        if(data.notes!==null){
            check(Array.isArray(data.notes)&&data.notes.length<=80);
            data.notes=data.notes.map(pins.clean);
        }
        sceneObjects.validate(data.objects,data.layout);
        reviewTools.validate(data.tools);
    }
    function apply(data){
        if(!editor.active())library.close();
        library.clear();study.close();inspection.close();pins.cancel();presentation.stop();
        for(const id of controls){
            const el=$(id),v=data.settings[id];
            if(el.type==="checkbox")el.checked=v;
            else if(id!=="filmFormat"||[...el.options].some(o=>o.value===v))el.value=v;
        }
        scene.forceWireframe=$("wire").checked;
        study.restore(data.sunSite);
        if(data.scheme)study.select(data.scheme);
        audit.restoreLayers(data.hidden);
        library.restore(data.layout);
        sceneObjects.restore(data.objects);
        presentation.restore(data.review);film.restore(data.review.sequence);
        reviewTools.restore(data.tools);
        if(data.notes!==null)pins.restore(data.notes);
        renderTools.restore();visual.restoreSettings();
        bake=data.baked;document.dispatchEvent(new Event("workspacebake"));
        inspection.loaded();
        $("workspaceName").value=data.name;
        editLog.clear();
        if(editor.active())editor.rebind();
    }
    async function load(data){
        if(loading)return;
        loading=true;dialog.setAttribute("aria-busy","true");
        const origin=current;
        try{
            validate(data);say("Preparing project…");
            data.layout=await library.prepare(data.layout);
            check(origin===current&&dialog.open,"Scene changed. Reopen the project file.");
            const backup=capture(data.notes!==null);
            try{apply(data);}catch(err){apply(backup);throw err;}
            prior=backup;$("workspaceRevert").disabled=false;
            say("Loaded "+data.name+". "+(data.notes===null?"Existing notes kept.":"Review notes restored."));
        }catch(err){say(err instanceof TypeError?"Invalid or incomplete project file.":err.message);}
        finally{loading=false;dialog.removeAttribute("aria-busy");}
    }
    function refresh(selected){
        const list=$("workspaceList");
        list.replaceChildren();
        try{
            let unreadable=0;
            for(const k of Object.keys(localStorage).filter(k=>k.startsWith(prefix())).sort().reverse()){
                try{
                    const data=JSON.parse(localStorage.getItem(k));
                    check(data?.format==="MaxLink"&&data.hash===current.hash&&typeof data.name==="string"&&Number.isFinite(Date.parse(data.saved)));
                    list.add(new Option(data.name+" · "+new Date(data.saved).toLocaleString(),k));
                }catch{unreadable++;}
            }
            if(unreadable)say("Skipped "+unreadable+" unreadable browser save"+(unreadable===1?"":"s")+". Other saves are available.");
        }catch{say("Browser storage unavailable. Use Download JSON.");}
        const empty=!list.length;
        if(empty)list.add(new Option("No browser saves yet",""));
        if(selected&&[...list.options].some(o=>o.value===selected))list.value=selected;
        list.disabled=$("workspaceLoad").disabled=$("workspaceRemove").disabled=empty;
        $("workspaceRevert").disabled=!prior;
    }
    function serialize(){
        const data=capture($("workspaceNotes").checked);
        validate(data);
        const json=JSON.stringify(data,null,2);
        check(new Blob([json]).size<=limit,"Project exceeds the 8 MB file limit.");
        return json;
    }
    function open(){
        if(!current||busy||loading||film.running()||navigating||sceneObjects.dragging()||library.dragging())return;
        audit.close();inspection.close();study.close();presentation.stop();pins.cancel();study.collapse();
        if(revision!==current.hash){
            prior=null;revision=current.hash;
            $("workspaceName").value=current.title.slice(0,70);
        }
        $("workspaceModel").textContent=current.title+" · "+current.hash.slice(0,8);
        $("workspaceNotes").checked=false;say("");refresh();backups();dialog.showModal();
    }
    $("assetProject").onclick=$("projectFile").onclick=open;
    $("workspaceClose").onclick=()=>dialog.close();
    dialog.oncancel=e=>{if(loading)e.preventDefault();};
    $("workspaceSave").onclick=()=>{
        try{
            const json=serialize(),id=prefix()+Date.now()+"-"+crypto.getRandomValues(new Uint32Array(1))[0];
            localStorage.setItem(id,json);refresh(id);say("Saved a new configuration in this browser.");
        }catch(err){say(err.name==="QuotaExceededError"?"Browser storage is full. Download JSON instead.":err.message);}
    };
    function download(json,name){
            const file=new Blob([json],{type:"application/json"});
            const link=document.createElement("a");link.href=URL.createObjectURL(file);
            link.download=name.replace(/[^a-zA-Z0-9._ -]/g,"_")+".maxlink.json";
            link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
            say("Downloaded "+link.download);
    }
    $("workspaceDownload").onclick=()=>{
        try{download(serialize(),label());}catch(err){say(err.message);}
    };
    $("workspaceLoad").onclick=()=>{
        try{
            const saved=localStorage.getItem($("workspaceList").value);
            if(!saved){refresh();say("This save is no longer available. Choose another version.");return;}
            load(JSON.parse(saved));
        }catch{refresh();say("Cannot read this browser save.");}
    };
    $("workspaceRemove").onclick=()=>{
        const k=$("workspaceList").value;
        if(k.startsWith(prefix())&&confirm("Delete this browser save?")){
            try{localStorage.removeItem(k);refresh();say("Deleted this browser save.");}
            catch{say("Could not delete the save. Check browser storage access.");}
        }
    };
    $("workspaceRevert").onclick=()=>{if(prior)load(structuredClone(prior));};
    $("workspaceImport").onclick=()=>$("workspaceInput").click();
    $("workspaceInput").onchange=async e=>{
        const file=e.target.files[0];e.target.value="";
        if(!file)return;
        try{
            check(file.size<=limit,"Choose a project file under 8 MB.");
            await load(JSON.parse(await file.text()));
        }catch(err){say(err instanceof SyntaxError?"Invalid JSON. Choose a MaxLink project file.":err.message);}
    };
    function alternative(){
        const data=capture(false);
        validate(data);
        return data;
    }
    function openAlternative(data){
        open();
        if(dialog.open)return load(structuredClone(data));
    }
    // Separate keys keep recovery rotation away from named saves. Write first so
    // a full disk or an interrupted tab cannot remove the last usable version.
    const root="maxlink:rollback:1:",preference="maxlink:autobackup";
    const identity=()=>encodeURIComponent(projectKey(current))+":"+current.hash;
    const bucket=()=>root+identity()+":";
    const auto=$("autoBackup"),offer=$("recoveryOffer"),status=$("backupStatus");
    let last="",watched="",safePose=null,warning="",sequence=0;
    const keys=()=>Object.keys(localStorage).filter(k=>k.startsWith(bucket())).sort().reverse();
    const signature=d=>JSON.stringify({...d,saved:null,name:null,review:{...d.review,pose:null,index:null}});
    function recoveryData(id){
        check(id.startsWith(bucket()),"Choose a recovery copy for this model.");
        const d=JSON.parse(localStorage.getItem(id));
        check(d?.notes===null&&Number.isFinite(Date.parse(d.saved)));
        validate(d);
        return d;
    }
    function backups(selected){
        const list=$("backupList"),old=selected||list.value;
        list.replaceChildren();
        let skipped=0;
        try{
            for(const id of keys()){
                try{
                    const d=recoveryData(id);
                    list.add(new Option(new Date(d.saved).toLocaleString()+" · "+d.name,id));
                }catch{skipped++;}
            }
        }catch{warning="Storage unavailable. Download JSON instead.";}
        if(old&&Array.from(list.options).some(o=>o.value===old))list.value=old;
        const empty=!list.length;
        list.disabled=$("downloadBackup").disabled=$("recoverBackup").disabled=$("deleteBackup").disabled=empty;
        if(empty)list.add(new Option("No recovery copies",""));
        status.textContent=warning||((auto.checked?"Checks for changes every 10 seconds.":"Automatic backups off.")+
            (skipped?" Skipped "+skipped+" unreadable copies.":""));
        describeBackup();
        if(empty)offer.hidden=true;
        return !empty;
    }
    function describeBackup(){
        const id=$("backupList").value,info=$("backupDetails");
        info.textContent="";
        if(!id)return;
        try{
            const data=recoveryData(id),tools=data.tools;
            info.textContent=[["light",tools?.lights.length],["measurement",tools?.dimensions.length],
                ["chain",tools?.sheets?.dimensions.length],["saved view",data.review.views.length]]
                .map(([name,count])=>(count||0)+" "+name+(count===1?"":"s")).join(" · ");
        }catch{info.textContent="Copy unavailable. Reopen backups to refresh.";}
    }
    $("backupList").onchange=describeBackup;
    $("downloadBackup").onclick=()=>{
        try{
            const data=recoveryData($("backupList").value);
            download(JSON.stringify(data,null,2),data.name+"-"+data.saved.slice(0,19));
        }catch{backups();say("Could not download this recovery copy.");}
    };
    $("backupNow").onclick=()=>checkpoint(true);
    function watch(){
        if(watched===identity())return;
        watched=identity();revision=current.hash;
        $("recoveryShow").textContent="Review local backup";prior=null;warning="";last="";safePose=null;
        $("workspaceName").value=current.title.slice(0,70);
        try{auto.checked=localStorage.getItem(preference)!=="off";}catch{warning="Storage unavailable. Download JSON instead.";}
        try{const initial=capture(false);last=signature(initial);safePose=initial.review.pose;}catch{}
        offer.hidden=!(backups()&&auto.checked&&!client.presenting()&&!dialog.open);
    }
    function checkpoint(request=false){
        const manual=request===true;
        if(!manual&&!auto.checked||!current||identity()!==watched||busy||loading||navigating||film.running()||
           client.presenting()||presentation.running()||audit.running()||renderTools.saving()||study.visible()||
           library.dragging()||sceneObjects.dragging()||drawings.printing()||inspection.context()==="explode"){
            if(manual)say("Finish the current operation before backing up.");
            return;
        }
        try{
            const data=capture(false);
            if(scene.activeCamera!==walk&&scene.activeCamera!==orbit)data.review.pose=safePose;
            else safePose=data.review.pose;
            const next=signature(data);
            if(!manual&&next===last)return;
            validate(data);
            const value=JSON.stringify(data);
            check(value.length<750000,"Large project. Download JSON for a backup.");
            const id=bucket()+Date.now()+"-"+String(++sequence).padStart(8,"0")+"-"+crypto.getRandomValues(new Uint32Array(1))[0];
            localStorage.setItem(id,value);
            last=next;warning="";
            // Keep only the latest three readable saves for each revision.
            let count=0;
            for(const k of keys()){
                try{recoveryData(k);}catch{continue;}
                if(++count>3)localStorage.removeItem(k);
            }
            if($("recoveryShow").textContent!=="Review local backup")offer.hidden=true;
            $("recoveryShow").textContent="Review local backup";
            $("backupPanel").querySelector("summary").textContent="Automatic backups";
            if(dialog.open)backups(manual?id:null);
            if(manual)say("Recovery copy saved in this browser.");
        }catch(err){
            warning=err.name==="QuotaExceededError"?"Storage full. Download JSON to protect your edits.":"Backup paused. "+err.message;
            status.textContent=warning;
            $("backupPanel").querySelector("summary").textContent="Automatic backups · check storage";
            if(!dialog.open){$("recoveryShow").textContent="Backup paused · details";offer.hidden=false;}
        }
    }
    auto.onchange=()=>{
        try{localStorage.setItem(preference,auto.checked?"on":"off");warning="";}
        catch{warning="This preference applies only to this tab.";}
        if(!auto.checked)offer.hidden=true;
        backups();
    };
    function openRecovery(){
        open();if(!dialog.open)return;
        offer.hidden=true;$("backupPanel").open=true;
        ($("backupList").disabled?$("backupNow"):$("backupList")).focus();
    }
    $("recoveryShow").onclick=openRecovery;
    window.addEventListener("storage",e=>{
        if(dialog.open&&current&&(!e.key||e.key.startsWith(bucket())))backups();
    });
    $("recoveryLater").onclick=()=>offer.hidden=true;
    $("recoverBackup").onclick=async()=>{
        try{await load(recoveryData($("backupList").value));offer.hidden=true;}
        catch{backups();say("That copy is unavailable. Choose another backup.");}
    };
    $("deleteBackup").onclick=()=>{
        const id=$("backupList").value;
        if(id.startsWith(bucket())&&confirm("Delete this recovery copy?")){
            try{localStorage.removeItem(id);backups();}catch{say("Could not remove this copy.");}
        }
    };
    setInterval(checkpoint,10000);
    window.addEventListener("pagehide",checkpoint);
    document.addEventListener("visibilitychange",()=>{if(document.hidden)checkpoint();});
    return {watch,open,openRecovery,alternative,openAlternative,validate,baked:(enabled=bake)=>bake=enabled};
})();
