"use strict";
// Residential scene in metres. Original plan dimensions use feet, north is -Z.
(()=>{
 const skyMesh=new B.Mesh("Meadow sky",scene),pos=[],col=[],tri=[],nx=128,ny=40;
 for(let i=0;i<=ny;i++){
  const p=(i/ny-.5)*Math.PI,h=Math.sin(p),r=Math.cos(p);
  for(let j=0;j<=nx;j++){
   const a=2*Math.PI*j/nx,x=r*Math.cos(a),z=r*Math.sin(a);
   pos.push(180*x,180*h,180*z);
   const f=Math.min(1,Math.max(0,h)*1.75)**.6,g=Math.max(0,(-x*.93+h+.64*z)/1.51)**10,b=Math.min(1,Math.max(0,-h)*6);
   col.push(.92-.62*f+.45*g-.61*b,.96-.405*f+.26*g-.58*b,1-.18*f+.09*g-.69*b,1);
   if(i<ny&&j<nx){const k=i*(nx+1)+j;tri.push(k,k+1,k+nx+1,k+1,k+nx+2,k+nx+1);}
  }
 }
 skyMesh.setVerticesData("position",pos);skyMesh.setVerticesData("color",col,false,4);skyMesh.setIndices(tri);
 const mat=new B.PBRMaterial("Daylight sky",scene);mat.unlit=true;mat.backFaceCulling=false;
 skyMesh.material=mat;skyMesh.isPickable=false;skyMesh.isVisible=false;
 // Distant meadow and two ridgelines sit outside the walkable lawn. Keep them
 // out of the model bounds, collision checks and directional shadow frustum.
 const hills=new B.Mesh("Distant meadow",scene),land=[],tones=[],faces=[],segments=320;
 const rings=[[27,-.84,.112,.172,.061],[52,-.81,.153,.213,.085],
              [63,2.05,.094,.157,.089],[77,.5,.19,.25,.135],
              [101,5.5,.238,.333,.259],[124,1,.47,.56,.48]];
 for(const [i,[radius,height,r,g,b]] of rings.entries()){
  for(let j=0;j<segments;j++){
   const a=2*Math.PI*j/segments,k=i*segments+j,next=i*segments+(j+1)%segments;
   const wave=Math.sin(5*a+i)+.45*Math.cos(12*a-i)+.18*Math.cos(27*a)+.09*Math.sin(82*a);
   const y=height+(i===2?1.05:i===4?2.27:0)*wave;
   land.push(radius*Math.cos(a),y,radius*Math.sin(a)-2);
   const v=i>1?1+.076*wave:1;
   tones.push(r*v,g*v,b*v,1);
   if(i)faces.push(k-segments,k,next,k-segments,next,next-segments);
  }
 }
 hills.setVerticesData("position",land);hills.setVerticesData("color",tones,false,4);hills.setIndices(faces);
 hills.material=mat;hills.isPickable=false;hills.isVisible=false;
 let pivots;
 scene.onBeforeRenderObservable.add(()=>{
  if(!current||!active)return;
  const cam=scene.activeCamera;
  skyMesh.isVisible=!study.visible()&&!audit.running()&&$("toolOptions").hidden&&["original","hdr"].includes($("look").value);
  if(skyMesh.isVisible)skyMesh.position.copyFrom(cam.position);
  hills.isVisible=skyMesh.isVisible;
  if(!pivots){
   pivots=active.transformNodes.filter(n=>n.name.startsWith("Pivot_")).map(node=>{
    node.computeWorldMatrix(true);
    const closed=node.rotationQuaternion?.clone()||Q.FromEulerAngles(node.rotation.x,node.rotation.y,node.rotation.z);
    const center=V.TransformCoordinates(new V(1.5,5.28,0),node.getWorldMatrix());
    return {node,closed,center,t:0};
   });
  }
  const walkMode=cam===walk||navigating;
  if(cam===walk&&!navigating&&!presentation.running()&&!film.running()&&!document.querySelector('dialog[open]')){
    const x=walk.position.x/.3048,n=-walk.position.z/.3048;
    if(x> -3.9&&x<-.25&&n>4.25&&n<15.4){
      const y=5.28+Math.min(10,Math.max(0,(15.1-n)*.952));
      if(Math.abs(walk.position.y/.3048-y)<1.5)walk.position.y=.3048*y;
    }
    if(Math.abs(x)<3&&n< -6.8&&n> -11.4){
      const y=5.28+Math.min(0,Math.max(-2.5,(n+7)*.625));
      if(Math.abs(walk.position.y/.3048-y)<1.3)walk.position.y=.3048*y;
    }
  }
  for(const d of pivots){
   const open=walkMode&&V.Distance(cam.position,d.center)<1.5?1:0;
   if(Math.abs(open-d.t)<.001)continue;
   d.t+=(open-d.t)*Math.min(1,engine.getDeltaTime()*.012);
   d.node.rotationQuaternion=d.closed.multiply(Q.RotationAxis(B.Axis.Y,d.t*1.54));
   shadows?.getShadowMap().resetRefreshCounter();
  }
 });
})();
