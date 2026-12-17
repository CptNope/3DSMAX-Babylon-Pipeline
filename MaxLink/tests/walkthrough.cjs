// Run with a generated Blueprint tour URL. A fresh profile keeps drafts private.
const {chromium}=require("playwright-core");
const assert=require("node:assert/strict");
(async()=>{
 const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader","--use-angle=swiftshader"]});
 const errors=[];
 const p=await browser.newPage({viewport:{width:1000,height:690}});
 p.setDefaultTimeout(60000);
 p.on("pageerror",e=>{errors.push(e.message);console.error(e.message);});
 const shot=async name=>{
  if(process.env.TEST_SHOTS)await p.screenshot({path:process.env.TEST_SHOTS+"/"+name+".jpg",quality:75});
 };
 const click=id=>p.locator("#"+id).click();
 const ready=()=>p.waitForFunction(()=>typeof current!=="undefined"&&current?.objects&&!busy&&$("objectList").options.length>1);
 try{
  await p.goto(new URL("#view=2&style=original&room=0&contact=0",process.argv[2]).href);
  await ready();
  await p.evaluate(()=>{$("shade").checked=false;lighting();});
  await click("assetToggle");await click("objectMode");
  const choose=label=>p.selectOption("#objectList",{label});
  const arms=()=>p.evaluate(()=>{
   const mesh=active.meshes.find(m=>m.name==="Furniture upholstery"),pts=mesh.getVerticesData("position");
   return ["Living armchair","Family armchair"].map(label=>{
    const [key,start]=current.objects.find(o=>o.label===label).parts.find(([k])=>k==="upholstery");
    return Array.from(pts.slice(start*3,start*3+3));
   });
  });
  const base=await arms();
  await choose("Living armchair");
  const x=Number(await p.inputValue("#objectX"));
  await p.fill("#objectX",String(x+.5));await p.keyboard.press("Tab");
  const changed=await arms();
  assert.ok(Math.abs(changed[0][0]-base[0][0]-.5)<.002);
  assert.deepEqual(changed[1],base[1]);
  await shot("scene-edit");
  await click("objectUndo");assert.deepEqual(await arms(),base);
  await choose("Living Sofa");
  const sofa=()=>p.evaluate(()=>active.meshes.filter(m=>m.name==="Prop").map(m=>m.position.asArray()));
  const before=await sofa();
  await p.locator("#objectYaw").press("ArrowRight");
  const after=await sofa();
  assert.notDeepEqual(after[0],before[0]);assert.notDeepEqual(after[1],before[1]);
  assert.deepEqual(after.slice(2),before.slice(2));
  await p.reload();await ready();assert.deepEqual(await sofa(),after);
  await p.evaluate(()=>{$("shade").checked=false;lighting();});
  await p.setViewportSize({width:390,height:780});
  await click("assetToggle");await click("objectMode");await choose("Living Sofa");
  await shot("scene-phone");
  await click("objectReset");assert.deepEqual(await sofa(),before);
  await click("assetDone");
  await click("videoTool");await shot("video-phone");await click("mapRoute");
  await p.waitForFunction(()=>scene.activeCamera.name==="Floor plan");
  for(const [x,z] of [[-1,-2],[-2,-2],[-2,-3]]){
   const xy=await p.evaluate(([x,z])=>{
    const box=canvas.getBoundingClientRect(),cam=scene.activeCamera;
    return [box.x+box.width*(.5+(x-cam.position.x)/cam.orthoRight/2),
            box.y+box.height*(.5+(z-cam.position.z)/cam.orthoTop/2)];
   },[x,z]);
   await p.mouse.click(...xy);
  }
  console.log(await p.innerText("#routeInfo"));
  await shot("route-phone");
  assert.match(await p.innerText("#routeInfo"),/^3 /);
  await click("routeUndo");await click("routeFinish");
  assert.equal(await p.locator(".shot").count(),2);
  assert.equal(await p.innerText("#filmDuration"),"3.0 s");
  await p.setViewportSize({width:768,height:540});
  await click("filmPlay");await p.waitForSelector("#filmDialog");
  assert.equal(await p.innerText("#filmStatus"),"Preview complete.");
  const capture=async live=>{
   const download=p.waitForEvent("download");
   await click(live?"liveRecord":"filmRecord");
   if(live){
    await p.keyboard.down("w");await p.waitForTimeout(1800);await p.keyboard.up("w");
    await click("stopLive");
   }
   const file=await download;
   assert.match(file.suggestedFilename(),/\.(webm|mp4)$/);
   const data=require("node:fs").readFileSync(await file.path());
   assert.ok(data.length>2000);
   const frames=await p.evaluate(async base64=>{
    const video=document.createElement("video");video.muted=true;
    video.src="data:video/webm;base64,"+base64;
    await video.play();await new Promise(resolve=>video.onended=resolve);
    return video.getVideoPlaybackQuality().totalVideoFrames;
   },data.toString("base64"));
   console.log(live?"Walk":"Path",data.length,frames);
   assert.ok(frames>1);
  };
  await capture(false);await click("videoTool");await capture(true);
  assert.deepEqual(errors,[]);
  console.log("PASS • individual edits, undo, reload, plan, route and live video");
 }catch(e){
  console.log(await p.evaluate(()=>[$("alert").textContent,$("filmStatus").textContent,$("objectHint").textContent,$("routeInfo").textContent]));
  await shot("tool-failure");throw e;
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
