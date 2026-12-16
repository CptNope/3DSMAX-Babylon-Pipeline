const assert=require("node:assert/strict"),path=require("node:path"),fs=require("node:fs");
module.exports=async function devices(browser,url){
  const errors=[];
  async function open(options={}){
    const p=await browser.newPage(options);
    p.setDefaultTimeout(13000);
    p.on("pageerror",e=>errors.push(e.message));
    p.on("console",m=>{if(m.type()==="error")errors.push(m.location().url+" "+m.text().slice(0,200));});
    return p;
  }
  const desktop=await open();
  await desktop.addInitScript(()=>{
    window.axes=[0,0,0,0];
    Object.defineProperty(navigator,"getGamepads",{value:()=>[
      {index:0,id:"test",mapping:"standard",connected:true,axes:window.axes,buttons:[]}
    ]});
  });
  await desktop.goto(url);
  await desktop.waitForFunction(()=>current&&!busy);
  await desktop.click("#walk");
  const origin=await desktop.evaluate(()=>{walk.rotation.x=.55;return walk.position.asArray();});
  await desktop.keyboard.down("w");
  await desktop.waitForFunction(o=>V.Distance(walk.position,V.FromArray(o))>.1,origin);
  await desktop.keyboard.up("w");
  assert(Math.abs((await desktop.evaluate(()=>walk.position.y))-origin[1])<.002);
  const pose=await desktop.evaluate(()=>{
    releaseInput();axes=[.9,0,.8,0];return [walk.position.asArray(),walk.rotation.y];
  });
  await desktop.waitForFunction(([pos,yaw])=>Math.abs(walk.rotation.y-yaw)>.06&&V.Distance(walk.position,V.FromArray(pos))>.04,pose);
  assert(await desktop.evaluate(()=>{
    axes=[.04,0,-.05,0];releaseInput();const before=walk.rotation.y;
    updateTravel();return before===walk.rotation.y&&walk.cameraDirection.length()===0;
  }));
  await desktop.close();
  console.log("PASS • level WASD, gamepad move, look and dead zone");
  const mobile=await open({isMobile:true,hasTouch:true,viewport:{width:390,height:844}});
  await mobile.addInitScript(()=>{
    window.allowMotion=false;
    Object.defineProperty(DeviceOrientationEvent,"requestPermission",{value:async()=>allowMotion?"granted":"denied"});
  });
  await mobile.goto(url);
  await mobile.waitForFunction(()=>current && !busy);
  await mobile.tap("#more");await mobile.tap("#daylight");
  await mobile.tap("#sunSite");await mobile.tap("#siteCancel");await mobile.tap("#sunOff");
  await mobile.tap("#more");await mobile.tap("#pinMode");
  const view=await mobile.locator("#view").boundingBox();
  await mobile.touchscreen.tap(view.x+view.width*.5,view.y+view.height*.5);
  await mobile.fill("#pinText","Check shading");await mobile.tap("#pinForm .primary");
  await mobile.waitForSelector("#markers button");
  await mobile.tap("#vr");
  assert.match(await mobile.locator("#landing option:checked").innerText(),/^Walkable_Start/);
  assert(await mobile.isDisabled("#quest"));
  await mobile.tap("#split");assert.match(await mobile.innerText("#sessionNote"),/sideways/);
  await mobile.tap("#hand");
  await mobile.waitForFunction(()=>phone==="hand" && !sensorActive);
  assert(await mobile.isHidden("#markers"));
  assert.match(await mobile.innerText("#hint"),/Drag/);
  const point=await mobile.evaluate(()=>walk.position.asArray());
  const box=await mobile.locator("[data-dz='1']").boundingBox();
  const cdp=await mobile.context().newCDPSession(mobile);
  const touch=(type,x,y)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:x?[{x,y}]:[]});
  await touch("touchStart",box.x+20,box.y+20);
  await mobile.waitForFunction(p=>B.Vector3.Distance(walk.position,B.Vector3.FromArray(p))>.12,point);
  await touch("touchEnd");
  const before=await mobile.evaluate(()=>walk.rotation.y);
  await touch("touchStart",100,300);await touch("touchMove",210,300);await touch("touchEnd");
  assert(Math.abs(before-await mobile.evaluate(()=>walk.rotation.y))>.1);
  await mobile.tap("#leave");
  await mobile.waitForFunction(()=>!document.fullscreenElement && !navigating);
  await mobile.setViewportSize({width:844,height:390});
  await mobile.evaluate(()=>window.allowMotion=true);
  await mobile.tap("#vr");await mobile.tap("#split");
  await mobile.waitForFunction(()=>sensorActive && eyes.length===2 && scene.activeCameras?.length===2);
  const stereo=await mobile.evaluate(()=>{
    const sample=alpha=>window.dispatchEvent(new DeviceOrientationEvent("deviceorientation",{alpha,beta:90,gamma:0}));
    sample(10);const initial=walk.rotationQuaternion.clone();sample(45);
    const changed=Math.abs(Q.Dot(initial,walk.rotationQuaternion))<.99;
    recenter();updateImmersive();
    return {changed,offset:V.Distance(eyes[0].position,eyes[1].position),viewports:eyes.map(e=>[e.viewport.x,e.viewport.width])};
  });
  assert(stereo.changed);assert(Math.abs(stereo.offset-.064)<.00001);
  assert.deepEqual(stereo.viewports,[[0,.5],[.5,.5]]);
  await mobile.tap("#leave");
  await mobile.waitForFunction(()=>!navigating && !sensorActive && !scene.activeCameras && scene.activeCamera===walk);
  await mobile.close();
  console.log("PASS • handheld navigation, permission fallback, orientation, stereo eye separation, exit");
  const headset=await open({viewport:{width:960,height:540}});
  const emu=fs.readFileSync(path.resolve(__dirname,"../node_modules/iwer/build/iwer.min.js"),"utf8");
  await headset.addInitScript({content:emu+"\nwindow.questTest = new IWER.XRDevice(IWER.metaQuest3); questTest.installRuntime({forceInstall:true});"});
  try{
    await headset.goto(url);
    await headset.waitForFunction(()=>current && !busy);
    await headset.click("#vr");
    await headset.waitForFunction(()=>readyXR);
    for(const [name,scale] of [["native",1],["balanced",.85],["fast",.7]]){
      await headset.selectOption("#quality",name);
      const actual=await headset.evaluate(()=>xr.renderTarget._options.canvasOptions);
      assert.equal(actual.framebufferScaleFactor,scale);
      assert.equal(actual.antialias,name!=="fast");
    }
    await headset.click("#quest");
    await headset.waitForFunction(()=>xr?.baseExperience.state===B.WebXRState.IN_XR);
    assert(await headset.evaluate(()=>navigating && !!xr.teleportation && !!xr.baseExperience.sessionManager.session && !shadows));
    await headset.waitForFunction(()=>xr.input.controllers.length>=2);
    await headset.evaluate(()=>xr.baseExperience.exitXRAsync());
    await headset.waitForFunction(()=>!navigating && scene.activeCamera===walk);
    console.log("PASS • IWER Quest 3 session, teleport feature, exit to walking");
  }catch(e){
    console.log("XR diagnostics",await headset.evaluate(()=>[$("xrStatus").textContent,$("hint").textContent,window.questTest?.name,xr?.baseExperience.state]),errors);
    throw e;
  }finally{await headset.close();}
  for(const profile of ["metaQuest2","metaQuestPro"]){
    const page=await open({viewport:{width:600,height:420}});
    try{
      await page.addInitScript({content:emu+"\nwindow.questTest=new IWER.XRDevice(IWER."+profile+");questTest.installRuntime({forceInstall:true});"});
      await page.goto(url);
      await page.waitForFunction(()=>current&&!busy);
      await page.click("#vr");
      await page.waitForFunction(()=>readyXR);
      await page.selectOption("#travel","walk");
      await page.click("#quest");
      await page.waitForFunction(()=>xr?.baseExperience.state===B.WebXRState.IN_XR&&xr.input.controllers.length===2);
      const origin=await page.evaluate(()=>{
        const cam=xr.baseExperience.camera;
        questTest.controllers.left.updateAxes("thumbstick",0,-.85);
        questTest.controllers.right.updateAxes("thumbstick",1,0);
        return [cam.position.asArray(),cam.rotationQuaternion.asArray()];
      });
      await page.waitForFunction(([p])=>V.Distance(V.FromArray(p),xr.baseExperience.camera.position)>.05,origin);
      const angle=await page.evaluate(([,q])=>{
        questTest.controllers.left.updateAxes("thumbstick",0,0);
        return 2*Math.acos(Math.abs(Q.Dot(Q.FromArray(q),xr.baseExperience.camera.rotationQuaternion)));
      },origin);
      assert(Math.abs(angle-Math.PI/6)<.01);
      assert(await page.evaluate(()=>!xr.teleportation.attached));
      await page.evaluate(()=>xr.baseExperience.exitXRAsync());
      await page.waitForFunction(()=>!navigating&&scene.activeCamera===walk);
      console.log("PASS • "+profile+" smooth walk and one snap turn on held stick");
    }finally{await page.close();}
  }
  assert.deepEqual(errors,[]);
};
