// Built Blueprint walkthrough. Use Chrome with a fresh storage context.
const {chromium}=require("playwright-core"),assert=require("node:assert/strict");
(async()=>{
 const b=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]});
 try{
 const p=await b.newPage({viewport:{width:1440,height:980},hasTouch:true,reducedMotion:"reduce"});
 p.setDefaultTimeout(30000);
 const errors=[];
 p.on("pageerror",e=>{console.log(e.message);errors.push(e.message);});
 p.on("console",e=>{if(e.type()==="error"&&/shader|sampler/i.test(e.text()))errors.push(e.text().slice(0,120));});
 await p.goto(process.argv[2]+"#view=2&contact=0&room=0&cast=0&render=review");
 await p.waitForFunction(()=>typeof current!=="undefined"&&current?.objects&&!busy&&scene.isReady(),null,{timeout:150000});
 const click=id=>p.click("#"+id);
 const select=(id,v)=>p.selectOption("#"+id,v);
 const ready=async()=>{await p.waitForFunction(()=>!!document.querySelector("#sheetMount svg")&&!$("sheetSVG").disabled);await p.waitForTimeout(250);};
 const tools=()=>p.evaluate(()=>reviewTools.snapshot());
 const shot=async name=>{
    if(process.env.SHEET_SHOTS)await p.screenshot({path:process.env.SHEET_SHOTS+name+".jpg",quality:93});
 };
 await click("editLights");
 assert.equal(await p.locator("#fixtureSelect option").count(),52);
 const fixture="Light · LivingMantelS";
 const at=await p.evaluate(name=>{
    const point=sceneObjects.fixture(name).point;
    const r=canvas.getBoundingClientRect(),q=V.Project(point,B.Matrix.IdentityReadOnly,scene.getTransformMatrix(),new B.Viewport(0,0,r.width,r.height));
    for(let i=-18;i<=18;i+=3)for(let j=-18;j<=18;j+=3){
        const hit=scene.pick(q.x+i,q.y+j,m=>m.isEnabled()&&m.isVisible&&m.isPickable);
        if(hit?.pickedMesh&&sceneObjects.surface(hit)?.name===name)return [r.x+q.x+i,r.y+q.y+j];
    }
 },fixture);
 assert(at);await click("fixturePick");await p.mouse.click(...at);
 assert.equal((await tools()).lights[0].fixture,fixture);
 await select("lampType","spot");await click("lampAim");
 const r=await p.locator("#view").boundingBox();await p.mouse.click(r.x+r.width*.37,r.y+r.height*.8);
 assert((await tools()).lights[0].tilt>0);
 await p.press("#lampBeam","ArrowRight");assert.equal((await tools()).lights[0].beam,41);
 await click("reviewUndo");assert.equal((await tools()).lights[0].beam,40);
 await click("reviewRedo");await p.press("#lampSoft","ArrowRight");
 const beam=await p.evaluate(()=>{
    const l=scene.lights.find(l=>l instanceof B.SpotLight);return [l.angle,l.innerAngle];
 });
 assert(Math.abs(beam[0]-41*Math.PI/180)<1e-5);assert(Math.abs(beam[1]/beam[0]-.70)<1e-5);
 await p.waitForTimeout(500);await shot("spotlight");
 await select("fixtureSelect","Light1 Lamp");await select("fixtureSelect","Dining Pendant");
 assert.equal((await tools()).lights.filter(s=>s.on).length,2);
 assert(await p.isDisabled("#lightToggle"));
 await select("lightChoice","1");await click("lightToggle");await select("lightChoice","2");await click("lightToggle");
 assert((await tools()).lights[2].on);
 await click("reviewClose");console.log("PASS · fixture pick, photometric spotlight angles, aiming, history and active budget");
 await click("drawingTool");await ready();await click("wholeDimensions");
 const bounds=await p.locator("#sheetMount svg").boundingBox();
 const tap=(x,y)=>p.mouse.click(bounds.x+x*bounds.width,bounds.y+y*bounds.height);
 await select("chainSnap","grid");await click("startChain");
 await tap(.29,.77);await tap(.52,.77);await tap(.68,.77);await click("chainOffset");await tap(.47,.88);
 const saved=await tools(),chain=saved.sheets.dimensions[2];
 assert.equal(chain.points.length,3);assert.equal(chain.axis,0);
 assert.equal(await p.locator("[data-chain]").count(),3);
 await click("chainUndo");assert.equal((await tools()).sheets.dimensions.length,2);
 await click("chainRedo");assert.deepEqual(await tools(),saved);
 await p.locator("#chainList button").filter({hasText:"Edit"}).last().click();
 await select("chainPoint","1");
 await p.fill("#chainU",String(chain.points[0][0]));await click("chainSave");
 assert.match(await p.innerText("#chainPreview"),/Separate/);
 await select("chainSnap","fine");await click("chainRepick");await tap(.55,.77);await click("chainSave");
 const revised=(await tools()).sheets.dimensions[2];
 assert.notDeepEqual(revised.points,chain.points);
 assert(revised.points[1].every(n=>Math.abs(n*100-Math.round(n*100))<1e-6));
 await click("chainUndo");assert.deepEqual(await tools(),saved);
 console.log("PASS · dimension edit, duplicate guard, 1 cm repick and undo");
 await select("drawingScale","25");assert(await p.isDisabled("#sheetPrint"));await select("drawingScale","0");
 await select("drawingUnit","ft");assert.match(await p.innerText("#chainList"),/′/);await select("drawingUnit","mm");
 await shot("chain");
 const [dl]=await Promise.all([p.waitForEvent("download"),click("sheetSVG")]);
 const svg=await require("node:fs/promises").readFile(await dl.path(),"utf8");
 assert(svg.includes('width="297mm"')&&svg.includes('height="420mm"')&&svg.includes("data:image/png")&&svg.includes("data-chain"));
 await p.evaluate(()=>window.print=()=>{});
 await click("sheetSet");await click("setGo");await p.waitForSelector("#drawingPrintPage svg",{state:"attached",timeout:60000});
 assert.equal(await p.locator("#drawingPrintPage svg").count(),6);
 assert.equal((await p.locator("#drawingPrintPage svg").allTextContents()).filter(s=>s.includes("elevation")).length,4);
 await p.evaluate(()=>dispatchEvent(new Event("afterprint")));
 await select("drawingView","right");await ready();await click("wholeDimensions");await shot("elevation");
 console.log("PASS · grid chain, overall dimensions, undo, paper fit, units, SVG and six-sheet print set");
 await click("sheetDone");const expected=await tools();
 await p.evaluate(()=>workspace.open());await click("workspaceSave");await click("workspaceClose");
 await click("editLights");await click("lightDelete");await click("reviewClose");
 await p.evaluate(()=>workspace.open());await click("workspaceLoad");
 await p.waitForFunction(()=>$("workspaceFeedback").textContent.startsWith("Loaded"));
 assert.deepEqual(await tools(),expected);await click("workspaceClose");
 await p.setViewportSize({width:390,height:844});await click("drawingTool");await ready();
 assert.equal(await p.inputValue("#drawingView"),"right");
 assert(await p.evaluate(()=>$("drawingDesk").scrollWidth<=innerWidth+1));
 await shot("phone");await click("sheetDone");assert.deepEqual(errors,[]);
 console.log("PASS · saved fixtures and dimension chains restored, phone layout");
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
