// Exercise the real built walkthrough, including camera selection and baked lighting.
// Run against a local build. Only --accept can replace the reference directory.
const {chromium}=require("playwright-core"),sharp=require("sharp"),fs=require("node:fs"),path=require("node:path");
const url=process.argv[2],accept=process.argv.includes("--accept");
const refs=path.join(__dirname,"blueprint-cameras"),out=path.resolve(process.env.VISUAL_OUT||"visual-results");
const json=(name,value)=>fs.writeFileSync(name,JSON.stringify(value,null,2)+"\n");
const file=(dir,i)=>path.join(dir,String(i+1).padStart(2,"0")+".webp");
const pixels=src=>sharp(src).resize(160,90,{fit:"fill"}).removeAlpha().blur(.8).raw().toBuffer();
async function compare(i){
    const [a,b]=await Promise.all([pixels(file(refs,i)),pixels(file(out,i))]);
    const diff=Buffer.alloc(a.length);
    let sum=0,changed=0;
    for(let j=0;j<a.length;j+=3){
        let error=0;
        for(let k=j;k<j+3;k++){
            const d=Math.abs(a[k]-b[k]);diff[k]=Math.min(255,d*4);error+=d;
        }
        sum+=error;if(error>3*24)changed++;
    }
    const mean=sum/a.length,fraction=changed*3/a.length;
    const fail=mean>5||fraction>.045;
    if(fail)await sharp(diff,{raw:{width:160,height:90,channels:3}}).png().toFile(path.join(out,"diff-"+(i+1)+".png"));
    return {mean,fraction,fail};
}
(async()=>{
    if(!url)throw Error("Supply a built Blueprint tour URL.");
    if(path.resolve(refs)===out)throw Error("Use a separate output folder.");
    fs.mkdirSync(out,{recursive:true});
    const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]});
    try{
        const page=await browser.newPage({viewport:{width:800,height:520},reducedMotion:"reduce"});
        page.setDefaultTimeout(150000);
        const errors=[],results=[];
        page.on("pageerror",e=>errors.push(e.message));
        page.on("console",e=>{if(e.type()==="error"&&/shader|sampler|WebGL/i.test(e.text()))errors.push(e.text().slice(0,200));});
        // The reference images include the fixed daylight shadow pass.
        await page.goto(url.split("#")[0]+"#view=0&render=review&beams=0&cast=1&contact=0&room=0");
        await page.waitForFunction(()=>typeof current!=="undefined"&&current?.showcase==="blueprint"&&!busy&&
            $("bakedLight")?.getAttribute("aria-pressed")==="true"&&scene.isReady());
        // Fix the drawing buffer independently of font metrics and browser chrome.
        await page.addStyleTag({content:"#view{width:640px!important;height:360px!important;position:fixed!important;inset:0!important}"});
        const cameras=await page.evaluate(()=>{
            if($("autoResolution")?.checked)$("autoResolution").click();
            engine.resize();
            if(canvas.width!==640||canvas.height!==360)throw Error("Unexpected viewport");
            return current.review.views.map(v=>v.name);
        });
        if(!cameras.length)throw Error("No Blueprint cameras.");
        if(!accept&&JSON.stringify(cameras)!==JSON.stringify(require("./blueprint-cameras/cameras.json")))
            throw Error("Blueprint camera names or order changed. Inspect and approve the new set.");
        for(const [i,name] of cameras.entries()){
            await page.evaluate(id=>presentation.visit(id),i);
            await page.waitForFunction(id=>Number($("shots").value)===id&&scene.isReady(),i);
            const data=await page.evaluate(()=>new Promise((resolve,reject)=>{
                const timeout=setTimeout(()=>reject(Error("No rendered frames")),120000);
                let previous=NaN,stable=0;
                const start=performance.now();
                const token=scene.onAfterRenderObservable.add(()=>{
                    // Wait through async UV uploads, shader compilation, door motion and eye adaptation.
                    const ev=scene.imageProcessingConfiguration.exposure;
                    if(Math.abs(previous-ev)>.0001)stable=0;
                    else if(scene.isReady())stable++;
                    previous=ev;
                    if(stable<4||performance.now()-start<650)return;
                    scene.onAfterRenderObservable.remove(token);clearTimeout(timeout);
                    resolve(canvas.toDataURL("image/png").split(",")[1]);
                });
            }));
            const frame=sharp(Buffer.from(data,"base64"));
            const stats=await frame.stats();
            if(stats.channels.slice(0,3).every(c=>c.stdev<4))errors.push(name+" is blank");
            await frame.resize(400).webp({quality:92}).toFile(file(out,i));
            const metric=accept?{}:await compare(i);
            results.push({name,...metric});
            console.log(metric.fail?"FAIL":accept?"Captured":"PASS",name,metric.mean?.toFixed(2)??"");
        }
        json(path.join(out,"report.json"),{results,errors});
        if(!accept)fs.writeFileSync(path.join(out,"report.html"),require("./camera-report.cjs")(
            results,errors,i=>file(refs,i),i=>file(out,i)));
        if(errors.length||results.some(r=>r.fail))throw Error("Visual check failed. See "+out+" "+errors.join(", "));
        if(accept){
            fs.mkdirSync(refs,{recursive:true});
            cameras.forEach((_,i)=>fs.copyFileSync(file(out,i),file(refs,i)));
            json(path.join(refs,"cameras.json"),cameras);
        }
    }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
