const {chromium}=require("playwright-core");
const assert=require("node:assert/strict"),fs=require("node:fs");
(async()=>{
 const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]});
 const p=await browser.newPage({viewport:{width:1390,height:895},reducedMotion:"reduce"});
 p.setDefaultTimeout(80000);
 const errors=[];
 p.on("pageerror",e=>{console.log(e.message);errors.push(e.message)});
 const shot=async name=>{if(process.env.TEST_SHOTS)await p.screenshot({path:process.env.TEST_SHOTS+"/"+name+".jpg",quality:87});};
 try{
  const library=new URL("../library/",process.argv[2]).href;
  const ready=()=>p.waitForFunction(()=>typeof current!=="undefined"&&current&&!busy&&scene.isReady()&&renderTools.studio());
  await p.goto(library);await p.waitForSelector("article");
  assert.equal(await p.locator("article").count(),77);
  await p.evaluate(()=>Promise.all([...document.images].map(i=>{i.loading="eager";return i.decode()})));
  await shot("library-wall");
  await p.fill("#query","appliances");
  assert.equal(await p.locator("article:visible").count(),3);
  for(const id of ["fridge","washer","range"]){
   const item=p.locator('article:visible').filter({has:p.locator('a[href$="bp-'+id+'.glb"]')});
   assert.equal(await item.locator("a:last-child").getAttribute("href"),"../tour/#assets=1&view=3&stock=bp-"+id);
  }
  await p.fill("#query","paddle");
  assert.equal(await p.locator("article:visible").count(),1);
  assert.match(await p.getAttribute("article:visible a:last-child","href"),/view=6&stock=bp-fan$/);
  await p.fill("#query","exterior bronze");
  assert.equal(await p.locator("article:visible").count(),1);
  assert.match(await p.getAttribute("article:visible a:last-child","href"),/view=1&stock=bp-lantern$/);
  await p.fill("#query","wicker");
  assert.equal(await p.locator("article:visible").count(),1);
  assert.match(await p.getAttribute("article:visible a[download]","href"),/bp-wicker\.glb$/);
  assert.match(await p.getAttribute("article:visible a:last-child","href"),/view=1&stock=bp-wicker$/);
  await p.fill("#query","SUV");assert.equal(await p.locator("article:visible").count(),1);
  await p.setViewportSize({width:390,height:830});await shot("library-phone");
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.setViewportSize({width:1390,height:895});
  await p.click('[aria-label="Place in scene · Blue SUV"]');await ready();
  await p.waitForFunction(()=>$("stockSearch").value==="Blue SUV");
  await p.waitForFunction(()=>$("stock").querySelector('[data-preset="bp-suv"]').getAttribute("aria-pressed")==="true");
  assert.equal(await p.locator("#stock button").count(),51);
  await shot("suv-shelf");await p.click("#assetDone");
  await p.locator("#renderPanel summary").click();
  await p.click("#matchLens");await p.waitForTimeout(750);
  assert.equal(await p.innerText("#matchLens"),"Restore view");
  await shot("studio-lens");await p.click("#matchLens");
  const before=await p.evaluate(()=>[canvas.width,canvas.height]);
  const download=p.waitForEvent("download",{timeout:50000});
  await p.click("#saveStill");const result=await download;
  const bytes=fs.readFileSync(await result.path());
  assert.equal(bytes.readUInt32BE(16),before[0]*2);assert.equal(bytes.readUInt32BE(20),before[1]*2);
  assert.deepEqual(await p.evaluate(()=>[canvas.width,canvas.height]),before);
  console.log("Saved",result.suggestedFilename(),bytes.length);
  if(process.env.TEST_SHOTS)await result.saveAs(process.env.TEST_SHOTS+"/Studio-SUV.png");
  await p.selectOption("#renderQuality","review");
  assert(await p.evaluate(()=>!renderTools.studio()&&!scene.imageProcessingConfiguration.toneMappingEnabled));
  await p.goto(library);
  await p.click('[aria-label="Try finish · Olive linen"]');await ready();
  await p.waitForFunction(()=>$("stockSearch").value==="Olive linen");
  assert.equal(await p.locator("#stock button:visible").count(),1);
  assert.deepEqual(errors,[]);
  console.log("PASS · downloads, catalog filtering, model and finish links, studio, lens and still export");
 }catch(e){await shot("studio-error");throw e}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
