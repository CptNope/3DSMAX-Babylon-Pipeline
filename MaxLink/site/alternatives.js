"use strict";
// The picture viewer and comment form also run in a standalone file. Keep these
// functions independent of Babylon, storage, external URLs and viewer globals.
const alternatives=(()=>{
    function download(name,value,type="application/json"){
        const a=document.createElement("a");
        a.href=URL.createObjectURL(new Blob([value],{type}));a.download=name;
        a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    }
    function node(tag,text,cls){
        const el=document.createElement(tag);el.textContent=text;
        if(cls)el.className=cls;
        return el;
    }
    function pictures(root,before,after){
        root.innerHTML='<div class="dbModes" role="group" aria-label="Comparison view"></div><div class="dbPhotos"></div><p class="dbCaption"></p>';
        const [modes,grid,caption]=root.children;
        function frame(data,role){
            const box=node("div","","dbFrame"),name=node("div",role+" · "+data.name,"dbLegend");
            const image=node("img",""),layer=node("div","","dbPicture");
            image.alt=name.textContent;image.draggable=false;
            image.width=data.w;image.height=data.h;image.src=data.image;
            layer.append(image);box.append(layer,name);grid.append(box);
            return {box,layer,image};
        }
        const a=before&&frame(before,"Before"),b=frame(after,before?"After":"Design");
        const overlay=before&&a.image.cloneNode(),slider=node("input","");
        const actions=[];
        if(a){
            overlay.className="dbOverlay";overlay.alt="";
            slider.type="range";slider.min=0;slider.max=100;slider.value=50;
            slider.setAttribute("aria-label","Reveal before image");
            slider.oninput=()=>{
                b.layer.style.setProperty("--cut",slider.value+"%");
                slider.setAttribute("aria-valuetext",slider.value+"% before");
            };
            slider.oninput();b.layer.append(overlay);b.box.append(slider);
        }
        const same=a&&before.lens===after.lens;
        function mode(value){
            const wipe=value==="Wipe";
            grid.classList.toggle("pair",value==="Side by side");
            if(a){
                a.box.hidden=value!=="Side by side";
                slider.hidden=overlay.hidden=!wipe;b.layer.classList.toggle("wipe",wipe);
                b.box.children[1].textContent=wipe?"Before · "+before.name+"   /   After · "+after.name:"After · "+after.name;
            }
            for(const el of actions)el.setAttribute("aria-pressed",String(value===el.textContent));
            caption.textContent=!a?"":!same?"Different camera framing. Compare side by side.":wipe?
                "Drag the divider or use the slider to reveal the original.":"Same camera framing";
        }
        if(a){
            for(const text of ["Side by side","Wipe","After only"]){
                const btn=node("button",text);
                btn.disabled=text==="Wipe"&&!same;
                btn.onclick=()=>mode(text);modes.append(btn);actions.push(btn);
            }
            const move=e=>{
                const r=b.layer.getBoundingClientRect();
                slider.value=Math.round(100*(e.clientX-r.left)/r.width);slider.oninput();
            };
            b.layer.onpointerdown=e=>{
                if(slider.hidden||e.target.closest("button"))return;
                b.layer.setPointerCapture(e.pointerId);move(e);
            };
            b.layer.onpointermove=e=>{if(b.layer.hasPointerCapture(e.pointerId))move(e);};
        }
        const expand=node("button","Enlarge");
        const board=root.closest("#designBoard");
        expand.onclick=()=>{
            const full=board.classList.toggle("enlarged");
            expand.textContent=full?"Show panel":"Enlarge";
            expand.setAttribute("aria-expanded",String(full));
            board.scrollTop=0;
        };
        modes.append(expand);
        mode(a?"Side by side":"After only");
        return {layer:b.layer,mode};
    }

    function clientSheet(root,packet,items,record,back){
        root.classList.remove("enlarged");
        const {title,hash,before,after}=packet;
        root.innerHTML=`
          <div class="dbTop"><div><span class="dbMeta"></span><h1></h1></div>
            <div class="dbActions"><button id="dbReturn">Designs</button><button id="dbFeedback" class="dbMain">Download feedback</button></div>
          </div>
          <div class="dbBody"><div class="dbVisual"></div><div class="dbPanel">
            <div class="dbHeading">Review <b id="dbSubject"></b></div>
            <div class="dbStatus" id="dbDecision" aria-live="polite"></div>
            <label>Your name<input id="dbWho" maxlength="64" autocomplete="name" placeholder="Reviewer name"></label>
            <div class="dbActions"><button id="dbPin" aria-pressed="false">Place pin</button><button id="dbCancel" hidden>Cancel</button></div>
            <label><span id="dbPrompt">Comment</span><textarea rows="3" id="dbText" maxlength="1200" placeholder="What should the team know?"></textarea></label>
            <div class="dbActions"><select id="dbAction" aria-label="Feedback type">
              <option value="comment">Comment</option><option value="changes">Request changes</option>
              <option value="approved">Approve design</option><option value="withdrawn">Withdraw decision</option>
            </select><button id="dbPost" class="dbMain">Post</button></div>
            <p id="dbMsg" role="status"></p>
            <h3>Review history</h3><div id="dbFeed"></div>
          </div></div>`;
        const el=id=>root.querySelector("#db"+id);
        root.querySelector(".dbMeta").textContent="MaxLink / Client review · "+hash.slice(0,8);
        root.querySelector("h1").textContent=title;
        el("Subject").textContent=after.name;el("Return").hidden=!back;
        const photo=pictures(root.querySelector(".dbVisual"),before,after);
        const info=message=>el("Msg").textContent=message;
        const hint=record?"Feedback stays on this device until you download it.":"Download your feedback and send the JSON file back to the designer before closing.";
        const labels={comment:"Comment",changes:"Changes requested",approved:"Approved",withdrawn:"Decision withdrawn",reply:"Reply"};
        let pin=null,parent=null,dirty=false,working=false;
        const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,"0")).join("");
        const timestamp=item=>new Date(item.time).toLocaleString();
        function marker(point,n){
            const m=node("button",n,"dbMarker");
            m.style.left=100*point[0]+"%";m.style.top=100*point[1]+"%";
            m.setAttribute("aria-label","Annotation "+n);photo.layer.append(m);return m;
        }
        function reset(){
            pin=parent=null;
            photo.layer.querySelector(".draft")?.remove();
            photo.layer.classList.remove("marking");
            el("Pin").setAttribute("aria-pressed","false");el("Cancel").hidden=true;
            el("Action").disabled=false;el("Action").value="comment";el("Prompt").textContent="Comment";
            el("Post").textContent="Post";info(hint);
        }
        function draw(){
            const feed=el("Feed");feed.replaceChildren();
            photo.layer.querySelectorAll(".dbMarker").forEach(m=>m.remove());
            let count=0;
            const people=new Map();
            for(const row of items){
                if(["approved","changes","withdrawn"].includes(row.kind)&&(!people.has(row.who)||people.get(row.who).time<=row.time))people.set(row.who,row);
                const entry=node("div","","dbEntry");entry.tabIndex=-1;
                const n=row.point?++count:null;
                const label=(n?"Pin "+n+" · ":"")+labels[row.kind];
                const who=node("b",row.who),action=node("span",label,"dbKind");
                entry.append(who,action,node("small",timestamp(row)));
                if(row.point){
                    const m=marker(row.point,n);
                    m.onclick=()=>{if(root.classList.contains("enlarged"))root.querySelector(".dbModes button:last-child").click();entry.focus();entry.scrollIntoView({block:"nearest"});};
                    const locate=node("button","Show pin");
                    locate.onclick=()=>{photo.mode("After only");m.focus();m.scrollIntoView({block:"center"});};
                    entry.append(locate);
                }
                if(row.parent){
                    const orig=items.find(i=>i.id===row.parent);
                    if(orig)entry.append(node("small","To "+orig.who+" · "+(orig.text||labels[orig.kind]).slice(0,80)));
                }
                if(row.text)entry.append(node("p",row.text));
                const reply=node("button","Reply");
                reply.onclick=()=>{
                    reset();parent=row.id;el("Cancel").hidden=false;el("Action").disabled=true;
                    el("Prompt").textContent="Reply to "+row.who;el("Text").focus();
                };
                entry.append(reply);feed.prepend(entry);
            }
            if(!items.length)feed.append(node("p","No comments yet. Place a pin to refer to a detail in the proposal."));
            const votes=[...people.values()].filter(r=>r.kind!=="withdrawn");
            el("Decision").textContent=votes.length?votes.map(r=>r.who+" · "+labels[r.kind]).join(" / "):"Awaiting decision";
            el("Feedback").disabled=!items.length;
        }
        el("Cancel").onclick=reset;
        el("Pin").onclick=()=>{
            const active=photo.layer.classList.contains("marking");reset();if(active)return;
            photo.mode("After only");photo.layer.classList.add("marking");
            el("Pin").setAttribute("aria-pressed","true");el("Cancel").hidden=false;
            info("Select a detail on the proposal. Tap again to move the pin.");
            photo.layer.scrollIntoView({block:"nearest"});
        };
        photo.layer.addEventListener("click",e=>{
            if(!photo.layer.classList.contains("marking")||e.target.closest("button"))return;
            const r=photo.layer.getBoundingClientRect();
            pin=[(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height];
            photo.layer.querySelector(".draft")?.remove();marker(pin,"+").classList.add("draft");
            el("Prompt").textContent="Annotation";el("Text").focus();
        });
        el("Action").onchange=()=>{el("Post").textContent=el("Action").value==="comment"?"Post":"Record";};
        el("Post").onclick=async()=>{
            if(working)return;
            const who=el("Who").value.trim(),text=el("Text").value.trim(),kind=parent?"reply":el("Action").value;
            if(!who){info("Enter your name.");el("Who").focus();return;}
            if(!text&&kind!=="approved"&&kind!=="withdrawn"){info("Add a comment first.");el("Text").focus();return;}
            if(photo.layer.classList.contains("marking")&&!pin)return info("Tap the image to place the pin, or cancel it.");
            if(items.length>=300)return info("This review is full. Download the feedback.");
            if(kind==="approved"&&!confirm("Record approval of “"+after.name+"” as "+who+"?"))return;
            const row={id:uid(),who,time:new Date().toISOString(),kind,text,point:pin,parent};
            working=el("Post").disabled=true;
            try{
                if(record)items=await record(row);else{items.push(row);dirty=true;}
                el("Text").value="";reset();draw();
                info(record?"Recorded on this device.":hint);
            }catch(e){info(e.message);}
            finally{working=el("Post").disabled=false;}
        };
        el("Feedback").onclick=()=>{
            if(el("Text").value.trim())return info("Post the unfinished comment or clear it before downloading.");
            download("MaxLink-feedback-"+after.id.slice(0,8)+".json",JSON.stringify({
                format:"MaxLink feedback",version:1,hash,design:after.id,name:after.name,items
            },null,2));dirty=false;
            info("Send the downloaded JSON file to the designer.");
        };
        function canClose(){return !working&&(!el("Text").value.trim()||confirm("Discard your unfinished comment?"));}
        if(back)el("Return").onclick=()=>{if(canClose())back();};
        else window.addEventListener("beforeunload",e=>{
            if(dirty||el("Text").value.trim()){e.preventDefault();e.returnValue="";}
        });
        reset();draw();return canClose;
    }


    // Store immutable configurations and their previews by revision. Merge
    // incoming entries in one read/write transaction, even across two tabs.
    const root=$("designBoard");
    let designs=[],draft,left="",right="",canClose=()=>true,working=false,scope;
    const el=id=>$("db"+id);
    const assert=(ok,message="Invalid feedback file.")=>{if(!ok)throw Error(message);};
    const failure=error=>error.name==="QuotaExceededError"?"Browser storage is full. Export your design before clearing space.":error.message;
    function transact(write,run){
        return new Promise((resolve,reject)=>{
            const req=indexedDB.open("maxlink-alternatives",1);
            let blocked=false;
            req.onblocked=()=>{
                blocked=true;
                reject(Error("Another tab is using an older design database. Close it and reopen Compare."));
            };
            req.onupgradeneeded=()=>req.result.createObjectStore("versions",{keyPath:"id"}).createIndex("scope","scope");
            req.onerror=()=>reject(Error("Allow site storage to save design options."));
            req.onsuccess=()=>{
                const db=req.result;
                if(blocked){db.close();return;}
                db.onversionchange=()=>db.close();
                let tx;
                try{tx=db.transaction("versions",write?"readwrite":"readonly");}
                catch(err){db.close();reject(err);return;}
                let result;
                tx.oncomplete=()=>{db.close();resolve(result);};
                tx.onabort=()=>{db.close();reject(tx.error||Error("Changes were not saved."));};
                const fail=err=>{reject(err);tx.abort();};
                try{run(tx.objectStore("versions"),v=>result=v,fail);}catch(err){fail(err);}
            };
        });
    }
    async function all(){
        const rows=await transact(false,(store,done)=>{
            const req=store.index("scope").getAll(scope);req.onsuccess=()=>done(req.result);
        });
        return rows.sort((a,b)=>a.config.saved.localeCompare(b.config.saved));
    }
    function parseFeedback(data,design){
        assert(data?.format==="MaxLink feedback"&&data.version===1&&Array.isArray(data.items)&&data.items.length<=300);
        assert(data.hash===current.hash&&data.design===design.id,"Select the saved proposal this feedback belongs to.");
        const seen=new Set();
        return data.items.map(item=>{
            assert(item&&typeof item==="object");
            const {id,time,kind,who,text,point,parent}=item;
            assert(typeof id==="string"&&/^[a-f0-9]{32}$/.test(id)&&!seen.has(id));
            assert(typeof time==="string"&&Number.isFinite(Date.parse(time))&&new Date(time).toISOString()===time);
            assert(["approved","changes","comment","withdrawn","reply"].includes(kind));
            assert(typeof who==="string"&&who.trim()&&who.length<=64&&typeof text==="string"&&text.length<=1200);
            assert(text.trim()||kind==="approved"||kind==="withdrawn");
            assert(point===null||Array.isArray(point)&&point.length===2&&point.every(t=>Number.isFinite(t)&&t>=0&&t<=1));
            assert(kind==="reply"?seen.has(parent):parent===null);seen.add(id);
            return {id,who,time,kind,text,point,parent};
        });
    }
    async function merge(design,added){
        const rows=await transact(true,(store,done,fail)=>{
            const req=store.get(design.id);
            req.onsuccess=()=>{
                const saved=req.result;
                if(!saved||saved.scope!==scope)return fail(Error("This option is no longer available."));
                const known=new Map(saved.items.map(i=>[i.id,i]));
                for(const row of added){
                    const original=known.get(row.id);
                    if(original&&Object.keys(row).some(k=>JSON.stringify(row[k])!==JSON.stringify(original[k])))
                        return fail(Error("Conflicting feedback for an existing entry. No changes imported."));
                }
                saved.items.push(...added.filter(i=>!known.has(i.id)));
                if(saved.items.length>300)return fail(Error("Maximum of 300 entries per design."));
                store.put(saved);done(saved.items);
            };
        });
        design.items=rows;return rows;
    }
    // Only these display fields travel to the client. No project JSON, notes,
    // measurements, history, object IDs or asset URLs are embedded.
    function packet(a,b){
        const photo=({name,image,w,h,id,lens})=>({name,image,w,h,id,lens});
        const after=photo(b),before=a&&photo(a);
        after.lens=1;if(before)before.lens=a.lens===b.lens?1:0;
        return {title:current.title,hash:current.hash,before,after};
    }
    function exportSheet(data){
        const css=Array.from($("designCSS").sheet.cssRules,r=>r.cssText).join("\n");
        const safe=JSON.stringify(data).replace(/</g,"\\u003c");
        const html=`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>MaxLink · Client review</title>
<style>body{margin:0;background:white}${css}</style>
<div id="designBoard" class="portable"></div><script>
"use strict";
${download}
${node}
${pictures}
${clientSheet}
clientSheet(document.getElementById("designBoard"),${safe},[]);
</script></html>`;
        download("MaxLink-review-"+data.after.id.slice(0,8)+".html",html,"text/html");
    }
    function capture(){
        const owner=current;
        return new Promise((resolve,reject)=>{
            let ready=0;
            function finish(error){
                scene.onAfterRenderObservable.remove(observer);clearTimeout(timer);
                if(error)reject(error);
            }
            const observer=scene.onAfterRenderObservable.add(()=>{
                if(!root.open||current!==owner)return finish(Error("Scene changed. Reopen Compare."));
                if(!scene.isReady()||$("bakedLight")?.textContent.startsWith("Loading")||
                    typeof indirect!=="undefined"&&!indirect.settled()||typeof optics!=="undefined"&&!optics.settled()){
                    ready=0;return;
                }
                if(++ready<3)return;
                finish();
                try{
                    const config=workspace.alternative(),cam=scene.activeCamera;
                    const shot=document.createElement("canvas"),k=Math.min(1,1920/Math.max(canvas.width,canvas.height));
                    const w=shot.width=Math.round(canvas.width*k),h=shot.height=Math.round(canvas.height*k);
                    shot.getContext("2d").drawImage(canvas,0,0,w,h);
                    const image=shot.toDataURL("image/jpeg",.93);
                    assert(image.startsWith("data:image/jpeg;base64,"),"The view could not be captured.");
                    const lens=Array.from([...cam.getViewMatrix().m,...cam.getProjectionMatrix().m],n=>Math.round(n*1000)).join(",");
                    resolve({id:"",name:"Current view",config,image,w,h,lens,fov:cam.fov,items:[]});
                }catch(e){reject(e);}
            });
            const timer=setTimeout(()=>finish(Error("The renderer is still busy. Try Review quality and reopen Compare.")),65000);
        });
    }
    const get=id=>designs.find(v=>v.id===id);
    // The designer archive can restore a pair on another device. Never replace
    // an existing version or silently attach its decisions to changed images.
    async function restoreArchive(file){
        assert(file.size<=32*1024*1024,"Choose a design archive smaller than 32 MB.");
        const data=JSON.parse(await file.text());
        assert(data?.format==="MaxLink designs"&&data.version===1&&data.hash===current.hash&&
            Array.isArray(data.options)&&[1,2].includes(data.options.length),"Choose an archive for this model revision.");
        const entries=[];
        assert(data.options.length===1||data.options[0]?.id!==data.options[1]?.id,"Select two different designs.");
        for(const d of data.options){
            assert(d&&typeof d.id==="string"&&/^[a-f0-9]{32}$/.test(d.id)&&
                typeof d.name==="string"&&d.name.trim()&&d.name.length<=60&&
                typeof d.image==="string"&&d.image.startsWith("data:image/jpeg;base64,")&&
                typeof d.lens==="string"&&d.lens.length<2000&&
                [d.w,d.h].every(v=>Number.isInteger(v)&&v>0&&v<=1920)&&
                Number.isFinite(d.fov)&&d.fov>0&&d.fov<Math.PI&&d.config?.name===d.name&&
                typeof d.config.saved==="string"&&Number.isFinite(Date.parse(d.config.saved))&&d.config.notes===null,
                "Invalid design archive.");
            const existing=get(d.id);
            if(existing){
                assert(existing.image===d.image&&existing.name===d.name,"This ID belongs to a different design.");
                continue;
            }
            assert(![...designs,...entries].some(row=>row.id===d.id||row.name.toLowerCase()===d.name.toLowerCase()),
                "A different design already uses that name.");
            workspace.validate(d.config);
            const img=new Image();img.src=d.image;await img.decode();
            assert(img.naturalWidth===d.w&&img.naturalHeight===d.h,"Invalid preview dimensions.");
            const items=parseFeedback({format:"MaxLink feedback",version:1,hash:data.hash,design:d.id,items:d.items},d);
            const {id,name,config,w,h,lens,fov,image}=d;
            entries.push({id,name,config,w,h,lens,fov,image,items,scope});
        }
        if(entries.length)await transact(true,store=>{for(const d of entries)store.add(d);});
        designs.push(...entries);
        left=data.options.length===2?data.options[0].id:"";right=data.options.at(-1).id;
        studio("Restored "+entries.length+" options. Existing versions and their feedback were kept.");
    }
    function studio(message=""){
        root.classList.remove("enlarged");canClose=()=>true;
        const a=get(left),b=get(right)||draft,saved=!!b.id;
        root.innerHTML=`
          <div class="dbTop"><div><span class="dbMeta"></span><h2>Design alternatives</h2></div>
            <div class="dbActions"><button id="dbClient">Client review</button><button id="dbDone" class="dbMain">Back to scene</button></div>
          </div>
          <div class="dbBody"><div class="dbVisual"></div><div class="dbPanel">
            <div class="dbHeading">Compare views</div>
            <label>Before<select id="dbBefore"></select></label>
            <label>After<select id="dbAfter"></select></label>
            <button id="dbSwap">Swap views</button>
            <div class="dbGroup" id="dbCapture">
              <label>Save current design<input id="dbName" maxlength="60" autocomplete="off"></label>
              <div class="dbActions"><button class="dbMain" id="dbSave">Save option</button><button id="dbAlign">Match before camera</button></div>
              <p id="dbSaveHint"></p>
            </div>
            <div class="dbGroup" id="dbManage">
              <div class="dbHeading" id="dbSelected"></div>
              <p id="dbDate"></p>
              <div class="dbActions"><button id="dbLoad">Load in 3D</button><button id="dbJSON">Project JSON</button><button id="dbDelete">Delete</button></div>
            </div>
            <div class="dbGroup" id="dbShare">
              <div class="dbHeading">Client review</div>
              <p id="dbCount"></p>
              <div class="dbActions"><button class="dbMain" id="dbSend">Download review</button><button id="dbImport">Import feedback</button></div>
              <input type="file" accept=".json,application/json" id="dbFile" hidden>
              <p id="dbPrivacy"></p>
            </div>
            <div class="dbGroup"><div class="dbActions">
              <button id="dbBackup">Back up designs</button><button id="dbRestore">Restore archive</button>
              <input type="file" accept=".json,application/json" id="dbArchive" hidden>
            </div><p id="dbPrivate">Private archive of the selected designs, project settings and feedback. Keep this file with the project.</p></div>
            <p role="status" id="dbNotice"></p>
          </div></div>`;
        root.querySelector(".dbMeta").textContent="MaxLink / "+current.title+" · "+current.hash.slice(0,8);
        pictures(root.querySelector(".dbVisual"),a,b);
        const say=s=>{el("Notice").textContent=s;};
        say(message);
        el("Done").onclick=()=>root.close();
        const box=el("Before"),target=el("After");
        box.add(new Option(designs.length?"No comparison":"Save your first option",""));
        target.add(new Option("Current view",""));
        for(const d of designs){
            box.add(new Option(d.name,d.id));target.add(new Option(d.name,d.id));
        }
        box.value=left;target.value=right;box.disabled=target.disabled=!designs.length;
        box.onchange=()=>{left=box.value;if(left===right)right="";studio();};
        target.onchange=()=>{right=target.value;if(left===right)left="";studio();};
        el("Swap").hidden=!a||!saved;
        el("Swap").onclick=()=>{[left,right]=[right,left];studio();};
        el("Capture").hidden=saved;
        el("Manage").hidden=el("Share").hidden=!saved;
        el("Client").disabled=!saved;
        el("Client").title=saved?"Review this proposal":"Save or choose an After option first";
        let index=designs.length+1;
        while(designs.some(d=>d.name.toLowerCase()==="option "+index))index++;
        el("Name").value="Option "+index;
        el("SaveHint").textContent=designs.length?"Each save creates a separate version in this browser. Only saved proposals can receive feedback.":
            "Save the original here. Make changes in the scene, then return to Compare to save another option. Designs stay in this browser.";
        el("Align").hidden=!a||a.lens===b.lens;
        el("Align").onclick=async()=>{
            presentation.apply(a.config.review.pose);
            scene.activeCamera.fov=a.fov;
            const name=el("Name").value;
            await refreshDraft("Matching the camera…");
            if(el("Name"))el("Name").value=name;
        };
        el("Save").onclick=async()=>{
            const name=el("Name").value.trim();
            if(!name||designs.some(d=>d.name.toLowerCase()===name.toLowerCase())){
                el("Name").focus();return say("Choose a unique design name.");
            }
            const data=structuredClone(draft);
            data.name=data.config.name=name;data.scope=scope;
            data.id=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,"0")).join("");
            data.config.saved=new Date().toISOString();
            await run(async()=>{
                await transact(true,store=>store.add(data));
                designs.push(data);right=data.id;studio("Saved in this browser. Return to the scene to make another option.");
            });
        };
        el("Backup").hidden=el("Private").hidden=!saved;
        el("Restore").onclick=()=>el("Archive").click();
        el("Archive").onchange=e=>{
            const file=e.target.files[0];e.target.value="";
            if(file)run(()=>restoreArchive(file));
        };
        if(!saved)return;
        el("Backup").onclick=()=>{
            const options=[a,b].filter(Boolean).map(({scope,...data})=>data);
            download("MaxLink-"+b.id.slice(0,8)+".designs.json",JSON.stringify({format:"MaxLink designs",version:1,hash:current.hash,options}));
        };
        el("Selected").textContent=b.name;
        el("Date").textContent=new Date(b.config.saved).toLocaleString()+" · "+b.w+" × "+b.h;
        el("Privacy").textContent=(a?"Both images are included. Choose No comparison to send only the proposal. ":"Only the proposal image is included. ")+"Send the HTML file to your client and import their feedback JSON here.";
        el("Count").textContent=b.items.length?b.items.length+" entries for "+b.name+". Open Client review to see decisions and comments.":"No feedback yet for "+b.name+".";
        el("Client").onclick=()=>{canClose=clientSheet(root,packet(a,b),b.items,row=>merge(b,[row]),()=>studio());};
        el("Load").onclick=()=>{
            root.close();workspace.openAlternative(b.config);
        };
        el("JSON").onclick=()=>download("MaxLink-"+b.id.slice(0,8)+".maxlink.json",JSON.stringify(b.config,null,2));
        el("Delete").onclick=async()=>{
            if(!confirm("Delete “"+b.name+"” and its feedback from this browser? This cannot be undone."))return;
            await run(async()=>{
                await transact(true,store=>store.delete(b.id));
                designs=designs.filter(d=>d!==b);right="";studio("Deleted from this browser.");
            });
        };
        el("Send").onclick=()=>{try{exportSheet(packet(a,b));say("Review downloaded. Open the HTML file in a browser.");}catch(e){say(failure(e));}};
        el("Import").onclick=()=>el("File").click();
        el("File").onchange=e=>{
            const file=e.target.files[0];e.target.value="";
            if(!file)return;
            run(async()=>{
                assert(file.size<=4*1024*1024,"Feedback file too large.");
                const incoming=parseFeedback(JSON.parse(await file.text()),b);
                const old=b.items.length;
                const rows=await merge(b,incoming);
                studio("Imported "+(rows.length-old)+" new entries. Open Client review to read them.");
            });
        };
    }
    async function run(action){
        if(working)return;
        root.inert=working=true;
        try{await action();}
        catch(e){
            const label=el("Notice");
            label.textContent=e instanceof SyntaxError?"Cannot read the JSON file. Choose a complete MaxLink download.":failure(e);
            label.scrollIntoView({block:"nearest"});
        }
        finally{root.inert=working=false;}
    }
    async function refreshDraft(text){
        working=true;root.replaceChildren(node("p",text,"dbLoading"));
        try{
            draft=await capture();studio();
        }catch(e){root.replaceChildren(node("p",failure(e),"dbLoading"),node("button","Close"));root.lastChild.onclick=()=>root.close();}
        finally{working=false;}
    }
    async function open(){
        if(!current||busy||navigating||working||root.open||editor.active()||film.running()||renderTools.saving())return;
        presentation.stop();audit.close();inspection.close();reviewTools.close();study.close();study.collapse();pins.cancel();library.close();
        if(document.pointerLockElement)document.exitPointerLock();
        window.resetWalkInput?.();
        scope=JSON.stringify([location.pathname,current.hash]);
        working=true;root.replaceChildren(node("p","Opening designs…","dbLoading"));root.showModal();
        try{
            designs=await all();left=designs.at(-1)?.id||"";right="";
            await refreshDraft("Capturing the current view…");
        }catch(e){
            working=false;root.replaceChildren(node("p",failure(e),"dbLoading"),node("button","Close"));root.lastChild.onclick=()=>root.close();
        }
    }
    root.addEventListener("keydown",e=>{if(e.key!=="Escape")e.stopPropagation();});
    root.oncancel=e=>{if(working||!canClose())e.preventDefault();};
    root.onclose=()=>{root.classList.remove("enlarged");root.replaceChildren();designs=[];draft=null;canClose=()=>true;};
    $("designTool").onclick=$("designOpen").onclick=open;
    return {open};
})();
