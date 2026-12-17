"use strict";
// One deterministic name matcher for browser previews and offline exports.
const assetRules=(()=>{
    const presets=["armchair","bench","cypress","shrub"];
    const protectedName=/(?:^|[ _.-])(floor|walkable|stair|ramp|wall|ceiling|roof|glass|glaz|window|door|collider|structure|rail|column|keep)/i;
    function clean(row,sub=false){
        const {preset,yaw=0,scale=1}=row;
        if(!presets.includes(preset)||!Number.isFinite(yaw)||Math.abs(yaw)>360||
           !Number.isFinite(scale)||scale<.1||scale>5)throw Error("Check the model, angle and scale.");
        if(sub){
            const prefix=typeof row.prefix==="string"?row.prefix.trim():"";
            if(!prefix||prefix.length>80||protectedName.test(prefix))throw Error("Use a furniture or planting name prefix.");
            return {prefix,preset,yaw,scale};
        }
        const {node,at}=row;
        if(typeof node!=="string"||!node.trim()||node.length>128||!Array.isArray(at)||
           at.length!==3||!at.every(n=>Number.isFinite(n)&&Math.abs(n)<1e6))throw Error("Invalid placement.");
        return {node,preset,at,yaw,scale};
    }
    function substitutions(rows=[]){
        if(!Array.isArray(rows)||rows.length>50)throw Error("Use at most 50 substitution rules.");
        const list=rows.map(row=>clean(row,true));
        if(new Set(list.map(r=>r.prefix.toLowerCase())).size!==list.length)throw Error("Use each prefix once.");
        return list;
    }
    function match(name,rows){
        if(!name||protectedName.test(name))return null;
        let best=null;
        const label=name.toLowerCase();
        for(const row of rows){
            const prefix=row.prefix.toLowerCase();
            if(label.startsWith(prefix)&&(!best||prefix.length>best.prefix.length)&&
               (name.length===prefix.length||/[ _.-]/.test(prefix.at(-1))||/[ 0-9_.-]/.test(name[prefix.length])))best=row;
        }
        return best;
    }
    return {clean,substitutions,match,presets};
})();
if(typeof module!=="undefined")module.exports=assetRules;
