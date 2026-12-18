"use strict";
// Exposure is relative to the daylight review, calibrated at f/4, 1/60, ISO 200.
const photo=(()=>{
 const defaults={areaLevel:"100",softness:"45",manualPhoto:false,fstop:"4",shutter:"60",sensitivity:"200"};
 const keys={areaLevel:"area",softness:"soft",manualPhoto:"manual",fstop:"f",shutter:"shutter",sensitivity:"iso"};
 const ev100=()=>Math.log2(Number($("fstop").value)**2*Number($("shutter").value)*100/Number($("sensitivity").value));
 const stops=()=>Math.log2(480)-ev100();
 const manual=()=>renderTools.cinematic()&&$("manualPhoto").checked;
 function controls(){
  $("photoControls").hidden=!$("manualPhoto").checked;
  $("areaValue").textContent=$("areaLevel").value+"%";
  $("softValue").textContent=$("softness").value+"%";
  $("photoReadout").textContent="EV100 "+ev100().toFixed(1)+" · adaptation paused";
 }
 function read(params){
  for(const [id,key] of Object.entries(keys)){
   const el=$(id),v=params.get(key);
   if(el.type==="checkbox")el.checked=v==="1";
   else if(el.options)el.value=[...el.options].some(o=>o.value===v)?v:defaults[id];
   else el.value=v&&Number.isInteger(+v)&&+v>=0&&+v<=+el.max?v:defaults[id];
  }
 }
 function write(params){
  for(const [id,key] of Object.entries(keys)){
   const el=$(id);
   params.set(key,el.type==="checkbox"?+el.checked:el.value);
  }
 }
 function soften(map){
  const radius=+$("softness").value;
  if(!radius)return;
  map.useContactHardeningShadow=true;
  map.contactHardeningLightSizeUVRatio=.007+radius*.00065;
 }
 function init(save){
  for(const id of Object.keys(keys))$(id).addEventListener("input",controls);
  $("softness").onchange=()=>lighting();
  $("archStill").onclick=save;
 }
 // Ease across the porch threshold in world space. Keep exposure continuous
 // during movement instead of snapping to the closest named view.
 function adapt(cover,eye){
  if(!cover||!renderTools.studio())return cover*.6;
  const clamp=x=>Math.max(0,Math.min(1,x));
  const north=-eye.z,porch=clamp((eye.z+.2)/.64);
  const base=.6-.53*porch;
  if(visual.preset()!=="day")return cover*(base-(renderTools.cinematic()?0:.33*porch));
  const entry=clamp(2.25-Math.abs(eye.x))*clamp(3-Math.abs(north-3.4));
  const guest=clamp(-eye.x+.05)*clamp(4.6-north)*clamp(eye.y-3);
  // The recessed sink sees a much larger share of open sky than the hall.
  const sink=clamp(2-Math.abs(north-5.1))*clamp(eye.x-1.4)*clamp(3.7-eye.x)*clamp(3-eye.y);
  return cover*(base+.59*Math.max(entry,guest)-.31*sink);
 }
 // Separate the tone curve calibration from user EV compensation. The
 // cover transition is smoothed together with the interior meter by client.js.
 function calibration(cover,cam,automatic){
  if(!renderTools.studio())return 0;
  // At height, ground fills more of the frame than sky. Meter by angle
  // as well as height so looking back up at the sky leaves it unchanged.
  const clamp=x=>Math.max(0,Math.min(1,x));
  const height=automatic?clamp((cam.position.y-6)/7):0;
  const ground=height?height*clamp((-cam.getForwardRay().direction.y-.08)/.32):0;
  const evening=visual.preset()==="evening";
  if(!renderTools.cinematic())return .22+(evening ? .35*ground : 0);
  if(evening)return .83-.39*cover+.84*ground;
  return visual.preset()==="day"?.16-.13*cover+.68*ground:-.06;
 }
 return {defaults,controls,init,read,write,manual,stops,soften,adapt,calibration};
})();
