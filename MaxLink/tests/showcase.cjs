// Pass the Blueprint tour URL, either on Pages or in a locally hosted build.
const {chromium}=require("playwright-core");
const assert=require("node:assert/strict");
(async()=>{
 const b=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]});
 const p=await b.newPage({viewport:{width:1320,height:820},reducedMotion:"reduce"});
 p.setDefaultTimeout(85000);
 const home=new URL("../../",process.argv[2]),errors=[];
 p.on("pageerror",e=>errors.push(e.message));
 try{
  const ready=id=>p.waitForFunction(k=>typeof current!=="undefined"&&current?.showcase===k&&!busy&&scene.isReady(),id);
  await p.goto(home.href);await ready("blueprint");
  assert.equal(new URL(p.url()).pathname,new URL(process.argv[2]).pathname);
  const result=await p.evaluate(()=>({
   count:current.objects.length,hash:current.hash,finishes:textures.catalog.length,
   materials:current.objects.filter(o=>["Kitchen Refrigerator","Kitchen Oven","Dining Pendant","Decor Curtains 4","Living armchair","Living Sofa","Family Sofa","Living Plant","Living Lamp","Porch Chair","Decor Vases","Main Lamp","Guest Bed","Bedroom 3 Bed","Dining Chair","Kitchen Sink and tap","Main bath Shower","Yard Blue SUV"].includes(o.label))
    .map(o=>[o.label,o.props.map(i=>active.meshes.filter(m=>m.name==="Prop")[i].material.name)])
  }));
  console.log(result.hash,JSON.stringify(result.materials));
  assert.equal(result.finishes,30);assert.equal(result.count,212);
  assert.equal(new Map(result.materials).get("Living armchair")[0],"Natural linen");
  assert.equal(new Map(result.materials).get("Yard Blue SUV")[0],"Azure SUV");
  const materials=new Map(result.materials);
  assert.deepEqual(materials.get("Kitchen Oven"),["Steel gas range","Stainless","Enamel dials"]);
  assert.deepEqual(materials.get("Kitchen Refrigerator"),["Brushed steel refrigerator","Stainless","Graphite gasket"]);
  assert.deepEqual(materials.get("Dining Pendant"),["Pleated pendant"]);
  assert.deepEqual(materials.get("Decor Curtains 4"),["Ivory voile","Blackened bronze"]);
  for(const label of ["Living Sofa","Family Sofa"])assert.deepEqual(materials.get(label),["Linen sofa","Linen cushions"]);
  for(const [label,name] of Object.entries({"Living Plant":"Fiddle leaf fig","Living Lamp":"Bronze floor lamp",
   "Porch Chair":"Wicker porch chair","Main Lamp":"Glass bedside lamp",
   "Guest Bed":"Sage oak bed","Bedroom 3 Bed":"Walnut platform bed"}))assert.deepEqual(materials.get(label),[name]);
  assert.deepEqual(materials.get("Decor Vases"),["Stoneware trio","Chalk stoneware","Ash glaze"]);
  assert.equal(await p.evaluate(()=>current.translation.count),30);
  await p.click("#projectSwitch");
  const demo=await p.getAttribute('[data-project="courtyard"]',"href");
  assert.equal(new URL(demo).search,"?project=courtyard");
  await p.goto(demo);await ready("courtyard");
  assert.equal(await p.evaluate(()=>presentation.viewURL().search),"?project=courtyard");
  await p.goto(new URL("overview/",home).href);
  for(const width of [1366,390]){
   await p.setViewportSize({width,height:820});
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await p.evaluate(async()=>{
   await Promise.all([...document.images].map(img=>{img.loading="eager";return img.decode()}));
   if(document.querySelector("video").src.includes("tour.mp4"))document.querySelector("video").load();
  });
  await p.waitForFunction(()=>document.querySelector("video").readyState>=1);
  const length=await p.locator("video").evaluate(v=>v.duration);
  assert(Math.abs(length-12.5)<.1);
  assert.deepEqual(await p.locator("video").evaluate(v=>[v.videoWidth,v.videoHeight]),[1920,1080]);
  for(const choice of ["before","after","changes"]){
   await p.click('[data-image="'+choice+'"]');
   await p.locator("#revision").evaluate(i=>i.decode());
   assert.match(await p.getAttribute("#revision","alt"),/Blueprint House/);
  }
  assert.deepEqual(errors,[]);
  console.log("PASS · Blueprint default, furnished scene, project switch, media and mobile overview");
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
