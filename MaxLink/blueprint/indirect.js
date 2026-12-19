"use strict";
// Live Blueprint bounce. Geometry and lighting stay in this tab. The worker
// keeps the visibility links between changes of light direction or power.
const indirect=(()=>{
 const B=BABYLON;
 let generation=0,worker,map,context,image,disks,cuts,planes,fixtures,failed=false,loading=false;
 let activeKey="",pending=null,inFlight=false,version=0,readyKey="",applied=false;
 let lastCheck=-Infinity,layout=null,sentLayout=null,changeAt=0,watch=[],revision=0;
 const status=text=>{if($("bounceStatus").textContent!==text)$("bounceStatus").textContent=text;};
 const structural=/^(Shell |Joinery |Floor • (Garage|Second|Veranda)|Walkable_Start|Stairs |Fireplace |Swing |Edit \/ )/;
 const boxIndices=Uint16Array.from([0,1,3,0,3,2,4,6,7,4,7,5,0,2,6,0,6,4,1,5,7,1,7,3,0,4,5,0,5,1,2,3,7,2,7,6]);
 const excluded=/^(Fiddle leaf fig|Orchard|Border |Azure SUV|Satin roof rails|Rubber trim|Plate enamel|Broom finish concrete|Asphalt|Ivory voile|Wall art|Bound woven rug|Glass bedside lamp|Bronze floor lamp|Bell sconce|Reading opal|Black enamel|Schoolhouse|Carriage lantern|Recessed downlight|Walnut ceiling fan|Pleated pendant|Ivory hex mosaic)/;
 // Calibrate the reflectance of the approved textured finishes. Babylon
 // albedoColor is a multiplier, so a white factor alone overestimates wood.
 const pigments={
  wooden_floor_02:[.52,.34,.22],"Maple boards":[.64,.46,.26],"Oiled walnut":[.55,.41,.32],
  "Hearth brick":[.40,.22,.14],"Fireplace clay":[.35,.14,.075],brick_wall_001:[.4,.24,.14],"Stained fir":[.46,.3,.19],
  "Natural linen":[.51,.44,.36],"Linen sofa":[.54,.48,.38],
  "Cotton ticking":[.81,.77,.69],"Stonewashed flax":[.55,.53,.46],"Oak dresser":[.52,.31,.14]
 };
 function scan(){
  const parts=[],values=[];
  for(const mesh of scene.meshes){
   const m=mesh.material;
   if(!m?.albedoColor||m.alpha<.99||m.subSurface?.isRefractionEnabled||!mesh.isEnabled()||
      !mesh.isVisible||!mesh.getTotalVertices()||!mesh.getIndices()?.length)continue;
   const architecture=structural.test(mesh.name);
   if(!architecture&&mesh.name!=="Prop")continue;
   if(!architecture&&excluded.test(m.name))continue;
   const world=mesh.getWorldMatrix().m;
   const box=mesh.getBoundingInfo().boundingBox;
   if(!architecture&&(box.maximumWorld.y<0||box.minimumWorld.y>6||box.minimumWorld.z>0||
      box.maximumWorld.z< -12.6||box.minimumWorld.x>5.9||box.maximumWorld.x< -5.9))continue;
   const tint=m.albedoColor.asArray(),pigment=m.albedoTexture?(pigments[m.name]||[.63,.63,.63]):[1,1,1];
   const color=tint.map((v,i)=>Math.min(.84,Math.max(0,v*pigment[i]*(1-(m.metallicTexture ? .5 : m.metallic||0)))));
   // Keep the actual apertures and door leaves. Bound high-poly decor by
   // local boxes to avoid copying the full asset library into the worker.
   const proxy=(!architecture||mesh.name.startsWith("Edit / "))&&mesh.getTotalVertices()>2400;
   values.push(mesh.uniqueId,m.uniqueId,mesh.getTotalVertices(),...world,...color);
   parts.push({mesh,proxy,color});
  }
  watch=parts;
  return values.join(",");
 }
 function geometry(){
  return watch.map(({mesh,proxy,color})=>{
   let vertices,indices;
   if(proxy){
    const {minimum:a,maximum:b}=mesh.getBoundingInfo().boundingBox;
    vertices=new Float32Array(24);
    for(let i=0;i<8;i++)vertices.set([i&1?b.x:a.x,i&2?b.y:a.y,i&4?b.z:a.z],3*i);
    indices=boxIndices;
   }else{
    vertices=mesh.getVerticesData("position",false,true);
    indices=mesh.getIndices();
   }
   return {vertices,indices,matrix:mesh.getWorldMatrix().m,color};
  });
 }
 function fallback(error){
  failed=true;applied=false;inFlight=false;pending=null;
  worker?.terminate();worker=null;
  status("Live bounce unavailable. Using the standard lighting.");
  console.warn("Blueprint indirect light",error);
 }
 function send(){
  if(!pending||!worker||inFlight||failed)return;
  const job=pending;
  pending=null;
  if(sentLayout!==layout){
   job.meshes=geometry();job.lights=fixtures;
   sentLayout=layout;
  }
  inFlight=true;
  worker.postMessage(job);
 }
 async function start(){
  loading=true;
  try{
   const response=await fetch("fixtures.json");
   if(!response.ok)throw Error("Fixture data unavailable");
   fixtures=await response.json();
   // The diagonal partition strip changes the worker message format.
   worker=new Worker("transport.js?v=3");
   worker.onerror=e=>{e.preventDefault();fallback(e.message);};
   worker.onmessageerror=()=>fallback("Unreadable lighting result");
   worker.onmessage=({data})=>{
    inFlight=false;
    if(activeKey&&(data.id===version||pending&&sentLayout===layout)){
     if(!map){
      map=new B.DynamicTexture("Live diffuse field",{width:240,height:1632},scene,false,B.Texture.BILINEAR_SAMPLINGMODE);
      map.gammaSpace=false;map.anisotropicFilteringLevel=1;map.wrapU=map.wrapV=0;
      context=map.getContext();image=context.createImageData(96,1632);
      disks=context.createImageData(48,1632);cuts=context.createImageData(48,1632);
      planes=context.createImageData(48,1632);
     }
     image.data.set(data.pixels);context.putImageData(image,0,0);
     if(!data.cuts||!data.planes){fallback("Lighting worker version mismatch");return;}
     disks.data.set(data.disk);context.putImageData(disks,96,0);
     cuts.data.set(data.cuts);context.putImageData(cuts,144,0);
     planes.data.set(data.planes);context.putImageData(planes,192,0);
     map.update(false);generation++;
     applied=true;readyKey=data.id===version?activeKey:"";
     if(readyKey)status("Live · two diffuse bounces");
    }
    send();
   };
   send();
  }catch(e){fallback(e);}
  finally{loading=false;}
 }
 function update(){
  if(failed)return;
  const level=Number($("bounceLevel").value)||Number($("areaLevel").value);
  if(!renderTools.cinematic()||navigating||!level||busy){
   if(activeKey){activeKey="";pending=null;version++;applied=false;}
   if(!level)status("Live bounce off");
   return;
  }
  const now=performance.now();
  if(!worker&&!loading)start();
  // After a door or transform changes, resample more often until it
  // settles. Avoid rebuilding the ray links on every animation frame.
  if(now-lastCheck>(now-changeAt<240?75:200)||!revision){
   lastCheck=now;
   const stamp=scan();
   if(stamp!==layout){
    layout=stamp;revision++;changeAt=now;activeKey="";pending=null;version++;
   }
  }
  if(now-changeAt<175){status("Updating surfaces…");return;}
  const preset=visual.preset(),night=preset==="evening",gold=preset==="golden";
  const dir=sun.direction.scale(-1/sun.direction.length()).asArray();
  const power=renderTools.liveSun()?sun.intensity:0;
  const tint=sun.diffuse.asArray();
  const fixture=(night ? .69 : gold ? .48 : .23)*Number($("areaLevel").value)/100;
  const ambient=night ? .21 : preset==="cloud" ? 2.8 : gold ? 1.3 : 2.05;
  const key=[...dir,power,...tint,fixture,ambient,revision].join(":");
  if(key===activeKey)return;
  activeKey=key;
  if(readyKey===key){pending=null;version++;applied=true;status("Live · two diffuse bounces");return;}
  status("Calculating bounce…");
  pending={id:++version,sun:dir,power,tint,fixture,ambient};
  send();
 }
 function install(){
  scene.onBeforeRenderObservable.add(()=>{try{update();}catch(e){fallback(e);}});
  scene.onDisposeObservable.addOnce(()=>worker?.terminate());
 }
 return {install,generation:()=>generation,refresh:()=>{lastCheck=-Infinity;},texture:()=>map,level:()=>applied&&renderTools.cinematic()&&!navigating?Number($("bounceLevel").value)/100:0,
    area:()=>applied&&renderTools.cinematic()&&!navigating?Number($("areaLevel").value)/100:0,
    settled:()=>failed||!renderTools.cinematic()||(!Number($("bounceLevel").value)&&!Number($("areaLevel").value))||!!activeKey&&readyKey===activeKey};
})();
