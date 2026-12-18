// Run with the URL of the built Blueprint walkthrough.
const {chromium}=require("playwright-core"),assert=require("node:assert/strict");
(async()=>{
 const b=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]});
 try{
 const p=await b.newPage({viewport:{width:1320,height:850},reducedMotion:"reduce"});
 const errors=[];
 p.on("pageerror",e=>{console.log(e.message);errors.push(e.message);});
 p.on("console",m=>{if(m.type()==="error"&&/shader|sampler|WebGL/i.test(m.text()))errors.push(m.text().slice(0,100));});
 p.setDefaultTimeout(150000);
 await p.goto(process.argv[2]+"#view=2&contact=0&room=0&cast=0&render=review");
 await p.waitForFunction(()=>typeof current!=="undefined"&&current?.objects&&!busy&&scene.isReady());
 const click=id=>p.locator("#"+id).click({timeout:25000});
 const shot=async name=>{
  await p.waitForFunction(()=>scene.isReady());
  await p.waitForTimeout(250);
  if(process.env.REVIEW_SHOTS)await p.screenshot({path:process.env.REVIEW_SHOTS+name+".jpg",quality:90});
 };
 const scenePoint=async()=>{
  const pos=await p.evaluate(()=>{
   const rect=canvas.getBoundingClientRect();
   for(let x=rect.width*.5;x>10;x-=32)for(let y=rect.height*.7;y<rect.height-30;y+=26){
    const hit=scene.pick(x,y,m=>m.isVisible&&m.isEnabled()&&m.isPickable);
    if(hit?.pickedMesh&&sceneObjects.surface(hit)&&presentation.materialName(hit.pickedMesh.material))
     return [x+rect.left,y+rect.top];
   }
  });
  assert(pos,"No editable object in frame");return pos;
 };
 const baked=()=>p.evaluate(()=>workspace.baked());
 await p.waitForFunction(()=>$("bakedLight")&&!$("bakedLight").disabled);
 const before=await baked();await click("bakedLight");assert.equal(await baked(),!before);
 await click("reviewUndo");assert.equal(await baked(),before);
 await click("pickFinish");const xy=await scenePoint();await p.mouse.click(...xy);
 assert.equal(await p.inputValue("#finishScope"),"part");
 await p.selectOption("#pickedFinish","2");await shot("material");
 const edits=()=>p.evaluate(()=>sceneObjects.snapshot().edits.length);
 assert.equal(await edits(),1);await click("reviewUndo");assert.equal(await edits(),0);
 await p.keyboard.press("Control+Shift+z");assert.equal(await edits(),1);
 await p.selectOption("#finishScope","shared");await p.selectOption("#pickedFinish","1");
 assert.equal(await p.evaluate(()=>presentation.finishChoice()),1);
 console.log("PASS · per-part and shared material picking");
 await click("editLights");await p.mouse.click(...xy);
 const state=()=>p.evaluate(()=>reviewTools.snapshot());
 assert.equal((await state()).lights.length,1);
 await p.fill("#lampY","2.35");await p.press("#lampY","Tab");
 assert.equal((await state()).lights[0].xyz[1],2.35);
 await click("lightAdd");await p.mouse.click(xy[0]-32,xy[1]);
 assert.equal((await state()).lights.length,2);
 const initial=(await state()).lights[1].power;
 await p.press("#lampPower","ArrowRight");assert((await state()).lights[1].power>initial);
 await p.keyboard.press("Control+z");assert.equal((await state()).lights[1].power,initial);
 await click("lightToggle");assert(!(await state()).lights[1].on);
 await click("reviewUndo");assert((await state()).lights[1].on);
 await shot("lights");await click("lightDelete");assert.equal((await state()).lights.length,1);
 console.log("PASS · light placement, coordinates and undo");
 await click("isolate");await click("hideRoof");
 assert(await p.evaluate(()=>audit.hidden().includes("Roof")));
 await click("reviewUndo");assert.deepEqual(await p.evaluate(()=>audit.hidden()),[]);
 await p.locator("#soloLayers button").first().click();
 assert.equal(await p.locator("#soloLayers input:checked").count(),1);
 await click("resetLayers");
 await p.selectOption("#focusZone","Living room");await shot("visibility");
 assert(await p.evaluate(()=>!!scene.clipPlane6));await click("resetLayers");
 assert(await p.evaluate(()=>!scene.clipPlane6));await click("reviewClose");
 await click("planTool");await click("measureTool");await p.selectOption("#dimensionMode","area");
 await p.selectOption("#snapMeasure","grid");
 const rect=await p.locator("#view").boundingBox();
 for(const [x,y] of [[.43,.45],[.56,.45],[.56,.66],[.43,.66]])await p.mouse.click(rect.x+x*rect.width,rect.y+y*rect.height);
 await click("keepMeasure");assert.equal((await state()).dimensions.length,1);
 await shot("area");await click("reviewUndo");assert.equal((await state()).dimensions.length,0);
 await click("reviewRedo");assert.equal((await state()).dimensions.length,1);
 await click("listMeasure");
 assert.match(await p.innerText("#reviewBody"),/m²/);
 await click("reviewDismiss");await click("closeTool");
 await click("sectionTool");await click("reverse");await click("reviewUndo");
 assert.equal(await p.getAttribute("#reverse","aria-pressed"),"false");
 await click("reviewRedo");assert.equal(await p.getAttribute("#reverse","aria-pressed"),"true");
 await click("toolHelp");assert.match(await p.innerText("#reviewHeading"),/Section/);
 await click("reviewDismiss");await click("closeTool");
 await click("videoTool");const n=await p.locator("#filmList .shot").count();
 await click("filmAdd");assert.equal(await p.locator("#filmList .shot").count(),n+1);
 await click("filmUndo");assert.equal(await p.locator("#filmList .shot").count(),n);
 await click("filmRedo");assert.equal(await p.locator("#filmList .shot").count(),n+1);
 await click("filmClose");await click("toolHelp");assert(await p.isVisible("#reviewDialog"));await click("reviewDismiss");
 console.log("PASS · visibility, area, grid and help");
 await click("isolate");await p.selectOption("#focusZone","Kitchen and dining");await click("reviewClose");
 const saved=await state();
 await p.evaluate(()=>workspace.open());await click("workspaceSave");
 const result=await p.innerText("#workspaceFeedback");assert.match(result,/Saved/);
 await click("workspaceClose");await click("editLights");await click("lightDelete");
 await p.evaluate(()=>workspace.open());await click("workspaceLoad");
 await p.waitForFunction(()=>$("workspaceFeedback").textContent.startsWith("Loaded"),null,{timeout:20000});
 assert.deepEqual(await state(),saved);
 await click("workspaceClose");await p.evaluate(()=>reviewTools.close());
 assert.equal(await p.evaluate(()=>!!scene.clipPlane6),true);
 assert.equal(await p.isDisabled("#reviewUndo"),true);
 await click("exitZone");assert.equal((await state()).zone,"");
 assert.deepEqual(errors,[]);console.log("PASS · project restore");
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
