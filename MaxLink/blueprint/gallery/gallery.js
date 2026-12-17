"use strict";
const $=id=>document.getElementById(id);
const cards=[...document.querySelectorAll(".model")];
const groups=[...document.querySelectorAll("[data-group]")];
const dialog=document.querySelector("dialog");
const shown=()=>cards.filter(card=>!card.hidden);
let group="all",current,angle=0;
const clean=s=>s.toLowerCase().replaceAll("-"," ");
function filter(){
 const words=clean($("query").value.trim()).split(/\s+/);
 const category=$("category").value;
 for(const card of cards){
  const d=card.dataset;
  const terms=clean([card.querySelector("strong").textContent,d.category,d.terms,d.note].join(" "));
  card.hidden=(group!=="all"&&group!==(d.count?"house":"study"))||
   (!!category&&category!==d.category)||!words.every(word=>terms.includes(word));
 }
 const count=shown().length;
 $("results").textContent=count+(count===1?" model":" models");
 $("empty").hidden=!!count;
 $("filters").querySelector(".reset").hidden=count===cards.length&&$("query").value==="";
 for(const button of groups)button.setAttribute("aria-pressed",button.dataset.group===group);
}
$("filters").hidden=false;
$("filters").onsubmit=e=>e.preventDefault();
$("query").oninput=filter;
$("category").onchange=filter;
groups.forEach(button=>button.onclick=()=>{group=button.dataset.group;filter()});
$("filters").onreset=()=>{group="all";queueMicrotask(filter)};
$("empty").querySelector("button").onclick=()=>{$("filters").reset();$("query").focus()};

function changeAngle(i){
 angle=(i+4)%4;
 $("stage").dataset.angle=angle;
 $("large").alt=$("title").textContent+", "+(angle===3?"overhead view":"angle "+(angle+1));
 for(const b of $("angles").children)b.setAttribute("aria-pressed",Number(b.dataset.angle)===angle);
}
function show(card){
 const list=shown(),d=card.dataset;
 current=card;
 const title=card.querySelector("strong").textContent;
 $("title").textContent=title;
 $("position").textContent="Model "+(list.indexOf(card)+1)+" of "+list.length;
 $("kind").textContent=d.category+" · "+card.querySelector(".state").textContent;
 $("placement").textContent=d.count?
   d.count+(d.count==="1"?" placement":" placements")+" in Blueprint House.\n"+d.size+" (width × depth × height)":
   "This alternative is shown for comparison. It hasn’t been placed in the walkthrough.";
 $("note").hidden=!d.note;
 $("note").textContent=d.note;
 $("actions").hidden=!d.count;
 for(const id of ["place","download"])$(id).removeAttribute("href");
 if(d.count){
  $("place").href="../tour/#assets=1&view="+d.view+"&stock=bp-"+d.key;
  $("download").href="../tour/vendor/bp-"+d.key+".glb";
 }
 $("feedback").textContent="";
 $("large").src=card.href;
 $("angles").replaceChildren();
 for(let i=0;i<4;i++){
  const b=document.createElement("button");
  b.dataset.angle=i;
  b.className="photo";b.setAttribute("aria-label",i===3?"Overhead view":"Angle "+(i+1));
  const img=document.createElement("img");img.alt="";img.src=card.href;b.append(img);
  b.onclick=()=>changeAngle(i);$("angles").append(b);
 }
 changeAngle(0);
 document.querySelector(".step").hidden=list.length===1;
 if(!dialog.open)dialog.showModal();
 dialog.scrollTop=0;
}
function route(){
 const card=cards.find(c=>location.hash==="#model="+c.dataset.key);
 if(!card){dialog.close();return}
 if(card.hidden){$("query").value="";$("category").value="";group="all";filter()}
 show(card);
}
function openModel(card){
 history.replaceState(null,"","#model="+card.dataset.key);
 show(card);
}
function step(n){
 const list=shown();
 if(list.length>1)openModel(list[(list.indexOf(current)+n+list.length)%list.length]);
}
cards.forEach(card=>card.onclick=e=>{
 if(e.ctrlKey||e.shiftKey||e.metaKey||e.altKey)return;
 e.preventDefault();openModel(card);
});
$("next").onclick=()=>step(1);
$("prev").onclick=()=>step(-1);
$("close").onclick=()=>dialog.close();
dialog.onclose=()=>{
 if(location.hash.startsWith("#model="))history.replaceState(null,"",location.pathname+location.search);
 if(current&&!current.hidden)current.focus({preventScroll:true});
};
dialog.onkeydown=e=>{
 if(e.key==="ArrowRight"||e.key==="ArrowLeft"){
  e.preventDefault();changeAngle(angle+(e.key==="ArrowRight"?1:-1));
  if($("angles").contains(e.target))$("angles").children[angle].focus();
 }
};
$("copy").onclick=async()=>{
 const url=location.href;
 try{await navigator.clipboard.writeText(url);$("feedback").textContent="Link copied"}
 catch{$("feedback").textContent=url}
};
window.addEventListener("hashchange",route);
filter();route();
