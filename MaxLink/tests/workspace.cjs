// Pass the URL of the generated Blueprint tour (the test visits its sibling Garden study). Each context gets separate storage.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {chromium}=require("playwright-core");
(async()=>{
 const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader","--use-angle=swiftshader"]});
 let p;
 const errors=[];
 const click=id=>p.locator("#"+id).click();
 const open=async width=>{
    p=await browser.newPage({viewport:{width,height:810}});
    p.on("pageerror",e=>{errors.push(e.message);console.log("Page",e.message);});
    p.setDefaultTimeout(65000);
    await p.goto(new URL("../../garden/#assets=edit&style=original",process.argv[2]).href);
    await p.waitForFunction(()=>typeof current!=="undefined"&&current?.showcase==="garden"&&!busy&&scene.isReady());
    await p.evaluate(()=>{$("shade").checked=false;lighting();});
 };
 const shot=async name=>{
    if(process.env.TEST_SHOTS)await p.screenshot({path:process.env.TEST_SHOTS+"/config-"+name+".jpg",quality:78});
 };
 const read=()=>p.evaluate(()=>sceneObjects.snapshot());
 const apply=async(id,value)=>{await p.fill("#"+id,String(value));await p.keyboard.press("Tab");};
 const load=async data=>{
    const previous=await p.innerText("#workspaceFeedback");
    await p.setInputFiles("#workspaceInput",{name:"scene.maxlink.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(data))});
    await p.waitForFunction(previous=>!$("workspaceDialog").hasAttribute("aria-busy")&&$("workspaceFeedback").textContent!==previous,previous);
    return p.innerText("#workspaceFeedback");
 };
 try{
    await open(1150);
    await p.fill("#treeSearch","Chair");
    await click("treeAll");
    const initial=await read();console.log(initial.selection);
    assert.equal(initial.selection.length,2);
    await p.fill("#setName","Pool chairs");await click("saveSet");
    await click("clearPick");
    await p.click('[aria-label="Select Pool chairs"]');
    await p.click("#snaps summary");
    await p.selectOption("#snapGrid",".25");await p.selectOption("#snapAngle","15");
    await p.selectOption("#snapScale",".1");
    await shot("group");
    const start=await p.evaluate(()=>active.meshes.filter(m=>/^Chair (east|west)$/.test(m.name)).map(m=>m.getBoundingInfo().boundingBox.centerWorld.asArray()));
    await apply("objectX",3.11);
    const moved=new Map((await read()).edits);
    assert.equal(moved.get(initial.selection.at(-1)).at[0],3);
    const delta=await p.evaluate(()=>active.meshes.filter(m=>/^Chair (east|west)$/.test(m.name)).map(m=>m.getBoundingInfo().boundingBox.centerWorld.asArray()));
    assert(Math.abs(delta[0][0]-start[0][0]-delta[1][0]+start[1][0])<.001);
    await click("objectUndo");assert.equal((await read()).edits.length,0);
    await p.evaluate(()=>{for(const [id,v] of [["objectYaw",22],["objectScale",1.15]]){$(id).value=v;$(id).onchange();}});
    const group=(await read()).edits;
    assert(group.every(([,e])=>Math.abs(e.scale-1.2)<.001));
    assert(group.every(([,e])=>Math.abs(e.yaw-15)<.01));
    await click("objectCopy");assert.equal((await read()).selection.length,2);
    await p.selectOption("#objectFinish","3");
    await click("assetDone");
    await p.evaluate(async()=>{
        const layout=await library.prepare({version:1,rules:[{node:"Reading bench",preset:"bench",at:[0,0,1],scale:1,yaw:0}]});
        library.restore(layout);
    });
    await click("assetToggle");await click("objectMode");
    await p.fill("#treeSearch","Reading bench");
    await p.click('[aria-label="Select Reading bench"]');
    assert.equal((await read()).selection.length,3);
    await apply("objectX",2.26);
    assert.equal(await p.evaluate(()=>library.snapshot().rules[0].at[0]),2.25);
    await click("objectUndo");assert.equal(await p.evaluate(()=>library.snapshot().rules[0].at[0]),0);
    await click("assetDone");
    await p.evaluate(()=>{
        $("lightPreset").value="golden";$("lightPreset").onchange();
        $("firm").value="Garden study";
        $("layerRows").querySelector('[aria-label="Roof"]').click();
        $("retain").checked=true;presentation.preview(2);
        presentation.appendRoute([presentation.currentPose("New camera")]);
        film.restore([{view:0,hold:1,move:2,ease:"smooth"},{view:6,hold:2,move:1,ease:"linear"}]);
        pins.restore([{point:[1,2,3],text:"Private review",scheme:"",view:presentation.currentPose("Note")}]);
    });
    await click("projectSwitch");await click("menuFiles");
    await p.fill("#workspaceName","Pool option");
    await click("workspaceSave");
    await shot("saved");
    const download=p.waitForEvent("download");await click("workspaceDownload");
    const config=JSON.parse(fs.readFileSync(await (await download).path(),"utf8"));
    assert.equal(config.notes,null);assert.equal(config.review.sequence[1].view,6);
    assert.equal(config.objects.edits.length,4);assert.equal(config.objects.sets[0][0],"Pool chairs");
    await click("workspaceClose");await click("assetToggle");await click("objectClear");
    assert.equal((await read()).edits.length,0);
    await p.evaluate(()=>localStorage.setItem("maxlink:workspace:1:"+current.hash+":z","{"));
    await click("assetProject");
    assert.match(await p.innerText("#workspaceFeedback"),/unreadable/);
    assert.equal(await p.locator("#workspaceList option").count(),1);
    await click("workspaceLoad");
    await p.waitForFunction(()=>$("workspaceFeedback").textContent.includes("Loaded"));
    assert.equal((await read()).edits.length,4);
    assert.equal(await p.innerText("#pinCount"),"1");
    await click("workspaceRevert");await p.waitForFunction(()=>!$("workspaceDialog").hasAttribute("aria-busy"));
    assert.equal((await read()).edits.length,0);
    await p.close();await open(390);
    await click("assetProject");
    assert.match(await load({...config,hash:"wrong"}),/different model/);
    assert.match(await load({...config,objects:{...config.objects,edits:[["Bogus",{}]]}}),/Check object/);
    assert.equal((await read()).edits.length,0);
    assert.match(await load(config),/^Loaded/);
    assert.deepEqual((await read()).edits,config.objects.edits);
    assert.equal(await p.evaluate(()=>library.placements().length),1);
    assert.equal((await read()).selection.length,3);
    assert.equal(await p.inputValue("#firm"),"Garden study");
    assert.equal(await p.inputValue("#lightPreset"),"golden");
    assert.equal(await p.innerText("#pinCount"),"0");
    assert.equal(await p.evaluate(()=>$("shots").options.length),7);
    assert.equal(await p.evaluate(()=>audit.hidden().includes("Roof")),true);
    await shot("mobile");
    await click("workspaceClose");await click("assetToggle");await click("objectMode");
    await p.fill("#treeSearch","Chair");await shot("tree");
    assert(await p.evaluate(()=>$("library").scrollWidth<=$("library").clientWidth));
    await click("assetDone");await click("videoTool");
    assert.equal(await p.inputValue("[aria-label='View 2']"),"6");
    assert.deepEqual(errors,[]);
    console.log("PASS • hierarchy, group transform, snap, copies, backup, portable settings, validation and private notes");
 }catch(e){
    if(p&&!p.isClosed()){
      console.log(await p.evaluate(()=>["alert","workspaceFeedback","objectHint"].map(id=>document.getElementById(id)?.textContent)));
      await shot("failure");
    }
    throw e;
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
