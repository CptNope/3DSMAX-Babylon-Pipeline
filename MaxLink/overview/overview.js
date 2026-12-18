"use strict";
const revisions={
 before:["Blueprint House and its front garden in daylight","Daylight reveals the clapboard and standing seams on the roof."],
 changes:["Front porch of Blueprint House in late afternoon sun","Low sun warms the siding and the timber porch."],
 after:["Blueprint House and illuminated porch at dusk","Lanterns mark the entrance as the sky darkens."]
};
const switcher=document.querySelector(".toggle");
const picture=document.querySelector("#revision");
const caption=picture.nextElementSibling;
for(const button of switcher.querySelectorAll("button")){
 button.addEventListener("click",()=>{
  const choice=button.dataset.image;
  for(const item of switcher.querySelectorAll("button"))item.setAttribute("aria-pressed",String(item===button));
  picture.src=choice+".jpg?blueprint=3ec5cfabc4";
  picture.alt=revisions[choice][0];
  caption.textContent=revisions[choice][1];
 });
}
switcher.hidden=false;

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
