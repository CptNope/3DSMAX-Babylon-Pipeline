// Run against the public sample root, including its repository path.
const {chromium}=require("playwright-core");
const assert=require("node:assert/strict");
(async()=>{
 const browser=await chromium.launch({channel:"chrome"});
 try{
  const p=await browser.newPage({reducedMotion:"reduce"});
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.on("response",r=>{if(r.status()>=400)errors.push(r.status()+" "+r.url())});
  const photo=async name=>{if(process.env.TEST_SHOTS)await p.screenshot({path:process.env.TEST_SHOTS+"/"+name+".jpg",quality:90})};
  await p.goto(new URL("overview/",process.argv[2]).href);
  await p.setViewportSize({width:1440,height:900});
  await photo("overviewGrid");
  await p.click('nav a[href*="/gallery/"]');
  await p.waitForSelector(".model");
  assert.equal(await p.locator(".model").count(),72);
  await p.evaluate(()=>Promise.all([...document.querySelectorAll(".model img")].map(i=>{i.loading="eager";return i.decode()})));
  const ids=await p.evaluate(()=>Array.from(document.querySelectorAll(".model"),a=>a.dataset.key));
  assert.equal(new Set(ids).size,72);
  assert.equal(await p.locator(".model[data-count]").count(),37);
  assert.equal(await p.evaluate(()=>[...document.querySelectorAll(".model[data-count]")].reduce((n,a)=>n+Number(a.dataset.count),0)),97);
  for(const width of [1440,768,390,320]){
   await p.setViewportSize({width,height:width>768?900:820});
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await photo("tiles"+width);
   await p.click('.model[data-key="rocker"]');
   await p.click('#angles button[data-angle="3"]');
   assert.equal(await p.getAttribute("#stage","data-angle"),"3");
   await p.keyboard.press("ArrowRight");
   assert.equal(await p.getAttribute("#stage","data-angle"),"0");
   assert(await p.isVisible("#actions"));
   assert.equal(await p.getAttribute("#download","href"),"../tour/vendor/bp-rocker.glb");
   assert(await p.evaluate(()=>document.querySelector("dialog").scrollWidth<=document.querySelector("dialog").clientWidth));
   await photo("details"+width);
   await p.click("#next");
   assert(!await p.isVisible("#actions"));
   assert.equal(await p.getAttribute("#download","href"),null);
   await p.keyboard.press("Escape");
  }
  await p.click('[data-group="study"]');
  assert.equal(await p.locator(".model:visible").count(),35);
  await p.selectOption("#category","Trees");
  await p.fill("#query","Orchard");
  assert.equal(await p.locator(".model:visible").count(),1);
  await p.click(".model:visible");
  assert.equal(new URL(p.url()).hash,"#model=apple");
  await p.reload();
  await p.waitForSelector("dialog[open]");
  assert.equal(await p.innerText("#title"),"Orchard apple");
  await p.click("#close");
  await p.fill("#query","missing item");
  await p.click("#empty button");
  await p.click('[data-group="house"]');
  await p.fill("#query","car vehicle");
  await p.click(".model:visible");
  assert.match(await p.getAttribute("#place","href"),/view=8&stock=bp-suv$/);
  assert.deepEqual(errors,[]);
  console.log("PASS · overview, 72 sheets, 37 public models, 35 studies, four widths, angles, filters, deep links and actions");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
