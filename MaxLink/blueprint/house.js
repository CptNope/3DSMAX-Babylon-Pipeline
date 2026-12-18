"use strict";
// Residential scene in metres. north is -Z.
(()=>{
 // Keep the preset beside the other lighting controls when the editor is open.
 $("lightSettings").before($("lightControl"));
 // Keep the orbit camera in front of the trees when the tools narrow the canvas.
 const field=orbit.fov;
 function frameOrbit(){
  const factor=Math.min(2.05,Math.max(1,1.16/engine.getAspectRatio(orbit)));
  orbit.fov=2*Math.atan(Math.tan(field/2)*factor);
 }
 frameOrbit();
 // Apply the default framing first. A matched Max lens takes precedence
 // during viewport changes and high-resolution still captures.
 engine.onResizeObservable.add(frameOrbit,-1,true);
 const skyMesh=new B.Mesh("Meadow sky",scene),pos=[],uv=[],tri=[],nx=128,ny=48;
 for(let i=0;i<=ny;i++){
  const p=(i/ny-.5)*Math.PI,h=Math.sin(p),r=Math.cos(p);
  for(let j=0;j<=nx;j++){
   const a=2*Math.PI*j/nx,x=r*Math.cos(a),z=r*Math.sin(a);
   pos.push(180*x,180*h,180*z);
   uv.push(j/nx,i/ny);
   if(i<ny&&j<nx){const k=i*(nx+1)+j;tri.push(k,k+1,k+nx+1,k+1,k+nx+2,k+nx+1);}
  }
 }
 skyMesh.setVerticesData("position",pos);skyMesh.setVerticesData("uv",uv);skyMesh.setIndices(tri);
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
 const terrain=new B.PBRMaterial("Horizon",scene);terrain.unlit=true;terrain.backFaceCulling=false;
 hills.material=terrain;hills.isPickable=false;hills.isVisible=false;
 const garden=landscape.create(mat,terrain);
 let lawn;
 scene.onBeforeRenderObservable.add(()=>{
  if(!current||!active)return;
  const cam=scene.activeCamera;
  skyMesh.isVisible=!study.visible()&&!audit.running()&&$("toolOptions").hidden&&["original","hdr"].includes($("look").value);
  if(skyMesh.isVisible)skyMesh.position.copyFrom(cam.position);
  lawn??=active.meshes.find(m=>m.name.includes("Lawn"));
  hills.isVisible=skyMesh.isVisible&&lawn?.isVisible!==false;
  garden.update(hills.isVisible);
 });
})();
