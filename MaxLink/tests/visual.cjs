const assert=require("node:assert/strict"),fs=require("node:fs");
module.exports=async function visualTest(browser,url){
    const p=await browser.newPage({viewport:{width:1160,height:760}});
    p.setDefaultTimeout(20000);p.setDefaultNavigationTimeout(140000);
    const errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    p.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,200));});
    const style=async id=>{
        await p.selectOption("#look",id);
        await p.waitForFunction(id=>$("look").value===id&&(id!=="hdr"||scene.environmentTexture?.isReady())&&scene.isReady(),id);
    };
    try{
        await p.goto(url);await p.waitForFunction(()=>current&&!busy);
        await p.click("[aria-label='Walnut']");
        const read=()=>p.evaluate(()=>active.materials.find(m=>m.name==="oak").albedoColor.asArray());
        const walnut=await read();
        await p.evaluate(()=>window.sourceMaterials=active.meshes.map(m=>m.material));
        for(const id of ["white","clay","ink"]){
            await style(id);
            assert(await p.isHidden("#finishes"));
            assert(await p.evaluate(id=>{
                const roof=active.meshes.find(m=>m.name.startsWith("Canopy"));
                return roof.material.name==="Review "+id&&!roof.material.needAlphaBlendingForMesh(roof);
            },id));
        }
        await p.click("#sectionTool");
        assert(await p.evaluate(()=>active.meshes.some(m=>m.edgesRenderer&&!m.edgesRenderer.isEnabled)));
        await p.click("#closeTool");
        assert(await p.evaluate(()=>active.meshes.some(m=>m.edgesRenderer?.isEnabled)));
        await style("hdr");
        const glass=()=>p.evaluate(()=>active.meshes.find(m=>m.name.startsWith("Window")).material.name);
        assert.equal(await glass(),"Review glass");
        await p.check("#contact");await p.check("#room");await p.click("#walk");
        await p.waitForFunction(()=>scene.geometryBufferRenderer&&scene.reflectionProbes?.length===1&&
            scene.materials.some(m=>m.name==="Review glass"&&m.reflectionTexture?.name==="MaxLink room")&&scene.isReady());
        assert(await p.evaluate(()=>{
            const state={};visual.write(state);
            const room=scene.reflectionProbes[0];
            return state.contact&&state.room&&room.refreshRate===0&&room.renderList.length&&
                room.renderList.every(m=>m.material?.reflectionTexture!==room.cubeTexture);
        }));
        await p.click("#orbit");
        await p.waitForFunction(()=>!scene.geometryBufferRenderer&&!scene.reflectionProbes.length);
        await p.uncheck("#room");await p.uncheck("#contact");
        await p.uncheck("#glass");assert.equal(await glass(),"glass");
        await p.setInputFiles("#hdrFile",{name:"wrong.hdr",mimeType:"application/octet-stream",buffer:Buffer.from("invalid")});
        await p.waitForFunction(()=>$("lookStatus").textContent.includes("RGBE"));
        await p.evaluate(async()=>{
            const data=new DataTransfer();
            data.items.add(new File([visual.studio()],"local.hdr"));
            $("hdrFile").files=data.files;$("hdrFile").dispatchEvent(new Event("change"));
        });
        await p.waitForFunction(()=>$("lookStatus").textContent.includes("Local HDR active"));
        await style("original");
        assert(await p.evaluate(()=>!scene.environmentTexture&&active.meshes.every((m,i)=>m.material===sourceMaterials[i]&&!m.edgesRenderer)));
        assert.deepEqual(await read(),walnut);
        await style("clay");
        await p.click("#editFilm");
        await p.click("#filmAdd");
        assert.equal(await p.locator(".shot").count(),6);
        await p.click("[aria-label='Lower shot 1']");
        assert.equal(await p.inputValue("[aria-label='View 1']"),"1");
        for(let n=6;n>=3;n--)await p.click("[aria-label='Remove shot "+n+"']");
        for(const id of ["Hold 1","Hold 2","Move 1"]){
            await p.fill("[aria-label='"+id+"']","0.5");await p.keyboard.press("Tab");
        }
        assert.equal(await p.innerText("#filmDuration"),"1.5 s");
        await p.selectOption("[aria-label='Transition 1']","cut");
        assert.equal(await p.innerText("#filmDuration"),"1.0 s");
        await p.selectOption("[aria-label='Transition 1']","linear");
        const before=await p.evaluate(()=>scene.activeCamera.position.asArray());
        await p.click("#filmPlay");await p.waitForSelector("#filming");
        await p.waitForSelector("#filmDialog");
        assert.equal(await p.innerText("#filmStatus"),"Preview complete.");
        assert(await p.evaluate(a=>V.Distance(scene.activeCamera.position,V.FromArray(a))<.001,before));
        const size=()=>p.evaluate(()=>[canvas.width,canvas.height]);
        const originalSize=await size();
        await p.selectOption("#filmSize","1080");
        await p.click("#filmPlay");await p.waitForSelector("#filming");
        assert.deepEqual(await size(),[1920,1080]);
        await p.click("#filmCancel");assert.deepEqual(await size(),originalSize);
        await p.selectOption("#filmSize","720");
        const pending=p.waitForEvent("download",{timeout:50000});
        await p.click("#filmRecord");
        const file=await pending;
        const bytes=fs.readFileSync(await file.path());
        assert(bytes.length>1000);
        // Decode the downloaded file in an independent player. The local bridge
        // deliberately has no inline media sources in its content policy.
        const player=await browser.newPage();
        const [frames,width,height]=await player.evaluate(async src=>{
            const video=document.createElement("video");
            video.src=src;video.muted=true;
            const ended=new Promise((resolve,reject)=>{video.onended=resolve;video.onerror=reject;setTimeout(()=>reject(Error("Video timeout")),15000);});
            await video.play();await ended;
            return [video.getVideoPlaybackQuality().totalVideoFrames,video.videoWidth,video.videoHeight];
        },"data:video/"+file.suggestedFilename().split(".").pop()+";base64,"+bytes.toString("base64"));
        await player.close();
        assert.deepEqual([width,height],[1280,720]);
        assert.deepEqual(await size(),originalSize);
        assert(frames>=2);
        const settings=p.waitForEvent("download");await p.click("#downloadReview");
        const data=JSON.parse(fs.readFileSync(await (await settings).path(),"utf8"));
        assert.equal(data.style,"clay");assert.equal(data.sequence.length,2);assert.equal(data.sequence[0].view,1);
        assert(!JSON.stringify(data).includes("local.hdr"));
        await p.setViewportSize({width:375,height:812});
        await p.click("#more");await p.click("#editFilm");
        assert(await p.evaluate(()=>$("filmDialog").scrollWidth<=$("filmDialog").clientWidth&&$("filmList").scrollWidth<=$("filmList").clientWidth));
        await p.click("#filmPlay");await p.click("#filmCancel");
        assert(await p.isVisible("#filmDialog"));await p.click("#filmClose");
        assert.deepEqual(errors,[]);
        console.log("PASS • visual styles, local RGBE, glass, section edges, camera editor, mobile layout and "+frames+" decoded video frames");
    }catch(e){
        console.log(await p.evaluate(()=>[$("lookStatus")?.textContent,$("filmStatus")?.textContent,$("filmTime")?.textContent]),errors.slice(0,4));
        throw e;
    }finally{await p.close();}
};
