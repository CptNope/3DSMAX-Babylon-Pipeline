// Exercise the review controls with touch events on the built Blueprint site.
const {chromium}=require("playwright-core"),assert=require("node:assert/strict");
(async()=>{
    const b=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]});
    try{
        const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true,reducedMotion:"reduce"});
        const errors=[];
        p.on("pageerror",e=>{console.log(e.message);errors.push(e.message);});
        p.setDefaultTimeout(30000);
        await p.goto(process.argv[2]+"#view=2&room=0&cast=0&contact=0");
        await p.waitForFunction(()=>typeof current!=="undefined"&&current&&!busy&&scene.isReady(),null,{timeout:150000});
        const tap=id=>p.tap("#"+id);
        async function check(tag){
            await p.waitForTimeout(300);
            const outside=await p.evaluate(()=>{
                const items=document.querySelectorAll("#tools button,#tools select,#reviewCard,#reviewCard button,#reviewCard input,#reviewCard select");
                return [...items].filter(el=>{
                    const r=el.getBoundingClientRect();
                    return r.width&&(r.left<0||r.right>innerWidth+1||r.width<23);
                }).map(el=>el.id||el.outerHTML.slice(0,60));
            });
            assert.deepEqual(outside,[],tag);
            if(process.env.REVIEW_SHOTS)await p.screenshot({path:process.env.REVIEW_SHOTS+tag+".jpg",quality:90});
        }
        await tap("isolate");await check("phone-layers");await tap("toolHelp");await tap("reviewDismiss");
        await p.selectOption("#focusZone","Living room");assert(await p.isVisible("#reviewCard.folded"));
        await tap("reviewFold");await tap("resetLayers");await tap("reviewClose");
        await tap("planTool");await tap("measureTool");
        await p.selectOption("#dimensionMode","path");await p.selectOption("#snapMeasure","geometry");
        await check("phone-plan");
        const r=await p.locator("#view").boundingBox();
        for(const [x,y] of [[.4,.6],[.5,.65],[.7,.56]])await p.touchscreen.tap(r.x+x*r.width,r.y+y*r.height);
        await tap("reviewUndo");await tap("reviewRedo");await tap("keepMeasure");
        assert.equal(await p.evaluate(()=>reviewTools.snapshot().dimensions[0].points.length),3);
        await p.setViewportSize({width:320,height:666});await check("small-phone");
        await tap("closeTool");await tap("editLights");await p.touchscreen.tap(155,320);
        assert(await p.isVisible("#lampPower"));await check("phone-light");
        await p.selectOption("#lampType","spot");await check("phone-spotlight");
        for(const id of ["beamGuide","lampShadow"]){
            const box=await p.locator("#"+id).boundingBox();
            assert(box.width>=24&&box.height>=24,id);
            const before=await p.isChecked("#"+id);
            await tap(id);assert.equal(await p.isChecked("#"+id),!before);
            await tap(id);
        }
        await tap("lightMove");assert(await p.isVisible("#reviewCard.folded"));
        await p.setViewportSize({width:844,height:390});await check("landscape");await tap("reviewClose");
        await tap("sectionTool");await check("phone-section");
        assert.deepEqual(errors,[]);console.log("PASS · Phone controls, room cut, path, snapping, undo, lights and landscape layout");
    }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
