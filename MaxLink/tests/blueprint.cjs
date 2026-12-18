// Run against the generated Blueprint tour. Use the installed Chrome browser.
const {chromium}=require("playwright-core");
const assert=require("node:assert/strict");
(async()=>{
 const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader","--use-angle=swiftshader"]});
 try{
  const p=await browser.newPage({viewport:{width:640,height:520}});
  const errors=[];p.on("pageerror",e=>errors.push(e.message));
  await p.goto(new URL("#view=2&room=0&contact=0",process.argv[2]).href);
  if(await p.locator("#studioQuality").count())await p.selectOption("#studioQuality","base");
  await p.waitForFunction(()=>typeof current!=="undefined"&&current?.doors?.length&&
    scene.meshes.some(m=>m.name.startsWith("Swing D0 "))&&!busy,null,{timeout:120000});
  assert.ok(await p.evaluate(()=>scene.activeCamera===walk));
  if(await p.evaluate(()=>current.showcase==="blueprint")){
   const result=await p.evaluate(()=>{
    const visible=id=>$(id).getClientRects().length>0;
    const controls=["planTool","sectionTool","explodeTool","measureTool","assetToggle","material","look"];
    const missing=controls.filter(id=>!visible(id)||$(id).disabled);
    $("planTool").click();
    const level=$("floors").selectedOptions[0].textContent;
    $("closeTool").click();
    const props=active.meshes.filter(m=>m.name==="Prop");
    const car=current.objects.find(o=>o.label==="Yard Blue SUV").props.map(i=>props[i]);
    const start=car.map(m=>m.position.clone());
    $("explodeTool").click();
    const together=car.every((m,i)=>V.Distance(start[i],m.position)<1e-5);
    $("closeTool").click();
    if(!together)throw Error("Explosion separated the vehicle from its driveway");
    presentation.visit(2);
    const roof=active.meshes.find(m=>m.name==="Shell roof");
    $("layerRows").querySelector('input[aria-label="Roof"]').click();
    const hidden=!roof.isVisible;
    $("showAll").click();
    $("present").click();
    const clean=!visible("planTool")&&presentation.viewURL().hash.includes("present=1");
    $("present").click();
    return {missing,level,hidden,restored:roof.isVisible,clean,review:visible("planTool")};
   });
   assert.deepEqual(result,{missing:[],level:"Ground floor",hidden:true,restored:true,clean:true,review:true});
  }
  const data=await p.evaluate(()=>{
   const coord=scene.collisionCoordinator,collider=coord.createCollider();
   collider._radius=walk.ellipsoid.clone();
   function pass(x,y,z,axis,length=.28){
    const start=new V(x,y-walk.ellipsoid.y+walk.ellipsoidOffset.y,z);
    start[axis]-=length;
    const step=V.Zero();step[axis]=length/8;
    const a=start[axis];
    for(let k=0;k<16;k++)coord.getNewPosition(start,step,collider,3,null,(_,end)=>start.copyFrom(end),walk.uniqueId);
    return start[axis]-a;
   }
   const failed=[];
   for(const d of current.doors){
    const [x,y,z]=d.center;
    const panels=scene.meshes.filter(m=>m.name.startsWith("Swing "+d.id+" "));
    if(!panels.length||panels.some(m=>m.checkCollisions))failed.push(d.id+" binding");
    // A utility closet ends at an appliance. Test clearance through the jamb.
    const length=d.id==="D15" ? .19 : .24;
    const distance=pass(x,d.gate ? .86 : y+.54,z,d.axis?"x":"z",length);
    if(distance<length*2-.015)failed.push(d.id+" blocked "+distance.toFixed(3));
   }
   return {failed,doors:current.doors.length,gates:current.doors.filter(d=>d.gate).length,
    wall:pass(1.3,1.6,0,"z",.45),fence:pass(1,.84,5.49,"z",.42)};
  });
  console.log(data);assert.equal(data.doors,30);assert.equal(data.gates,3);
  assert.deepEqual(data.failed,[]);assert.ok(data.wall<.7&&data.fence<.7);
  // Exercise Babylon's walking camera in both directions, including the steps.
  const travel=()=>p.evaluate(()=>{
   const ends=[];
   walk.position.set(-.05,.85,6.55);
   for(const sign of [-1,1]){
    for(let i=0;i<160;i++){
     scene.onBeforeRenderObservable.notifyObservers(scene);
     walk._collideWithWorld(new V(0,0,sign*.045));
    }
    ends.push(walk.position.asArray());
   }
   return ends;
  });
  const route=await travel();
  assert.ok(route[0][2]<-.5&&route[0][1]>1.5&&route[1][2]>6.4&&route[1][1]<1,JSON.stringify(route));
  if(await p.evaluate(()=>current.showcase==="blueprint")){
   await p.evaluate(()=>{choose();$("sensor").checked=false;beginPhone("hand");});
   await p.waitForFunction(()=>phone==="hand"&&scene.isReady());
   const landscape=await p.evaluate(()=>{
    const casters=shadows.getShadowMap().renderList;
    return ["Trunks","Canopy","Fence fence"].every(name=>casters.some(m=>m.name===name))&&
     casters.some(m=>m.material?.name==="Orchard leaves")&&
     !casters.some(m=>m.name.includes("Lawn"));
   });
   assert(landscape,"Portable map must include the garden and fence");
   const hand=await travel();
   for(const [i,point] of route.entries())for(let j=0;j<3;j++)
    assert(Math.abs(point[j]-hand[i][j])<.015,JSON.stringify({route,hand}));
   await p.evaluate(()=>exitPhone());
   await p.waitForFunction(()=>!navigating&&!document.fullscreenElement);
   console.log("PASS handheld gate and porch round trip",hand);
  }
  for(const [x,y,z,id] of [[-.05,.85,6.25,"D26"],[0,1.6,.8,"D0"]]){
   await p.evaluate(([x,y,z])=>walk.position.set(x,y,z),[x,y,z]);
   await p.waitForFunction(id=>scene.meshes.find(m=>m.name.startsWith("Swing "+id+" "))?.rotationQuaternion?.w<.75,id,{timeout:30000});
  }
  assert.deepEqual(errors,[]);console.log("PASS · gate, front entrance, internal openings and solid barriers");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
