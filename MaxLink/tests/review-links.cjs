// Start at the published overview. Verify cold start and same-page tool links.
const {chromium}=require("playwright-core"),assert=require("node:assert/strict");
(async()=>{
    const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]});
    try{
        const p=await browser.newPage({hasTouch:true,viewport:{width:390,height:844},reducedMotion:"reduce"});
        const errors=[];
        p.on("pageerror",e=>{console.log(e.message);errors.push(e.message);});
        p.setDefaultTimeout(90000);
        await p.goto(process.argv[2]);
        const links=await p.locator('#tools a[href*="tool="]').evaluateAll(as=>as.map(a=>a.href));
        assert.equal(links.length,6);
        for(const src of ["room-cut.jpg","plan.jpg"]){
            const img=p.locator('img[src^="'+src+'"]');
            await img.scrollIntoViewIfNeeded();
            assert.equal(await img.evaluate(async el=>{await el.decode();return el.naturalWidth;}),1320);
        }
        for(const key of ["side-by-side","client-review","designs"]){
            await p.locator('#designs button[data-image="'+key+'"]').click();
            const shot=p.locator("#designShot");
            assert.equal(await shot.getAttribute("src"),key+".jpg");
            assert.equal(await shot.evaluate(async el=>{await el.decode();return el.naturalWidth;}),1340);
        }
        assert(await p.evaluate(()=>document.querySelector("#revision").src.includes("changes.jpg")));
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        await p.locator('a[href*="tool=visibility"]').click();
        await p.waitForFunction(()=>typeof current!=="undefined"&&current?.showcase==="blueprint"&&!busy&&scene.clipPlane6);
        assert.equal(await p.inputValue("#focusZone"),"Living room");
        console.log("PASS · overview screenshots and living room");
        for(const [tool,card] of [["area","measureMore"],["material","materialCard"],["lights","lightCard"],["drawings","sheetMount svg"],["designs","dbName"]]){
            const href=links.find(link=>new URL(link).hash.includes("tool="+tool));
            assert(href);await p.goto(href);
            await p.locator("#"+card).waitFor({state:"visible",timeout:tool==="designs"?90000:15000});
            assert(await p.evaluate(()=>!scene.clipPlane6));
            if(tool==="area")assert.equal(await p.inputValue("#dimensionMode"),"area");
            if(tool==="drawings")await p.click("#sheetDone");
            console.log("PASS · "+tool);
        }
        assert.deepEqual(await p.evaluate(()=>reviewTools.snapshot()),{zone:"",lights:[],dimensions:[]});
        assert.deepEqual(errors,[]);
    }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
