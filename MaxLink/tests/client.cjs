const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {execFileSync}=require("node:child_process");
module.exports=async function clientTest(browser,url,dir,python){
    const p=await browser.newPage({viewport:{width:1220,height:790}});
    p.setDefaultTimeout(20000);p.setDefaultNavigationTimeout(150000);
    const errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    await p.addInitScript({path:require.resolve("jsqr")});
    // Give shader compilation time between full-scene readiness checks.
    const ready=()=>p.waitForFunction(()=>current&&!busy&&scene.isReady(),null,{polling:250,timeout:45000});
    const visit=async link=>{await p.goto(link);await ready();};
    const finishes=()=>p.evaluate(()=>["oak","cedar"].map(name=>{
        const mat=active.materials.find(m=>m.name===name);
        return [mat.albedoColor.asArray(),mat.albedoTexture?.name??""];
    }));
    const projection=()=>p.evaluate(()=>{
        const m=scene.getTransformMatrix(),viewport=new B.Viewport(0,0,800,600);
        const a=[0,3].map(y=>V.Project(new V(4,y,1),B.Matrix.IdentityReadOnly,m,viewport));
        return {delta:Math.abs(a[0].x-a[1].x),depth:a.map(point=>point.z)};
    });
    try{
        await visit(url);
        const source=await finishes();
        await p.check("#retain");await p.click("[aria-label='Walnut']");
        await p.selectOption("#material","cedar");await p.selectOption("#texture","6");
        const changed=await finishes();
        assert.notDeepEqual(changed[0],source[0]);assert.notDeepEqual(changed[1],source[1]);
        if(dir){await p.reload();await ready();assert.deepEqual(await finishes(),changed);}
        assert((await projection()).delta>1);
        await p.click("#clientSettings summary");await p.fill("#firm","Sample Studio");
        await p.check("#verticals");await p.check("#adapt");await p.check("#clientStart");
        await p.waitForFunction(()=>orbit.projectionPlaneTilt!==0);
        await p.click("#present");
        await p.waitForFunction(()=>canvas.width===canvas.clientWidth);
        const check=await projection();
        assert(check.delta<.001&&check.depth.every(z=>z>0&&z<1),JSON.stringify(check));
        assert(await p.isHidden("#panel")&&await p.isHidden("#tools")&&await p.isHidden("#markers"));
        assert.equal(await p.innerText("#firmLabel"),"Sample Studio");
        await p.selectOption("#shots","3");
        await p.waitForFunction(()=>scene.imageProcessingConfiguration.exposure>1.35);
        await p.selectOption("#shots","0");
        await p.waitForFunction(()=>scene.imageProcessingConfiguration.exposure<1.03);
        if(dir){
            await p.click("#present");
            const save=p.waitForEvent("download");
            await p.click("#downloadReview");await (await save).saveAs(path.join(dir,"client-review.json"));
            const data=JSON.parse(fs.readFileSync(path.join(dir,"client-review.json")));
            assert.equal(data.finishes.length,2);
            execFileSync(python,["-B","bridge.py","--snapshot","site/client-site","--review","client-review.json"],{cwd:dir});
            await visit(url+"client-site/");
            assert.equal(await p.innerText("#firmLabel"),"Sample Studio");
            assert.deepEqual(await finishes(),changed);
        }
        await p.selectOption("#shots","1");await p.click("#qr");
        await p.waitForSelector("#qrImage");
        const link=await p.evaluate(()=>{
            const c=$("qrImage"),pixels=c.getContext("2d").getImageData(0,0,c.width,c.height);
            return jsQR(pixels.data,c.width,c.height)?.data;
        });
        assert.equal(link,await p.evaluate(()=>presentation.viewURL().href));
        assert(!link.includes("Sample")&&!link.includes("notes"));
        await p.click("#qrClose");
        await p.goto("about:blank");await visit(link);
        assert(await p.isHidden("#panel"));
        assert.deepEqual(await finishes(),changed);
        assert.equal(await p.inputValue("#shots"),"1");
        await p.setViewportSize({width:375,height:812});
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        await p.click("#present");await p.click("#more");await p.click("#resetFinishes");
        assert.deepEqual(await finishes(),source);
        assert.deepEqual(errors,[]);
        console.log("PASS • level verticals and clip depth, adaptive exposure, retained finishes, branding, decoded QR and mobile return");
    }finally{await p.close();}
};
