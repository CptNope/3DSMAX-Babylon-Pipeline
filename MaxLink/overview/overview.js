"use strict";
const filters=document.getElementById("viewFilters"),strip=document.getElementById("viewStrip");
function showViews(group){
    let count=0;
    for(const link of strip.querySelectorAll("a")){
        link.hidden=group!=="all"&&link.dataset.group!==group;
        if(!link.hidden)count++;
    }
    for(const button of filters.querySelectorAll("button"))
        button.setAttribute("aria-pressed",String(button.dataset.group===group));
    strip.dataset.filter=group;
    document.getElementById("viewCount").textContent=count+" views";
}
for(const button of filters.querySelectorAll("button"))button.onclick=()=>showViews(button.dataset.group);
showViews("all");filters.hidden=false;

const revisions={
 before:["Blueprint House and its front garden in daylight","Daylight reveals the clapboard and standing seams on the roof."],
 changes:["Front porch of Blueprint House in late afternoon sun","Low sun warms the siding and the timber porch."],
 after:["Blueprint House and illuminated porch at dusk","Lanterns mark the entrance as the sky darkens."]
};
const designs={
 "designs":["Blueprint House living room with a movable divider between daylight and evening lighting","The divider reveals how evening lighting changes the walls and fireplace."],
 "side-by-side":["Two saved views of the Blueprint living room with the same camera","The same camera shows daylight on the left and evening lighting on the right."],
 "client-review":["Numbered pin above the mantel in the Blueprint living room with a matching comment","In this example, the reviewer asks for softer light above the mantel."]
};
function gallery(id,images,suffix=""){
 const picture=document.getElementById(id);
 const switcher=picture.closest(".comparison").querySelector(".toggle");
 const caption=picture.nextElementSibling;
 const buttons=switcher.querySelectorAll("button");
 for(const button of buttons){
  button.addEventListener("click",()=>{
   const choice=button.dataset.image;
   for(const item of buttons)item.setAttribute("aria-pressed",String(item===button));
   picture.src=choice+".jpg"+suffix;
   picture.alt=images[choice][0];
   caption.textContent=images[choice][1];
  });
 }
 switcher.hidden=false;
}
gallery("revision",revisions,"?blueprint=6f97e3a3fd");
gallery("designShot",designs);
gallery("sheetShot",{
 "sheet-plan":["Ground floor plan of Blueprint House with porch dimensions","The chain below the front porch shows each span and the total distance."],
 "sheet-elevation":["Right elevation of Blueprint House with dimension lines and a title block","The right elevation shows the bay window, porch and garage doors."]
});
if("IntersectionObserver" in window&&!matchMedia("(prefers-reduced-motion: reduce)").matches){
 const enter=new IntersectionObserver((entries,observer)=>{
  for(const {target,isIntersecting} of entries){
   if(!isIntersecting)continue;
   target.classList.add("arrive");
   observer.unobserve(target);
  }
 },{threshold:0.06});
 for(const el of document.querySelectorAll("h2,li,.topic>*,.comparison>*,.intro p,.delivery>*,.future dt,.future dd,.close>div"))
  enter.observe(el);
}
