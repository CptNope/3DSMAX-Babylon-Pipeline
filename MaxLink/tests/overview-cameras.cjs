// Test the overview independently of the pixel comparisons in blueprint-visual.cjs.
const {chromium}=require("playwright-core"),assert=require("node:assert/strict");
(async()=>{
 const b=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]});
 try{
    const p=await b.newPage({viewport:{width:1440,height:900},reducedMotion:"reduce"});
    const errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    p.setDefaultTimeout(100000);
    await p.goto(process.argv[2]);
    const views=p.locator("#viewStrip a");
    const all=await views.evaluateAll(links=>links.map(a=>a.href));
    const restore=await p.locator('a[href*="tool=recovery"]').getAttribute("href");
    const recovery=new URL(restore,p.url()).href;
    assert.deepEqual(all.map(s=>+new URLSearchParams(new URL(s).hash.slice(1)).get("view")).sort((a,b)=>a-b),Array.from({length:13},(_,i)=>i));
    await p.evaluate(async()=>Promise.all([...document.querySelectorAll("#viewStrip img")].map(async img=>{
        img.loading="eager";await img.decode();
        if(img.naturalWidth<1200)throw Error(img.src);
    })));
    for(const width of [1440,768,390,320]){
        await p.setViewportSize({width,height:900});
        for(const [group,count] of [["outside",5],["inside",8],["all",13]]){
            await p.click('#viewFilters [data-group="'+group+'"]');
            assert.equal(await p.locator("#viewStrip a:visible").count(),count);
            assert.equal(await p.getAttribute('#viewFilters [aria-pressed="true"]',"data-group"),group);
            assert.equal(await p.innerText("#viewCount"),count+" views");
            assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
            assert(await p.locator("#viewStrip a:visible").evaluateAll(links=>links.every(a=>a.offsetHeight>80&&a.querySelector('span').getBoundingClientRect().right<=a.getBoundingClientRect().right+1)));
        }
        if(process.env.OVERVIEW_SHOTS){
            await p.locator("#examples").evaluate(el=>el.scrollIntoView());
            await p.screenshot({path:process.env.OVERVIEW_SHOTS+width+".jpg",quality:84});
        }
    }
    console.log("PASS · 13 camera links and images, three filters, four widths");
    await p.setViewportSize({width:880,height:640});
    for(const href of all){
        const id=new URLSearchParams(new URL(href).hash.slice(1)).get("view");
        await p.goto(href);
        await p.waitForFunction(n=>typeof current!=="undefined"&&current?.showcase==="blueprint"&&!busy&&$("shots").value===n&&
            $("matchLens").textContent==="Restore view"&&
            V.Distance(scene.activeCamera.position,V.FromArray(current.translation.cameras[n].eye))<.01,id);
    }
    console.log("PASS · every gallery link activates its own measured Max camera");
    await p.goto(recovery);
    await p.waitForFunction(()=>$("workspaceDialog").open&&$("backupPanel").open);
    assert.deepEqual(errors,[]);
    console.log("PASS · recovery link opens backups without restoring");
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
