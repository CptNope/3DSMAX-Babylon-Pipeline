// Check the lighting handoff against the actual furnished tour, with IWER.
const {chromium}=require("playwright-core"),fs=require("node:fs"),path=require("node:path");
const assert=require("node:assert/strict");
(async()=>{
 const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]});
 try{
  const emu=fs.readFileSync(path.resolve(__dirname,"../node_modules/iwer/build/iwer.min.js"),"utf8");
  for(const profile of ["metaQuest2","metaQuestPro"]){
   const p=await browser.newPage({viewport:{width:640,height:480}});
   const errors=[];
   p.setDefaultTimeout(95000);
   p.on("pageerror",e=>errors.push(e.message));
   p.on("console",m=>{if(m.type()==="error"&&/shader|WebGL/i.test(m.text()))errors.push(m.text().slice(0,160));});
   try{
    await p.addInitScript({content:emu+"\nwindow.deviceTest=new IWER.XRDevice(IWER."+profile+");deviceTest.installRuntime({forceInstall:true});"});
    await p.goto(process.argv[2]+"#view=2&contact=0&room=0");
    await p.waitForFunction(()=>typeof current!=="undefined"&&current?.showcase==="blueprint"&&!busy&&scene.isReady()&&renderTools.liveSun());
    await p.click("#vr");await p.waitForFunction(()=>readyXR);
    await p.selectOption("#travel","walk");await p.click("#quest");
    await p.waitForFunction(()=>xr?.baseExperience.state===B.WebXRState.IN_XR&&xr.input.controllers.length===2&&!renderTools.studio());
    assert(await p.evaluate(()=>navigating&&!shadows&&!renderTools.liveSun()&&!indirect.level()&&!indirect.area()));
    const start=await p.evaluate(()=>{
     deviceTest.controllers.left.updateAxes("thumbstick",0,-.85);
     return xr.baseExperience.camera.position.asArray();
    });
    await p.waitForFunction(a=>V.Distance(V.FromArray(a),xr.baseExperience.camera.position)>.04,start);
    await p.evaluate(()=>xr.baseExperience.exitXRAsync());
    await p.waitForFunction(()=>!navigating&&scene.activeCamera===walk&&renderTools.liveSun()&&!!shadows);
    assert.deepEqual(errors,[]);
    console.log("PASS",profile,"walk, XR lighting fallback and desktop restoration");
   }finally{await p.close();}
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
