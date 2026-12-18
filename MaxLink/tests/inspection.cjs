const assert=require("node:assert/strict");
module.exports=async function inspection(browser,url){
  const errors=[];
  const p=await browser.newPage({viewport:{width:1220,height:800}});
  p.setDefaultTimeout(15000);
  p.setDefaultNavigationTimeout(160000);
  p.on("pageerror",e=>errors.push(e.message));
  const positions=()=>p.evaluate(()=>active.meshes.map(m=>m.position.asArray()));
  const setAmount=value=>p.evaluate(value=>{
    $("amount").value=String(value);$("amount").dispatchEvent(new Event("input"));
  },value);
  try{
    await p.goto(url);
    await p.waitForFunction(()=>current&&!busy);
    const box=await p.locator("#view").boundingBox();
    const x=Math.round(box.x+box.width*.5),y=Math.round(box.y+box.height*.5);
    await p.click("#planTool");
    await p.waitForFunction(()=>scene.activeCamera.mode===B.Camera.ORTHOGRAPHIC_CAMERA&&!$("cutLines").hidden);
    const half=await p.evaluate(()=>scene.activeCamera.orthoRight);
    await p.click("#zoomIn");
    assert(Math.abs(await p.evaluate(()=>scene.activeCamera.orthoRight)-half*.8)<1e-5);
    await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+40,y);await p.mouse.up();
    assert(await p.evaluate(()=>scene.activeCamera.position.x<center.x));
    await p.click("#measureTool");
    await p.mouse.click(x-90,y);await p.mouse.click(x+90,y);
    await p.waitForSelector("#length");
    const expected=180*half*1.6/box.width;
    assert.equal(await p.innerText("#length"),expected.toFixed(3)+" m");
    await p.selectOption("#units","ft");
    await p.waitForFunction(t=>$("length").textContent===t,(expected/.3048).toFixed(2)+" ft");
    await p.selectOption("#units","mm");
    await p.waitForFunction(t=>$("length").textContent===t,(expected*1000).toFixed(0)+" mm");
    await p.click("#undoPoint");
    assert(await p.isHidden("#length"));
    await p.mouse.click(x+90,y);
    await p.waitForSelector("#length");
    await p.selectOption("#units","m");await p.click("#clearMeasure");
    assert(await p.isHidden("#length"));
    await p.click("#measureTool");
    const surface=await p.evaluate(({x,y,box})=>scene.pick(x+40-box.x,y-box.y,m=>floors.includes(m)).pickedPoint.asArray(),{x,y,box});
    await p.mouse.click(x+40,y);
    await p.waitForFunction(()=>scene.activeCamera===walk&&!scene.clipPlane);
    const eye=await p.evaluate(()=>walk.position.asArray());
    surface[1]+=1.65;
    assert(Math.hypot(...surface.map((v,i)=>v-eye[i]))<.04,JSON.stringify({surface,eye}));
    await p.click("#orbit");await p.click("#reset");
    await p.click("#sectionTool");
    for(const axis of ["x","y","z"]){
      await p.selectOption("#axis",axis);
      await setAmount(710);
      await p.waitForFunction(a=>scene.clipPlane.normal[a]===1&&Math.abs(scene.clipPlane.d+center[a]+extent[a]*.21)<1e-4,axis);
      await p.click("#reverse");
      assert.equal(await p.evaluate(a=>scene.clipPlane.normal[a],axis),-1);
    }
    await p.selectOption("#axis","y");
    await p.fill("#distanceValue","1.12");await p.press("#distanceValue","Enter");
    assert.equal(await p.evaluate(()=>scene.clipPlane.d),-1.12);
    await p.click("#measureTool");
    assert.equal(await p.getAttribute("#sectionTool","aria-pressed"),"true");
    await p.mouse.click(x-45,y);await p.mouse.click(x+45,y);
    await p.waitForSelector("#length");
    await p.click("#measureTool");await p.click("#resetCut");
    assert(await p.evaluate(()=>Math.abs(scene.clipPlane.d+center.y)<.0001));
    const initial=await positions();
    await p.click("#explodeTool");
    assert(await p.evaluate(()=>!scene.clipPlane));
    assert.notDeepEqual(await positions(),initial);
    await setAmount(0);await p.waitForFunction(()=>$("amountLabel").textContent==="0.00 m");
    assert.deepEqual(await positions(),initial);
    await setAmount(900);await p.waitForFunction(()=>$("amountLabel").textContent!=="0.00 m");
    await p.click("#measureTool");
    assert.deepEqual(await positions(),initial);
    await p.waitForFunction(()=>scene.activeCamera===orbit&&scene.isReady());
    const picks=[[x-50,y],[x+50,y]];
    const distance=await p.evaluate(({picks,box})=>{
      const points=picks.map(([a,b])=>scene.pick(a-box.x,b-box.y).pickedPoint);
      return V.Distance(...points);
    },{picks,box});
    for(const pair of picks)await p.mouse.click(...pair);
    await p.waitForSelector("#length");
    assert.equal(await p.innerText("#length"),distance.toFixed(3)+" m");
    await p.keyboard.press("Escape");
    assert(await p.isHidden("#length"));
    await p.click("#explodeTool");await p.click("#vr");
    await p.waitForSelector("#devices");
    assert.deepEqual(await positions(),initial);
    await p.click("#dismiss");
    if(!await p.evaluate(()=>current.static)){
      // Hold one poll open across a real button press.
      let release;
      const gate=new Promise(resolve=>{release=resolve;});
      await p.route("**/status.json",async r=>{await gate;await r.continue();},{times:1});
      await p.waitForRequest("**/status.json");
      try{
        await p.click("#vr");assert(await p.isVisible("#devices"));
      }finally{release();}
      await p.waitForFunction(()=>!polling);
      await p.click("#dismiss");
    }
    assert.deepEqual(errors,[]);
    console.log("PASS • plan pan, zoom, walk, scaled dimensions, three section axes, reversible explosion and device handoff");
  }finally{await p.close();}
  const phone=await browser.newPage({viewport:{width:360,height:760},isMobile:true,hasTouch:true});
  phone.on("pageerror",e=>errors.push(e.message));
  try{
    await phone.goto(url,{timeout:160000});
    await phone.waitForFunction(()=>current&&!busy);
    await phone.tap("#planTool");
    const span=await phone.evaluate(()=>scene.activeCamera.orthoRight);
    const cdp=await phone.context().newCDPSession(phone);
    const pinch=(type,dx)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:dx?
      [{id:1,x:180-dx,y:350},{id:2,x:180+dx,y:350}]:[]});
    await pinch("touchStart",28);await pinch("touchMove",60);await pinch("touchEnd",0);
    await phone.waitForFunction(w=>scene.activeCamera.orthoRight<w*.7,span);
    await phone.tap("#fitPlan");
    assert(await phone.evaluate(w=>Math.abs(scene.activeCamera.orthoRight-w)<.001,span));
    await phone.tap("#measureTool");
    const rect=await phone.locator("#view").boundingBox();
    for(const fraction of [.4,.6])await phone.touchscreen.tap(rect.x+fraction*rect.width,rect.y+rect.height*.55);
    await phone.waitForSelector("#length");
    assert(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await phone.tap("#closeTool");
    assert(await phone.evaluate(()=>!scene.clipPlane&&scene.activeCamera===orbit));
    assert.deepEqual(errors,[]);
    console.log("PASS • phone plan, tap measurement and return to orbit");
  }finally{await phone.close();}
};
