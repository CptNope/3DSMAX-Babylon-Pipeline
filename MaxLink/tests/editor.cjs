// Run against a generated Blueprint site in a fresh Chrome profile.
const assert=require("node:assert/strict");
const {chromium}=require("playwright-core");
(async()=>{
 const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader","--use-angle=swiftshader"]});
 const p=await browser.newPage({viewport:{width:1120,height:800}});
 const errors=[];
 p.on("pageerror",e=>{errors.push(e.message);console.log(e.message);});
 p.setDefaultTimeout(60000);
 const click=id=>p.locator("#"+id).click();
 const shot=async name=>{
  if(process.env.TEST_SHOTS)await p.screenshot({path:process.env.TEST_SHOTS+"/editor-"+name+".jpg",quality:80});
 };
 const ready=async()=>{
  await p.waitForFunction(()=>typeof current!=="undefined"&&current?.objects&&!busy&&scene.isReady());
  await p.evaluate(()=>{$("shade").checked=false;lighting();});
 };
 const choose=label=>p.selectOption("#objectList",{label});
 try{
  await p.goto(new URL("#view=2&assets=edit&style=original&room=0&contact=0",process.argv[2]).href);
  await ready();
  await choose("Porch Chair");await click("objectFocus");
  await p.waitForFunction(()=>scene.getMeshByName("Object handles")&&$("objectMarker").hidden===false);
  await p.evaluate(()=>new Promise(r=>scene.onAfterRenderObservable.addOnce(()=>r(true))));
  await shot("move");
  const dragHandle=async()=>{
   const xy=await p.evaluate(()=>{
    const b=canvas.getBoundingClientRect(),anchor=scene.getMeshByName("Object handles");
    const depth=V.Dot(anchor.position.subtract(orbit.position),orbit.getForwardRay().direction);
    const tip=anchor.position.add(new V(0,depth*.094,0));
    const point=V.Project(tip,B.Matrix.IdentityReadOnly,scene.getTransformMatrix(),new B.Viewport(0,0,b.width,b.height));
    return [b.left+point.x,b.top+point.y];
   });
   await p.mouse.move(...xy);await p.mouse.down();
   await p.mouse.move(xy[0],xy[1]-34,{steps:6});await p.mouse.up();
  };
  await dragHandle();
  assert(Number(await p.inputValue("#objectY"))>.01,"vertical drag");
  await click("objectUndo");assert.equal(await p.inputValue("#objectY"),"-0.025");
  // The woven porch chair now has a single atlas. Exercise batched finishes on the dresser.
  await choose("Dressing Cabinet");await click("objectFocus");
  const part=await p.evaluate(()=>$("objectPart").querySelectorAll("option").length);
  assert(part>=4);
  const hardware=await p.evaluate(()=>Array.from($("objectPart").options).find(o=>o.text.includes("brass")).value);
  await p.selectOption("#objectPart",hardware);
  const indices=()=>p.evaluate(()=>active.meshes.find(m=>m.name==="Furniture brass").getTotalIndices());
  const before=await indices();
  await p.selectOption("#objectFinish","15");
  const after=await indices();assert(after<before&&after>0);
  const parts=()=>p.evaluate(()=>sceneObjects.extras().map(m=>[m.name,m.material?.name,m.isVisible,m.checkCollisions]));
  assert.equal((await parts()).length,1);
  await click("rotateHandle");await shot("rotate");
  await click("scaleHandle");await shot("scale");
  await dragHandle();
  assert.notEqual(await p.inputValue("#objectScale"),"1","scale drag");
  await click("objectUndo");
  await click("objectCopy");
  const copy=await p.locator("#objectList option:checked").innerText();
  assert(copy.includes("Copy"));
  assert.equal((await parts()).length,part);
  await p.selectOption("#objectFinish","2");
  assert.equal(await indices(),after);
  assert((await parts())[0][1].includes("Indigo linen"));
  assert((await parts()).some(([m,f])=>m.includes("Copy")&&f.includes("Sage")));
  await shot("copy");
  await p.reload();await ready();
  assert.equal((await parts()).length,part);
  await choose(copy);await click("objectDelete");assert.equal((await parts()).length,1);
  await click("objectUndo");assert.equal((await parts()).length,part);
  await click("objectClear");assert.equal(await indices(),before);assert.deepEqual(await parts(),[]);
  await choose("Living Sofa");await click("objectCopy");await p.selectOption("#objectFinish","3");
  assert.equal((await parts()).length,2);
  await click("objectClear");assert.deepEqual(await parts(),[]);
  await click("assetDone");await click("videoTool");
  const pose=()=>p.evaluate(()=>scene.activeCamera.position.asArray());
  const start=await pose();
  await click("timelineOpen");
  await shot("timeline");
  const first=await pose();
  await p.locator("#timelineSeek").press("End");
  assert.notDeepEqual(await pose(),first);
  await p.locator("#timelineSeek").press("Home");
  const grip=await p.locator("#timelineTrack .hold span").first().boundingBox();
  await p.mouse.move(grip.x+6,grip.y+10);await p.mouse.down();
  await p.mouse.move(grip.x+48,grip.y+10,{steps:4});await p.mouse.up();
  assert.equal(await p.inputValue("#timelineHold"),"2.5");
  await p.selectOption("#timelineEase","cut");assert(await p.isDisabled("#timelineMove"));
  await click("timelineLater");
  assert.equal(await p.inputValue("#timelineView"),"0");
  await click("timelinePlay");await p.waitForFunction(()=>Number($("timelineSeek").value)>5.1);
  await click("timelinePlay");
  await p.setViewportSize({width:390,height:780});
  await shot("phone");
  assert(await p.evaluate(()=>$("timeline").scrollWidth<=$("timeline").clientWidth));
  await click("timelineDone");assert.equal(await p.inputValue("[aria-label='Hold 2']"),"2.5");
  assert(await p.evaluate(v=>V.Distance(scene.activeCamera.position,V.FromArray(v))<.001,start));
  await p.reload();await ready();await click("assetDone");await click("videoTool");
  assert.equal(await p.inputValue("[aria-label='Transition 2']"),"cut");
  assert.deepEqual(errors,[]);
  console.log("PASS • per-part finishes, copies, undo, reload, timeline, drag duration, preview, restore");
 }catch(error){await shot("failure");throw error;}
 finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
