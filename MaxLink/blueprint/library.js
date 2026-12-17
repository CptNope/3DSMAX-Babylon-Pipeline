"use strict";
const el=id=>document.getElementById(id);
const items=[];
const vendor="../tour/vendor/";
function add(tag,text,parent,cls){
    const e=document.createElement(tag);
    if(cls)e.className=cls;
    if(text)e.textContent=text;
    parent.append(e);return e;
}
function entry(name,type,family,source,detail,keywords){
    const row=add("article",null,el("results"));
    const asset=add(type==="Models"?"img":"div",null,row);
    add("small",source+" · "+family,row);
    add("h3",name,row);
    add("div",detail,row,"meta");
    const links=add("div","",row,"links");
    function link(text,url,download=false){
        const a=add("a",text,links);
        a.href=url;if(download)a.download="";
        a.setAttribute("aria-label",text+" · "+name);
    }
    items.push({row,type,source,terms:[name,keywords,family,source].join(" ").toLowerCase()});
    return {asset,link};
}
const rooms={fan:6,wc:11,swing:12,spot:5,towel:11,roll:11,riser:11,lantern:1,porchlight:8,citrus:3,dresser:4,washer:3,range:3,fridge:3,pendant:3,suv:8,wicker:1,glasslamp:6,bedside:6,stoneware:4,guest:12,platform:6,clawtub:11};
for(const [id,[name,family,keywords,dims]] of Object.entries({...blueprintModels,...assetRules.detailed})){
    const custom=Object.hasOwn(blueprintModels,id);
    const {asset,link}=entry(name,"Models",family,custom?"Blueprint":"CC0",dims||"GLB · meters",keywords);
    asset.alt=name;asset.loading="lazy";asset.src=vendor+id+".webp";
    link("Download GLB",vendor+id+".glb",true);
    link("Place in scene","../tour/#assets=1&view="+(custom?rooms[id.slice(3)]??2:2)+"&stock="+id);
}
textures.catalog.forEach(([name,family,map,tint,roughness,tags],i)=>{
    const {asset,link}=entry(name,"Finishes",family,map?"CC0":"Viewer presets",
        tint.toUpperCase()+(roughness!=null?" · Roughness "+roughness:""),tags);
    asset.className="finish";asset.style.backgroundColor=tint;
    if(map){
        asset.style.backgroundImage="url("+vendor+map+".webp)";
        link("Color",vendor+map+".jpg",true);
        link("Normal",vendor+map+"-n.jpg",true);
    }
    link("Try finish","../tour/#assets=materials&view=3&stock="+i);
});
function filter(){
    const words=el("query").value.toLowerCase().trim().split(/\s+/);
    let count=0;
    for(const {row,type,source,terms} of items){
        row.hidden=!!(el("kind").value&&el("kind").value!==type||
          el("source").value&&el("source").value!==source||!words.every(w=>terms.includes(w)));
        if(!row.hidden)count++;
    }
    el("status").textContent=count?count+" of "+items.length+" assets":"No results. Try a different search or reset the filters.";
}
const form=document.querySelector("form");
form.addEventListener("input",filter);
form.addEventListener("reset",()=>requestAnimationFrame(filter));filter();
