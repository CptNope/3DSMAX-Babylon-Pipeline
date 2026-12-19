// Exercise the actual Walk camera, vertical correction, geometry buffer and
// contact shader. An isolated wall should not cast shadows on itself when
// viewed at an angle. A perpendicular return should cast a contact shadow.
const assert=require("node:assert/strict"),sharp=require("sharp");
const {chromium}=require("playwright-core");
(async()=>{
 const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]});
 try{
  const p=await browser.newPage({viewport:{width:880,height:640},reducedMotion:"reduce"});
  p.setDefaultTimeout(150000);
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,200));});
  await p.goto(process.argv[2]+"#view=5&render=studio&contact=1&upright=1&room=0&cast=0&auto=0");
  await p.waitForFunction(()=>typeof current!=="undefined"&&current&&!busy&&$("loading").hidden&&scene.isReady());
  await p.addStyleTag({content:"#view{position:fixed!important;inset:0!important;width:512px!important;height:320px!important}"});
  await p.evaluate(()=>{
   $("adapt").checked=false;$("autoResolution").checked=false;
   engine.resize();
   walk.position.set(0,35,0);walk.fov=1.02;
   const paint=new B.StandardMaterial("White test surface",scene);
   paint.emissiveColor=new B.Color3(.7,.7,.7);paint.disableLighting=true;paint.backFaceCulling=false;
   const wall=B.CreatePlane("Flat wall",{size:48},scene);
   wall.rotation.y=Math.PI;wall.position.set(0,35,-3);wall.material=paint;
  });
  async function measure(pitch,yaw,corner=false){
   const frame=await p.evaluate(async ([pitch,yaw,corner])=>{
    if(corner){
     const side=B.CreatePlane("Return",{width:1.6,height:12},scene);
     side.rotation.y=Math.PI/2;side.position.set(-.42,35,-2.2);
     side.material=scene.getMeshByName("Flat wall").material;
    }
    walk.rotation.set(pitch,yaw,0);
    return new Promise(resolve=>{
     let stable=0;
     const token=scene.onAfterRenderObservable.add(()=>{
      if(!scene.isReady()||++stable<4)return;
      scene.onAfterRenderObservable.remove(token);
      resolve({tilt:walk.projectionPlaneTilt,contact:!!scene.geometryBufferRenderer,
       image:canvas.toDataURL("image/png").split(",")[1]});
     });
    });
   },[pitch,yaw,corner]);
   assert(frame.contact&&Math.abs(frame.tilt+pitch)<.005,"Camera must actually be corrected");
   const img=sharp(Buffer.from(frame.image,"base64"));
   const {width,height}=await img.metadata();
   const px=await img.extract({left:8,top:8,width:width-16,height:height-16}).greyscale().raw().toBuffer();
   px.sort();
   const median=px[px.length>>1],low=px[Math.floor(px.length*.001)];
   console.log({pitch,yaw,corner,median,low});
   assert(median>100);
   if(corner)assert(median-low>=4,"Contact effect did not shade the corner");
   else assert(median-low<4,"False shadow on an unobstructed wall");
  }
  for(const pose of [[0,0],[.31,-.18],[-.42,.24],[.47,.16],[-.25,-.31]])await measure(...pose);
  await measure(0,0,true);
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
