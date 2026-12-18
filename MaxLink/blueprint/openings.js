"use strict";
// Door and gate leaves move independently. Never disable the adjacent wall or fence.
(()=>{
 const clamp=t=>Math.max(0,Math.min(1,t));
 let entries;
 function bind(doors){
  walk.ellipsoid.set(.155,.51,.155);
  walk.ellipsoidOffset.set(0,-.13,0);
  for(const mesh of active.meshes){
   if(/^(Steps |Stairs |Swing )/.test(mesh.name))mesh.checkCollisions=false;
  }
  return doors.map(d=>{
   const leaves=scene.meshes.filter(m=>m.name.startsWith("Swing "+d.id+" "));
   for(const m of leaves){
    m.checkCollisions=false;
    m.setPivotPoint(new V(...d.hinge));
   }
   return {...d,leaves,t:0,sign:0};
  });
 }
 function levels(p){
  const x=p.x/.0254,y=-p.z/.0254,h=p.y/.0254;
  // Interpolate the risers. Keep the lower and upper floors independent.
  let target=null;
  if(x> -38&&x<34&&y> -136&&y< -70&&h<76)
   target=63-30*clamp((-y-80)/41);
  else if(y>314&&y<362&&x>170&&x<227&&h<76)
   target=63-30*clamp((x-178)/36);
  else if(x> -44&&x<9&&y>9&&y<190){
   const level=y>148?22*clamp((6-x)/27):y<46?98+22*clamp((x+23)/27):22+(148-y)*76/102;
   if(Math.abs(h-63-level)<21)target=63+level;
  }
  if(target!==null)p.y=target*.0254;
 }
 scene.onBeforeRenderObservable.add(()=>{
  if(!active||!current||busy)return;
  const doors=current.doors;
  if(!doors)return;
  entries??=bind(doors);
  const cam=scene.activeCamera,p=cam.position,walking=cam===walk||navigating;
  if(cam===walk&&(!navigating||phone==="hand")&&!presentation.running()&&!film.running()&&
     !document.querySelector("dialog[open]:not(.dockedTimeline)"))levels(p);
  for(const d of entries){
   const [x,y,z]=d.center,dx=p.x-x,dz=p.z-z;
   const normal=d.axis?dx:dz,across=d.axis?dz:dx;
   const nearby=walking&&Math.abs(p.y-y)<(d.gate?2.1:1.35)&&
    Math.abs(across)<d.width/2+.52&&Math.abs(normal)<(d.sign?1.85:1.53);
   if(nearby&&!d.sign){
    // Swing away from the approaching person, then keep that side until clear.
    const lever=d.axis?d.center[2]-d.hinge[2]:d.hinge[0]-d.center[0];
    d.sign=normal*lever>0?-1:1;
   }
   if(!d.sign)continue;
   const before=d.t;
   d.t=clamp(d.t+(nearby?1:-1)*Math.min(engine.getDeltaTime(),90)/360);
   if(before===d.t)continue;
   const angle=d.sign*1.57*d.t*d.t*(3-2*d.t);
   for(const m of d.leaves)m.rotationQuaternion=B.Quaternion.RotationAxis(B.Axis.Y,angle);
   if(!d.t)d.sign=0;
   shadows?.getShadowMap().resetRefreshCounter();
   // Retire a studio cube only on the first moving frame and capture
   // the room again after the door has stopped.
   if(!renderTools.cinematic()&&$("room").checked)visual.invalidate();
  }
 });
})();
