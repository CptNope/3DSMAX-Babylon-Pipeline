"use strict";
// Blueprint desktop optics. Keep captures out of their own render lists.
// Only the main perspective cameras accumulate history, never the XR eyes.
const optics=(()=>{
 const B=BABYLON,receivers=new Set(),states=new WeakMap();
 const finishes=new Set(["Maple boards","wooden_floor_02","Warm quartz","marble_01",
  "Brushed steel refrigerator","Steel gas range","Azure SUV","Cabin glass","Privacy glass","Polished nickel"]);
 const glass=m=>["Window glass","Review glass","Shower screen"].includes(m.name);
 let paneMirror,paneChecked=false,paneReady=false;
 let mirror,plane,matched=false,mirrorReady=false;
 let cube,plate,taa,owner,revision=0,failed=false,frames=0,stable=0;
 let view="",lighting="",count=0,dirty=true,plateReady=false,captures=0;
 let target=0,done=false,contact,roomLabel="";
 const status=s=>{if($("refineStatus").textContent!==s)$("refineStatus").textContent=s;};
 const detach=t=>{
  const i=scene.customRenderTargets.indexOf(t);
  if(i>=0)scene.customRenderTargets.splice(i,1);
 };
 function clearRoom(){
  if(!cube)return;
  const texture=cube.cubeTexture;
  for(const m of receivers)if(m.reflectionTexture===texture)m.reflectionTexture=null;
  receivers.clear();detach(texture);cube.dispose();cube=null;
  roomLabel="";dirty=true;
 }
 function clearMirror(){
  if(mirror){detach(mirror);mirror.dispose();mirror=null;}
  matched=mirrorReady=false;plane=null;
 }
 // Limit the extra reflected camera to one dominant plane per view.
 // Keep the worktop datum separate from its raised backsplash.
 function polished(cam,w,h){
  matched=true;
  const eye=cam.position;
  let best=Infinity;
  plane=null;
  for(const mesh of scene.meshes){
   const name=mesh.material?.name;
   const type=name==="Maple boards"?1:name==="Warm quartz"?2:
    name==="wooden_floor_02"&&/^(Walkable_Start|Floor • Second)/.test(mesh.name)?3:0;
   if(!type||!mesh.isVisible||!mesh.isEnabled()||!cam.isInFrustum(mesh))continue;
   const b=mesh.getBoundingInfo().boundingBox;
   const y=type===2?b.minimumWorld.y+.0381:b.maximumWorld.y;
   const d=V.Distance(b.centerWorld,eye);
   if(eye.y<y+.05||d>(type===3?8:3.8))continue;
   const score=type===3?10:d;
   if(score<best){best=score;plane={name,y,type};}
  }
  if(!plane)return false;
  if(!mirror){
   const scale=Math.min(.75,1024/Math.max(w,h));
   mirror=new B.MirrorTexture("Blueprint polished surface",
    {width:Math.round(w*scale),height:Math.round(h*scale)},scene,true,0,B.Texture.TRILINEAR_SAMPLINGMODE);
   mirror.wrapU=mirror.wrapV=B.Texture.CLAMP_ADDRESSMODE;
   mirror.refreshRate=0;
   scene.customRenderTargets.push(mirror);
  }
  mirror.mirrorPlane=new B.Plane(0,-1,0,plane.y+.002);
  mirror.renderList=scene.meshes.filter(m=>m.material&&m.material.name!==plane.name&&
   m.name!=="Vanity reflection"&&m.isVisible&&m.isEnabled()&&m.getTotalVertices()>0&&
   m.getBoundingInfo().boundingBox.maximumWorld.y>plane.y);
  mirror.onAfterUnbindObservable.addOnce(()=>{mirrorReady=true;});
  mirror.resetRefreshCounter();
  return true;
 }
 function clearPane(){
  if(paneMirror){detach(paneMirror);paneMirror.dispose();paneMirror=null;}
  paneChecked=paneReady=false;
 }
 // Joinery batches several windows into one mesh. Pick actual triangles,
 // preferring the centre of the frame, and capture only one flat sheet.
 function reflectPane(cam,w,h){
  paneChecked=true;
  const scale=engine.getHardwareScalingLevel();
  for(const [x,y] of [[.5,.5],[.3,.46],[.7,.46],[.5,.28],[.5,.72],[.17,.4],[.83,.4]]){
   const ray=scene.createPickingRay(x*w*scale,y*h*scale,B.Matrix.IdentityReadOnly,cam);
   ray.length=9;
   const hit=scene.pickWithRay(ray,m=>m.isEnabled()&&m.isVisible&&m.material&&
    (glass(m.material)||m.checkCollisions&&m.material.alpha===1));
   if(!hit?.hit||!glass(hit.pickedMesh.material))continue;
   const n=hit.getNormal(true,false),point=hit.pickedPoint;
   if(!n||Math.abs(n.y)>.25||Math.abs(V.Dot(n,ray.direction))<.05)continue;
   if(V.Dot(n,ray.direction)<0)n.scaleInPlace(-1);
   if(!paneMirror){
    const ratio=Math.min(.85,1024/Math.max(w,h));
    paneMirror=new B.MirrorTexture("Blueprint pane reflection",
     {width:Math.round(w*ratio),height:Math.round(h*ratio)},scene,true,0,B.Texture.TRILINEAR_SAMPLINGMODE);
    paneMirror.wrapU=paneMirror.wrapV=B.Texture.CLAMP_ADDRESSMODE;
    paneMirror.refreshRate=0;scene.customRenderTargets.push(paneMirror);
   }
   paneMirror.mirrorPlane=B.Plane.FromPositionAndNormal(point,n);
   paneMirror.renderList=scene.meshes.filter(opaque);
   paneMirror.onAfterUnbindObservable.addOnce(()=>{paneReady=true;});
   paneMirror.resetRefreshCounter();
   return true;
  }
  return false;
 }
 function opaque(m){
  return m.isEnabled()&&m.isVisible&&m.getTotalVertices()>0&&m.material?.alpha===1&&
   !glass(m.material)&&!m.material.subSurface?.isRefractionEnabled&&m.name!=="Vanity reflection";
 }
 function clearPlate(){
  if(plate){detach(plate);plate.dispose();plate=null;}
  plateReady=false;
 }
 function clearHistory(){
  if(taa){
   taa.dispose();taa=null;
   owner.getProjectionMatrix(true);
  }
  frames=0;
 }
 function release(){
  clearHistory();clearPlate();clearRoom();clearMirror();clearPane();
  owner=null;view="";stable=0;done=true;
 }
 // Compare actual transforms and material factors, including edits made by
 // the scene tools and moving door leaves. Ignore the camera-centred sky.
 function changed(){
  let update=false,n=0;
  for(const mesh of scene.meshes){
   const m=mesh.material;
   if(!m?.albedoColor||m.unlit||!mesh.isEnabled()||!mesh.isVisible||!mesh.getTotalVertices())continue;
   n++;
   let a=states.get(mesh);
   if(!a){states.set(mesh,a=new Float64Array(29));update=true;}
   const world=mesh.getWorldMatrix().m,c=m.albedoColor,e=m.emissiveColor;
   for(let k=0;k<16;k++)if(a[k]!==world[k]){a[k]=world[k];update=true;}
   const values=[m.uniqueId,c.r,c.g,c.b,e.r,e.g,e.b,m.alpha,m.roughness,m.metallic,
    m.albedoTexture?.uniqueId,m.bumpTexture?.uniqueId,m.metallicTexture?.uniqueId];
   for(let k=0;k<values.length;k++){
    const v=values[k]??-1;
    if(a[k+16]!==v){a[k+16]=v;update=true;}
   }
  }
  if(n!==count){count=n;update=true;}
  return update;
 }
 function reflect(eye){
  if(!cube){
   cube=new B.ReflectionProbe("Blueprint live room",512,scene,true,false,false);
   cube.refreshRate=0;
   scene.customRenderTargets.push(cube.cubeTexture);
  }
  const tex=cube.cubeTexture,list=[],next=new Set();
  for(const mesh of scene.meshes){
   const m=mesh.material;
   if(!m||!mesh.isEnabled()||!mesh.isVisible||!mesh.getTotalVertices())continue;
   if(m.albedoColor&&!m.subSurface?.isRefractionEnabled&&(!m.reflectionTexture||m.reflectionTexture===tex)&&
     (glass(m)||finishes.has(m.name)||m.metallic>=.3&&m.roughness<=.48)){
    next.add(m);
   }else if(m.alpha===1&&!m.reflectionTexture&&!m.subSurface?.isRefractionEnabled)list.push(mesh);
  }
  for(const m of receivers)if(!next.has(m)&&m.reflectionTexture===tex)m.reflectionTexture=null;
  receivers.clear();
  for(const m of next)receivers.add(m);
  cube.position.copyFrom(eye);cube.renderList=list;
  tex.level=visual.preset()==="evening"?1.18:.91;
  tex.onAfterUnbindObservable.addOnce(()=>{
   if(cube?.cubeTexture!==tex)return;
   for(const m of receivers)if(!m.reflectionTexture)m.reflectionTexture=tex;
   captures++;roomLabel="Live · glass, metal and polished finishes";
  });
  tex.resetRefreshCounter();dirty=false;
 }
 // Render the opaque background once per settled view. The PBR plugin
 // samples this plate only on transparent surfaces excluded from the pass.
 function transmit(width,height){
  if(!plate){
   const f=Math.min(1,2048/Math.max(width,height));
   plate=new B.RenderTargetTexture("Blueprint behind glass",
    {width:Math.round(width*f),height:Math.round(height*f)},scene,false,true,0,false,B.Texture.BILINEAR_SAMPLINGMODE);
   plate.wrapU=plate.wrapV=B.Texture.CLAMP_ADDRESSMODE;
   plate.refreshRate=0;
   plate.renderListPredicate=opaque;
   scene.customRenderTargets.push(plate);
  }
  plate.onAfterUnbindObservable.addOnce(()=>{plateReady=true;});
  plate.resetRefreshCounter();
 }
 function update(){
  const cam=scene.activeCamera;
  if(failed||scene.forceWireframe||!renderTools.cinematic()||navigating||busy||!active||scene.clipPlane||
     cam!==walk&&cam!==orbit||presentation.running()||film.running()){
   if(owner)release();
   done=true;
   if(!failed&&renderTools.cinematic())status("Live view");
   return;
  }
  const w=engine.getRenderWidth(),h=engine.getRenderHeight(),eye=cam.position;
  const room=$("look").value==="hdr"&&$("room").checked&&!!scene.environmentTexture;
  const panes=$("paneLight").checked;
  // Do not retain a frame across editor gizmos or transient overlays.
  const samples=renderTools.architectural()?64:editor.active()&&!renderTools.saving()?0:+$("refine").value;
  const lens=[cam.uniqueId,w,h,cam.fov,cam.projectionPlaneTilt,...cam.getViewMatrix().m].join(",");
  const light=[visual.preset(),!!shadows,...sun.direction.asArray(),sun.intensity,scene.environmentIntensity,
   scene.environmentTexture?.uniqueId,$("envAngle").value,indirect.generation(),indirect.level(),$("softness").value,$("areaLevel").value,
   scene.imageProcessingConfiguration.exposure,revision,room].join(",");
  if(owner!==cam||contact!==$("contact").checked||target!==samples){
   clearHistory();owner=cam;contact=$("contact").checked;target=samples;view="";
  }
  if(plate&&(!panes||plate.cameraWidth!==w||plate.cameraHeight!==h))clearPlate();
  if(!room)clearRoom();
  if(paneMirror&&(!room||!panes||w!==lastWidth||h!==lastHeight))clearPane();
  if(mirror&&(!room||w!==lastWidth||h!==lastHeight))clearMirror();
  lastWidth=w;lastHeight=h;
  const edit=changed()||lighting!==light;
  if(edit||cube&&V.DistanceSquared(eye,cube.position)>.36)dirty=true;
  const waiting=renderTools.reduced()||!indirect.settled()||$("bakedLight")?.textContent.startsWith("Loading");
  if(edit||lens!==view||waiting||panes!==lastPanes){
   lastPanes=panes;lighting=light;view=lens;frames=0;stable=0;plateReady=false;done=false;matched=mirrorReady=paneChecked=paneReady=false;
  }
  if(taa)taa.factor=1;
  if(waiting||stable++<2){
   status(renderTools.reduced()?"Waiting for full resolution":waiting?"Waiting for light":"Live view");return;
  }
  if(!done&&!frames&&!scene.isReady()){status("Preparing surfaces");return;}
  if(room&&cube&&!dirty&&!matched&&visual.crossedSurface(cube.position,eye))dirty=true;
  if(room&&dirty){
   reflect(eye);plateReady=false;frames=0;done=false;status("Updating reflections");return;
  }
  if(room&&!matched&&polished(cam,w,h)){status("Reflecting surfaces");return;}
  if(room&&panes&&!paneChecked&&reflectPane(cam,w,h)){status("Reflecting glass");return;}
  if(panes&&!plateReady){
   transmit(w,h);plate.cameraWidth=w;plate.cameraHeight=h;
   status("Updating glass");return;
  }
  if(!samples||!engine.getCaps().textureHalfFloatRender||!engine.getCaps().texelFetch){
   done=true;status(samples?"Refinement unavailable":"Live view");return;
  }
  if(!taa){
   taa=new B.TAARenderingPipeline("Blueprint refinement",scene,[cam]);
   taa.samples=samples;taa.factor=1;frames=0;done=false;
   status("Preparing samples");return;
  }
  if(frames<samples){
   frames++;taa.factor=1/frames;
   done=frames===samples;
   status(done?"Refined · "+samples+" samples":"Refining · "+frames+" / "+samples);
  }else taa.factor=0;
 }
 let lastPanes=false,lastWidth=0,lastHeight=0;
 // With contact shading enabled, Babylon activates the TAA process
 // after the main draw. Apply a centred Hammersley sequence at draw
 // time so earlier passes cannot overwrite this frame's projection.
 function jitter(){
  if(!taa||!frames||scene.activeCamera!==owner||scene.clipPlane)return;
  const i=(frames-1)*5%target;
  let y=.5/target;
  for(let n=i,f=.5;n;n>>=1,f*=.5)y+=(n&1)*f;
  const proj=owner.getProjectionMatrix();
  proj.setRowFromFloats(2,(2*(i+.5)/target-1)/engine.getRenderWidth(),
   (2*y-1)/engine.getRenderHeight(),proj.m[10],proj.m[11]);
  scene.updateTransformMatrix();
 }
 function install(){
  scene.onBeforeDrawPhaseObservable.add(jitter);
  scene.onAfterRenderObservable.add(()=>{if(taa)owner.getProjectionMatrix(true);});
  document.addEventListener("bakechange",()=>revision++);
  scene.onBeforeRenderObservable.add(()=>{
   try{update();}catch(e){
    failed=true;release();status("Using standard lighting");console.warn("Blueprint optics",e);
   }
  });
  scene.onDisposeObservable.addOnce(release);
 }
 return {install,invalidate:()=>{revision++;},roomStatus:()=>roomLabel||"Pause for live reflections",
  polish:name=>mirrorReady&&plane?.name===name&&!scene.clipPlane?{...plane,mirror,frames}:null,
  pane:()=>paneReady&&!scene.clipPlane?paneMirror:null,
  plate:()=>plateReady&&!scene.clipPlane?plate:null,settled:()=>!renderTools.cinematic()||failed||done,
  state:()=>({frames,pane:paneReady?paneMirror.mirrorPlane.asArray():null,captures,receivers:receivers.size,plane:mirrorReady?plane.name:null,plateReady,failed})};
})();
