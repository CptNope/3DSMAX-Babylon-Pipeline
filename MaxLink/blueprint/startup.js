"use strict";
// Start the self-contained model while the deferred viewer scripts load.
// This code is exclusive to the hosted Blueprint snapshot.
const blueprintStart=(()=>{
 const el=id=>document.getElementById(id),panel=el("loading"),label=el("launchText");
 const bar=el("launchProgress"),retry=el("launchRetry");
 let failed=false,started=false,timer,request;
 const mb=n=>(n/1e6).toFixed(1)+" MB";
 const light=new URL(location.href),params=new URLSearchParams(light.hash.slice(1));
 for(const [k,v] of Object.entries({render:"review",cast:0,beams:0,room:0,contact:0,samples:0}))params.set(k,v);
 light.hash=params.toString();
 light.searchParams.set("start","light");
 function selected(){
  el("launchLight").hidden=true;el("launchMode").hidden=false;
 }
 if(light.href===location.href)selected();
 el("launchLight").href=light.href;
 el("launchLight").onclick=e=>{
  if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  e.preventDefault();
  // Switching before parsing reuses the in-flight download.
  if(!failed&&!started){
   history.replaceState(history.state,"",light.href);
   selected();
  }else{
   history.replaceState(history.state,"",light.href);location.reload();
  }
 };
 retry.onclick=()=>location.reload();
 function fail(message){
  if(panel.hidden||failed)return;
  failed=true;clearTimeout(timer);request?.abort();
  label.textContent=message;bar.hidden=true;retry.hidden=false;
  el("launchMode").hidden=true;el("launchLight").hidden=light.href===location.href;
 }
 function watch(){
  clearTimeout(timer);
  timer=setTimeout(()=>{
   if(panel.hidden)return;
   if(request)fail("The model download stopped. Check your connection and retry.");
   else{retry.hidden=false;label.textContent="Still preparing the scene. Try lighter graphics or watch the video.";}
  },45000);
 }
 window.addEventListener("error",event=>{
  if(!panel.hidden&&!failed)fail(/webgl|context/i.test(event.message||"")?
   "3D graphics are unavailable in this browser. Try another browser or watch the video.":
   "The 3D viewer could not start. Retry or watch the video.");
 });
 let pending=new Promise(resolve=>{
  const xhr=request=new XMLHttpRequest();
  xhr.open("GET","scene.glb?v=MODEL_REVISION");xhr.responseType="arraybuffer";
  xhr.onprogress=e=>{
   if(failed)return;
   watch();
   if(e.lengthComputable){bar.max=e.total;bar.value=e.loaded;}
   label.textContent="Downloading Blueprint · "+mb(e.loaded)+(e.lengthComputable?" of "+mb(e.total):"");
  };
  xhr.onload=()=>{
   request=null;
   if(xhr.status!==200||!xhr.response?.byteLength){resolve(null);return;}
   label.textContent="Preparing geometry and textures…";bar.removeAttribute("value");watch();
   resolve(xhr.response);
  };
  xhr.onerror=xhr.onabort=()=>{request=null;resolve(null);};
  watch();xhr.send();
 });
 return {fail,failed:()=>failed,async take(data){
  const file=await pending;pending=null;started=true;
  if(!file||file.byteLength!==data.info.bytes)throw Error("Incomplete model download. Check your connection and retry.");
  if(failed)throw Error("Viewer startup interrupted.");
  // Let the browser paint the new status before Babylon parses the GLB.
  await new Promise(resolve=>setTimeout(resolve,0));
  return new Uint8Array(file);
 }};
})();
