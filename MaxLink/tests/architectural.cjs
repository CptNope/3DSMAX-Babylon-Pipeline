// Run against the built Blueprint tour on a desktop with WebGL 2.
const assert=require("node:assert/strict");
const {chromium}=require("playwright-core");
const sharp=require("sharp");
(async()=>{
 const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:890},reducedMotion:"reduce"});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,200));});
  page.setDefaultTimeout(110000);
  await page.goto(process.argv[2]+"#view=3&render=cinematic&manual=1&f=4&shutter=60&iso=200&area=100&soft=45&samples=8");
  await page.waitForFunction(()=>typeof current!=="undefined"&&current?.objects&&!busy&&scene.isReady()&&renderTools.cinematic());
  const settle=async()=>{
   await page.evaluate(()=>new Promise(done=>scene.onAfterRenderObservable.addOnce(()=>done(true))));
   await page.waitForFunction(()=>scene.isReady()&&indirect.settled()&&optics.settled());
   return page.evaluate(()=>scene.imageProcessingConfiguration.exposure);
  };
  const field=()=>page.evaluate(()=>indirect.texture().getContext().getImageData(96,0,48,1632).data
    .filter((v,i)=>i%4===1&&v>130).length);
  await page.locator("#renderPanel summary").click();
  await page.click("#matchLens");
  const base=await settle();
  assert(await page.evaluate(()=>photo.manual()&&shadows.useContactHardeningShadow&&indirect.area()===1));
  assert(await field()>2000);
  if(process.env.TEST_SHOTS)await page.screenshot({path:process.env.TEST_SHOTS+"/architectural-panel.jpg"});
  for(const [id,value,ratio] of [["sensitivity","400",2],["shutter","30",4],["fstop","8",1]]){
   await page.selectOption("#"+id,value);
   const ev=await settle();
   assert(Math.abs(ev/base-ratio)<.001,id+" exposure");
  }
  const link=await page.evaluate(()=>presentation.viewURL().href);
  for(const param of ["manual=1","iso=400","shutter=30","f=8","soft=45","area=100"])assert(link.includes(param));
  console.log("PASS photographic stops and camera link");
  const shot=async()=>sharp(await page.locator("#view").screenshot()).resize(360,225,{fit:"fill"}).greyscale().raw().toBuffer();
  const adjust=async(id,value)=>{
   await page.evaluate(([id,v])=>{$(id).value=v;
    for(const type of ["input","change"])$(id).dispatchEvent(new Event(type));},[id,value]);
   await settle();
  };
  const on=await shot();
  await adjust("areaLevel",0);
  const off=await shot();
  const diff=on.filter((v,i)=>v-off[i]>2).length;
  assert(diff>50,"Expected visible change to area lighting "+diff);
  await adjust("softness",0);
  assert(await page.evaluate(()=>shadows.usePercentageCloserFiltering));
  const hard=await shot();
  const shadows=hard.filter((v,i)=>Math.abs(v-off[i])>3).length;
  assert(shadows>40,"Shadow setting had no effect");
  console.log("PASS area and penumbra response",diff,shadows);
  await adjust("areaLevel",100);
  await adjust("softness",45);
  await page.uncheck("#manualPhoto");
  await settle();
  await page.setViewportSize({width:1280,height:840});await settle();
  const native=await page.evaluate(()=>[engine.getRenderWidth(),engine.getRenderHeight()]);
  const download=page.waitForEvent("download",{timeout:255000});
  await page.click("#archStill");
  const file=await download;
  const meta=await sharp(await file.path()).metadata();
  assert.equal(meta.width,3840);
  assert(Math.abs(meta.height-3840*native[1]/native[0])<=1);
  if(process.env.TEST_SHOTS)await file.saveAs(process.env.TEST_SHOTS+"/archDining.png");
  await settle();
  assert.deepEqual(await page.evaluate(()=>[engine.getRenderWidth(),engine.getRenderHeight()]),native);
  console.log("PASS architectural still",meta.width,meta.height,"and restoration");
  assert.deepEqual(errors.slice(0,4),[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
