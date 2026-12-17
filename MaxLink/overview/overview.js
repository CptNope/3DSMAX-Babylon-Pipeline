"use strict";
const revisions={
 before:["Earlier courtyard design with a bench near the pool","The original roof and bench before the design edit."],
 changes:["Courtyard House with the modified roof highlighted in amber, an added path in green and a removed bench in red","One addition, 21 changes and one removal in the sample."],
 after:["Revised courtyard with an inset roof and the bench removed","The revised model with the new path and roof inset."]
};
const switcher=document.querySelector(".toggle");
const picture=document.querySelector("#revision");
const caption=picture.nextElementSibling;
for(const button of switcher.querySelectorAll("button")){
 button.addEventListener("click",()=>{
  const choice=button.dataset.image;
  for(const item of switcher.querySelectorAll("button"))item.setAttribute("aria-pressed",String(item===button));
  picture.src=choice+".jpg";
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
