"use strict";
// NOAA fractional-year approximation. Input minutes are local civil time.
// https://gml.noaa.gov/grad/solcalc/solareqns.PDF
function solarPosition({day,lat,lon,offset,north},minutes){
    const rad=Math.PI/180,{sin,cos}=Math;
    const stamp=Date.parse(day+"T00:00:00Z"),year=new Date(stamp).getUTCFullYear();
    const start=Date.UTC(year,0),duration=Date.UTC(year+1,0)-start;
    const g=2*Math.PI*(stamp-start+(minutes-720)*60000)/duration;
    const correction=229.18*(.000075+.001868*cos(g)-.032077*sin(g)-.014615*cos(2*g)-.040849*sin(2*g));
    const decl=.006918-.399912*cos(g)+.070257*sin(g)-.006758*cos(2*g)+.000907*sin(2*g)-.002697*cos(3*g)+.00148*sin(3*g);
    const angle=((minutes+correction+4*lon-60*offset)/4-180)*rad,phi=lat*rad;
    const east=-cos(decl)*sin(angle),pole=cos(phi)*sin(decl)-sin(phi)*cos(decl)*cos(angle);
    const up=sin(phi)*sin(decl)+cos(phi)*cos(decl)*cos(angle);
    const bearing=Math.atan2(east,pole),heading=bearing+north*rad;
    const flat=Math.hypot(east,pole);
    return {altitude:Math.atan2(up,flat)/rad,azimuth:(bearing/rad+360)%360,
        direction:[-sin(heading)*flat,-up,cos(heading)*flat]};
}
if(typeof module!=="undefined")module.exports=solarPosition;

const study=(()=>{
    let site,groups=new Map(),saved=null,playing=false,last=0;
    const defaults={lat:40.7128,lon:-74.006,day:"2026-06-21",offset:-4,north:0};
    const visible=()=>!$("sunBar").hidden;
    function collapse(){
        $("more").setAttribute("aria-expanded","false");$("panel").classList.remove("show");
    }
    function applyScheme(id){
        if(!groups.has(id))return;
        $("scheme").value=id;
        for(const [code,group] of groups)for(const n of group.nodes)n.setEnabled(code===id);
    }
    function bind(data,first){
        const requested=first?data.review?.scheme:$("scheme").value;
        groups=new Map();
        for(const n of [...active.transformNodes,...active.meshes]){
            const match=/^Scheme_([A-Za-z0-9]{1,16})_(.{1,60}?)__/i.exec(n.name);
            if(!match)continue;
            const id=match[1].toUpperCase();
            if(!groups.has(id))groups.set(id,{label:match[2].replaceAll("_"," "),nodes:[]});
            groups.get(id).nodes.push(n);
        }
        const keys=[...groups.keys()].sort();
        $("scheme").replaceChildren(...keys.map(k=>new Option(k+" · "+groups.get(k).label,k)));
        $("scheme").hidden=keys.length<2;
        applyScheme(groups.has(requested)?requested:keys[0]);
        $("design").hidden=false;
        if(first){site={...defaults};$("time").value=900;}
    }
    function select(id){
        if(!groups.has(id)||navigating)return;
        inspection.close();pins.cancel();presentation.stop();
        applyScheme(id);
        refreshGeometry();
        inspection.loaded();
        pins.refresh();
    }
    function render(){
        if(!visible())return;
        const t=Number($("time").value),s=solarPosition(site,t);
        sun.direction.copyFromFloats(...s.direction);
        shadows?.getShadowMap().resetRefreshCounter();
        sun.position=center.subtract(sun.direction.scale(Math.max(1,extent.length())));
        const high=Math.max(0,-s.direction[1]);
        sun.intensity=Number($("sun").value)*Math.min(1,high*6);
        sky.intensity=.23+.81*Math.min(1,high*4);
        scene.clearColor.set(.15+.73*Math.min(1,high*5),.19+.71*Math.min(1,high*5),.26+.64*Math.min(1,high*5),1);
        $("sunReading").textContent=high>0?"Alt "+Math.round(s.altitude)+"° · Az "+Math.round(s.azimuth)%360+"°":"Below horizon";
        $("clock").textContent=[Math.floor(t/60),t%60].map(n=>String(n).padStart(2,"0")).join(":");
    }
    function graph(){
        const local=site.lat===defaults.lat&&site.lon===defaults.lon?"New York":"Project";
        $("sunSite").textContent=local+" · "+site.day.slice(5).replace("-","/")+" ▾";
        $("sunSite").title=site.day+" · UTC"+(site.offset>=0?"+":"")+site.offset+" · Edit location and north";
        const path=["M0 30"];
        for(let x=0;x<=288;x++){
            const h=solarPosition(site,x*5).altitude;
            path.push("L"+x+" "+(30-Math.max(0,h)*.31).toFixed(2));
        }
        $("arc").setAttribute("d",path.join(" ")+" L288 30Z");render();
    }
    function play(value){
        playing=value;last=performance.now();
        $("sunPlay").textContent=value?"Ⅱ":"▶";
        $("sunPlay").setAttribute("aria-label",value?"Pause day":"Play day");
    }
    function close(){
        if(!saved)return;
        play(false);$("sunBar").hidden=true;$("daylight").setAttribute("aria-pressed","false");
        sun.direction.copyFrom(saved.direction);sun.position.copyFrom(saved.position);
        sky.intensity=saved.sky;scene.clearColor.copyFrom(saved.background);
        sun.intensity=Number($("sun").value);
        $("shade").checked=saved.shade;saved=null;
        $("lightPreset").disabled=!["hdr","original"].includes($("look").value);
        if(!$("lightPreset").disabled)visual.illuminate();
        lighting();
    }
    function init(){
        $("scheme").onchange=e=>{select(e.target.value);collapse();};
        $("daylight").onclick=()=>{
            if(navigating||busy)return;
            collapse();
            if(visible()){close();return;}
            presentation.stop();inspection.close();pins.cancel();
            $("lightPreset").disabled=true;
            if(["original","hdr"].includes($("look").value))visual.illuminate("day");
            saved={direction:sun.direction.clone(),position:sun.position.clone(),shade:$("shade").checked,
                sky:sky.intensity,background:scene.clearColor.clone()};
            $("daylight").setAttribute("aria-pressed","true");$("sunBar").hidden=false;
            if(current.info.triangles<80000&&current.info.meshes<250)$("shade").checked=true;
            graph();lighting();
        };
        $("sunOff").onclick=close;
        $("sunPlay").onclick=()=>play(!playing);
        $("time").oninput=()=>{play(false);render();};
        $("sunSite").onclick=()=>{
            play(false);
            for(const k of Object.keys(site))$(k).value=site[k];
            $("siteDialog").showModal();
        };
        $("siteCancel").onclick=()=>$("siteDialog").close();
        $("siteForm").onsubmit=e=>{
            e.preventDefault();
            const read=()=>({...site});
            editLog.store("Change sun study site",read(),read,value=>{
                site={...value};if(visible()){play(false);graph();}
            });
            for(const k of Object.keys(site))site[k]=k==="day"?$(k).value:$(k).valueAsNumber;
            $("siteDialog").close();graph();
        };
        for(const id of ["vr","play"])$(id).addEventListener("click",close,true);
        document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!document.querySelector("dialog[open]"))close();});
        scene.onBeforeRenderObservable.add(()=>{
            if(!playing||performance.now()-last<100)return;
            last=performance.now();
            $("time").value=(Number($("time").value)+10)%1440;render();
        });
    }
    return {init,bind,select,close,visible,render,collapse,site:()=>({...site}),restore:value=>{site={...value};}};
})();
