// Run against the built Blueprint tour. Simulate a dropped model request.
const {chromium}=require("playwright-core"),assert=require("node:assert/strict");
(async()=>{
 const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]});
 try{
  const p=await browser.newPage({viewport:{width:390,height:810},reducedMotion:"reduce"});
  const errors=[];p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(95000);
  let requests=0,release;
  const pending=new Promise(resolve=>release=resolve);
  await p.route("**/scene.glb*",async route=>{
   if(++requests===1)return route.abort();
   await pending;await route.continue();
  });
  await p.goto(process.argv[2]+"#view=2&render=cinematic");
  await p.locator("#launchRetry").waitFor();
  assert.match(await p.innerText("#launchText"),/download/i);
  await Promise.all([p.waitForEvent("domcontentloaded"),p.click("#launchRetry")]);
  await p.click("#launchLight");
  await p.locator("#launchMode").waitFor();
  assert.match(p.url(),/view=2/);
  let sendLight;
  const lamp=new Promise(resolve=>sendLight=resolve);
  const requested=p.waitForRequest('**/light.png');
  await p.route("**/light.png",async route=>{await lamp;await route.continue();});
  release();
  await requested;
  // Keep the lightmap pending beyond the previous unconditional reveal.
  await p.waitForTimeout(12500);
  assert(await p.locator("#loading").isVisible(),"Revealed unfinished walls");
  sendLight();
  await p.locator("#loading").waitFor({state:"hidden"});
  assert(await p.evaluate(()=>current?.objects&&!renderTools.studio()&&!$("shade").checked&&!$("room").checked));
  assert(await p.locator("#bakedLight").count());
  assert.equal(requests,2);assert.deepEqual(errors,[]);
  console.log("PASS interrupted download, retry, light mode, delayed lighting and preserved view");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
