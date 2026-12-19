// Run with Chrome against a built Blueprint tour.
const {chromium}=require("playwright-core");
const assert=require("node:assert/strict");
const sharp=require("sharp");
(async()=>{
 const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]});
 const page=await browser.newPage({viewport:{width:1100,height:780},reducedMotion:"reduce"});
 page.setDefaultTimeout(95000);
 const errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 page.on("console",m=>{if(m.type()==="error"||/feedback loop/i.test(m.text()))errors.push(m.text().slice(0,180));});
 try{
  await page.goto(process.argv[2]+"#view=3&render=cinematic&room=1&samples=8&transmit=1");
  await page.waitForFunction(()=>typeof current!=="undefined"&&current?.objects&&!busy&&scene.isReady()&&renderTools.cinematic());
  const rest=async()=>{
   await page.evaluate(()=>new Promise(resolve=>scene.onAfterRenderObservable.addOnce(()=>resolve(true))));
   await page.waitForFunction(()=>scene.isReady()&&indirect.settled()&&optics.settled());
   const result=await page.evaluate(()=>optics.state());
   assert(!result.failed);return result;
  };
  await page.locator("#renderPanel summary").click();
  await page.click("#matchLens");
  const view=await rest();
  assert.equal(view.frames,8);assert(view.plateReady&&view.receivers>4);
  assert.equal(view.plane,"Maple boards");
  if(process.env.TEST_SHOTS)await page.screenshot({path:process.env.TEST_SHOTS+"/optics-panel.jpg"});
  const grab=async()=>sharp(await page.locator("#view").screenshot()).resize(400,260,{fit:"fill"}).greyscale().raw().toBuffer();
  const glass=await grab();
  await page.uncheck("#paneLight");
  const disabled=await rest();
  assert(!disabled.plateReady&&!disabled.pane);
  const base=await grab();
  const changed=base.filter((v,i)=>Math.abs(v-glass[i])>5).length;
  assert(changed>250,"Glass must affect the rendered view");
  const link=await page.evaluate(()=>presentation.viewURL().href);
  assert.match(link,/transmit=0/);assert.match(link,/samples=8/);
  console.log("PASS transmission",changed,"pixels and view settings");
  const before=await rest();
  await page.evaluate(()=>{
   $("bearing").value="215";$("bearing").dispatchEvent(new Event("input"));
  });
  const moved=await rest();
  assert(moved.captures>before.captures);
  const idle=await rest();
  assert.equal(moved.captures,idle.captures,"Idle captures must be reused");
  await page.evaluate(()=>$("wire").click());
  await page.waitForFunction(()=>scene.forceWireframe&&!optics.state().frames&&!optics.state().plateReady);
  await page.evaluate(()=>$("wire").click());
  const solid=await rest();
  assert(solid.captures>idle.captures&&solid.frames===8,"Return from wireframe must rebuild the solid room");
  // Inspect the actual projection at draw time, after contact shading.
  const positions=await page.evaluate(async()=>{
   const positions=[];
   const ob=scene.onBeforeDrawPhaseObservable.add(()=>{
    const frame=optics.state().frames;
    if(frame)positions.push([frame,scene.getProjectionMatrix().m[8],renderTools.reduced()]);
   });
   walk.rotation.y+=.09;
   await new Promise(resolve=>{
    const end=scene.onAfterRenderObservable.add(()=>{
     if(positions.length>=8){scene.onAfterRenderObservable.remove(end);resolve();}
    });
   });
   scene.onBeforeDrawPhaseObservable.remove(ob);
   return positions;
  });
  assert(positions.every(([, ,reduced])=>!reduced),"Only refine at full resolution");
  assert.equal(new Set(positions.map(p=>p[1])).size,8);
  assert.deepEqual(positions.map(p=>p[0]),[1,2,3,4,5,6,7,8]);
  console.log("PASS changed reflection, history reset and eight distinct subpixel samples");
  await page.evaluate(()=>{$("paneLight").click();$("refine").value="32";$("stillScale").value="2";});
  const saved=page.waitForEvent("download");
  await page.click("#saveStill");
  const file=await saved;
  assert.equal(await file.failure(),null);
  const meta=await sharp(await file.path()).metadata();
  const native=await page.evaluate(()=>[engine.getRenderWidth(),engine.getRenderHeight()]);
  assert.deepEqual([meta.width,meta.height],native.map(n=>n*2));
  console.log("PASS 32-sample 2× still export",meta.width,meta.height);
  // Check both sides of one window without changing named cameras.
  await page.evaluate(()=>{$("refine").value="0";presentation.apply({mode:"walk",eye:[-2.89,1.54,.09],target:[-2.89,1.54,-.8]});});
  const outside=await rest();
  await page.evaluate(()=>{presentation.apply({mode:"walk",eye:[-2.89,1.54,-.21],target:[-2.89,1.54,.7]});});
  const inside=await rest();
  assert(outside.pane?.[2]<-.99&&inside.pane?.[2]>.99,"Mirror must face the current side of the window");
  assert(inside.captures>outside.captures&&inside.plateReady,"Crossing a window must refresh the room");
  assert(await page.evaluate(()=>scene.reflectionProbes.some(p=>Math.abs(p.position.z+.21)<.001)));
  await page.evaluate(()=>{$("room").click();$("refine").value="0";});
  const off=await rest();
  assert(!off.frames&&!off.receivers&&!off.plane&&!off.pane);
  await page.selectOption("#renderQuality","review");
  await rest();
  assert(await page.evaluate(()=>!scene.customRenderTargets.some(t=>t.name.startsWith("Blueprint"))));
  assert.deepEqual(errors.slice(0,3),[]);
  console.log("PASS optics cleanup");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
