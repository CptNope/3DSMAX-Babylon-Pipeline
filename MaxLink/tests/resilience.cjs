// Run against a built Blueprint walkthrough with a clean, isolated origin.
const {chromium}=require("playwright-core"),assert=require("node:assert/strict");
(async()=>{
 const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]});
 try{
    const p=await browser.newPage({viewport:{width:820,height:630},hasTouch:true,reducedMotion:"reduce"});
    const errors=[];
    p.on("pageerror",e=>{errors.push(e.message);console.error(e.message);});
    p.on("console",m=>{if(m.type()==="error"&&/shader|sampler|WebGL/i.test(m.text()))errors.push(m.text().slice(0,180));});
    p.setDefaultTimeout(100000);
    const ready=()=>p.waitForFunction(()=>typeof current!=="undefined"&&current?.objects&&!busy&&scene.isReady());
    await p.goto(process.argv[2]+"#view=2&contact=0&room=0&cast=0&render=review");
    await ready();
    const click=id=>p.locator("#"+id).click(),tools=()=>p.evaluate(()=>reviewTools.snapshot());
    await click("editLights");
    await p.selectOption("#fixtureSelect","Light1 Lamp");
    await p.selectOption("#lampType","spot");
    await click("lampShadow");
    const maps=()=>p.evaluate(()=>scene.lights.filter(l=>l.name.startsWith("Review")).map(l=>{
        const target=l.getShadowGenerator()?.getShadowMap();
        return [!!target,!!target?.isCube,target?.renderList?.length||0];
    }));
    await ready();let [map]=await maps();
    assert(map[0]&&!map[1]&&map[2]>5);
    await p.selectOption("#lampType","point");await ready();[map]=await maps();
    assert(map[0]&&map[1]&&map[2]>5);
    await click("reviewUndo");assert.equal((await maps())[0][1],false);
    await click("lampShadow");assert.equal((await maps())[0][0],false);
    await click("reviewClose");
    console.log("PASS · spotlight and cube maps, casters, undo and release");
    await p.evaluate(()=>{
        dimensions.restore([{type:"distance",units:"mm",points:[[0,1,0],[1,1,0]]}]);dimensions.list();
    });
    await p.getByRole("button",{name:"Edit",exact:true}).last().click();
    await p.selectOption(".pointEdit select","1");await p.fill(".pointEdit input:first-of-type >> nth=0","1250");
    await p.locator(".pointEdit button").first().click();
    assert.equal((await tools()).dimensions[0].points[1][0],1.25);
    await click("reviewDismiss");
    const snapped=await p.evaluate(()=>{
        const vp=new B.Viewport(0,0,canvas.clientWidth,canvas.clientHeight);
        const a=scene.activeCamera.getForwardRay(3).origin.add(scene.activeCamera.getForwardRay().direction.scale(2)),b=a.add(new V(.2,.1,.1));
        return ["vertex","middle"].map((kind,i)=>{
            const pt=i?V.Lerp(a,b,.5):a,q=V.Project(pt,B.Matrix.IdentityReadOnly,scene.getTransformMatrix(),vp);
            $("snapMeasure").value=kind;
            return V.Distance(pt,dimensions.snap(V.Zero(),null,[[a,b]],null,q.x,q.y));
        });
    });
    assert(snapped.every(n=>n<1e-5));
    console.log("PASS · endpoint, midpoint and saved measurement edits");
    const start=await p.evaluate(()=>engine.getHardwareScalingLevel());
    await p.evaluate(()=>{
        presentation.visit(0);
        window.slowFrame=scene.onBeforeRenderObservable.add(()=>{
            orbit.alpha+=.002;
            const until=performance.now()+53;while(performance.now()<until){}
        });
    });
    await p.waitForFunction(n=>engine.getHardwareScalingLevel()>n,start,{timeout:30000});
    await p.evaluate(()=>scene.onBeforeRenderObservable.remove(window.slowFrame));
    await p.waitForFunction(n=>Math.abs(engine.getHardwareScalingLevel()-n)<1e-5,start);
    console.log("PASS · sustained frame pressure reduces resolution, resting restores it");
    await p.evaluate(()=>{
        for(let i=0;i<4;i++){
            $("sun").value=String(.6+i*.1);
            const data=inspection.saved();data[0].points[1][0]=i+2;dimensions.restore(data);
            dispatchEvent(new Event("pagehide"));
        }
    });
    const backup=await p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith("maxlink:rollback:")).map(k=>JSON.parse(localStorage.getItem(k))));
    assert.equal(backup.length,3);assert(backup.every(b=>b.notes===null));
    await p.evaluate(()=>localStorage.setItem(Object.keys(localStorage).find(k=>k.startsWith("maxlink:rollback:")).replace(/[^:]+$/,"z"),"{"));
    await p.reload();await ready();
    await click("recoveryShow");assert.match(await p.innerText("#backupStatus"),/Skipped/);
    await click("recoverBackup");
    await p.waitForFunction(()=>$("workspaceFeedback").textContent.startsWith("Loaded"));
    assert.equal((await tools()).dimensions[0].points[1][0],5);
    await click("workspaceRevert");await p.waitForFunction(()=>!$("workspaceDialog").hasAttribute("aria-busy"));
    assert.equal((await tools()).dimensions.length,0);
    await click("autoBackup");
    await p.fill("#workspaceName","Manual safety copy");await click("backupNow");
    assert.match(await p.innerText("#workspaceFeedback"),/Recovery copy saved/);
    assert.equal(await p.locator("#backupList option").count(),3);
    assert.match(await p.innerText("#backupDetails"),/0 measurements/);
    const [dl]=await Promise.all([p.waitForEvent("download"),click("downloadBackup")]);
    const copy=JSON.parse(await require("node:fs/promises").readFile(await dl.path(),"utf8"));
    assert.equal(copy.name,"Manual safety copy");assert.equal(copy.notes,null);
    await click("workspaceClose");
    assert.deepEqual(errors,[]);
    console.log("PASS · recovery rotation, damaged record, reload, restore and undo");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
