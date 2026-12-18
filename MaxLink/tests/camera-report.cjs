// Self-contained before/after sheet. Only the approved and rendered frames are embedded.
const fs=require("node:fs");
module.exports=function cameraReport(results,errors,ref,actual){
    const escape=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
    const src=path=>"data:image/webp;base64,"+fs.readFileSync(path).toString("base64");
    const passed=results.filter(r=>!r.fail).length;
    return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Blueprint · Camera review</title>
<style>
*{box-sizing:border-box}body{margin:0 auto;padding:clamp(14px,4vw,60px);max-width:1090px;background:#f7f6f1;color:#173a39;font:16px/1.5 system-ui}
header{display:flex;align-items:baseline;justify-content:space-between;gap:12px;flex-wrap:wrap;border-bottom:2px solid}
h1{letter-spacing:-.04em;font-size:clamp(24px,4vw,44px);margin:0 0 .35em}p{color:#425e5c}h2{font-size:18px;margin:0}article{break-inside:avoid;border-bottom:1px solid #a6b8af;padding:18px 0}
.row{display:flex;align-items:baseline;justify-content:space-between;flex-wrap:wrap;gap:8px}.pair{display:grid;grid-template-columns:1fr 1fr;gap:14px}figure{margin:0}figcaption,small{font-size:13px;color:#476866}figcaption{margin:8px 0 4px}img{width:100%;display:block;aspect-ratio:16/9}b{color:#09634b}.bad{color:#ac361a}
@media(max-width:610px){.pair{grid-template-columns:1fr;gap:0}}
</style>
<header><h1>Blueprint camera review</h1><strong>${passed} / ${results.length} views within tolerance</strong></header>
<p>MaxLink · Review preset · 640 × 360 · Baked daylight<br>Compared with the previous Blueprint build. Each pair shows the same named camera after exposure settles.</p>
${errors.map(s=>'<p class="bad">'+escape(s)+'</p>').join("")}
${results.map((r,i)=>`<article><div class="row"><h2>${i+1}. ${escape(r.name)}</h2><small>Mean difference ${r.mean.toFixed(2)} / 255 · ${(100*r.fraction).toFixed(2)}% changed · <b class="${r.fail?"bad":""}">${r.fail?"Check":"Pass"}</b></small></div>
<div class="pair"><figure><figcaption>Reference</figcaption><img alt="Reference view" src="${src(ref(i))}"></figure><figure><figcaption>Current build</figcaption><img alt="Current view" src="${src(actual(i))}"></figure></div></article>`).join("")}
<p>Pixels count as changed when their average RGB difference exceeds 24 out of 255 after downsampling and smoothing. A view fails if more than 4.5% change or the overall mean difference exceeds 5. Verify architectural accuracy separately against the drawings.</p></html>`;
};
