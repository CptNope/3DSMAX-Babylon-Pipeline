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
  if(visual.preset()!=="day")return cover*base;
  const entry=clamp(2.25-Math.abs(eye.x))*clamp(3-Math.abs(north-3.4));
  const guest=clamp(-eye.x+.05)*clamp(4.6-north)*clamp(eye.y-3);
  return cover*(base+.34*Math.max(entry,guest));
 }
 return {defaults,controls,init,read,write,manual,stops,soften,adapt};
})();
