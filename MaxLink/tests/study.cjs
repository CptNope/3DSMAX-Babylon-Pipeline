const assert=require("node:assert/strict"),fs=require("node:fs");
module.exports=async function studyTest(browser,url){
    const p=await browser.newPage({viewport:{width:1280,height:820}});
    p.setDefaultNavigationTimeout(150000);p.setDefaultTimeout(15000);
    const errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    p.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,140));});
    const time=t=>p.evaluate(t=>{$("time").value=t;$("time").dispatchEvent(new Event("input"));},t);
    const download=async id=>{
        const event=p.waitForEvent("download");await p.click(id);
        return JSON.parse(fs.readFileSync(await (await event).path()));
    };
    const options=()=>p.evaluate(()=>["A","B"].map(id=>
        active.meshes.filter(m=>m.name.startsWith("Scheme_"+id+"_")&&m.isEnabled()).length));
    try{
        await p.goto(url);
        await p.waitForFunction(()=>current&&!busy);
        assert.deepEqual(await options(),[18,0]);
        const dir=()=>p.evaluate(()=>sun.direction.asArray());
        const initial=await dir();
        const originalColor=await p.evaluate(()=>sun.diffuse.asArray());
        await p.selectOption("#lightPreset","golden");
        const golden=await dir();
        assert.ok(golden[1]>initial[1]);
        assert.ok(await p.evaluate(()=>sun.diffuse.b<.5&&presentation.viewURL().hash.includes("light=golden")));
        await p.click("#daylight");
        assert.ok(await p.isDisabled("#lightPreset"));
        assert.deepEqual(await p.evaluate(()=>sun.diffuse.asArray()),originalColor);
        await p.click("#sunOff");
        assert.deepEqual(await dir(),golden);
        await p.selectOption("#lightPreset","cloud");
        assert.ok(await p.evaluate(()=>sun.intensity<Number($("sun").value)*.25));
        await p.selectOption("#lightPreset","evening");
        assert.ok(await p.evaluate(()=>sun.intensity<Number($("sun").value)*.1&&presentation.viewURL().hash.includes("light=evening")));
        assert.equal((await download("#downloadReview")).light,"evening");
        await p.selectOption("#lightPreset","day");
        assert.deepEqual(await dir(),initial);
        assert.deepEqual(await p.evaluate(()=>sun.diffuse.asArray()),originalColor);
        await p.click("#daylight");await time(540);
        assert((await dir())[0]<0);
        await time(1050);assert((await dir())[0]>0);
        await time(0);assert.equal(await p.evaluate(()=>sun.intensity),0);
        await p.click("#sunPlay");await p.waitForFunction(()=>$("time").value>0);
        await p.click("#sunPlay");await time(777);
        await p.click("#sunSite");await p.fill("#north","90");
        await p.click("#siteForm .primary");
        assert((await dir())[0]>.2);
        const eye=await p.evaluate(()=>scene.activeCamera.position.asArray());
        await p.selectOption("#scheme","B");
        assert.deepEqual(await options(),[0,12]);
        assert.deepEqual(await p.evaluate(()=>scene.activeCamera.position.asArray()),eye);
        assert(await p.evaluate(()=>!!shadows&&!shadows.getShadowMap().renderList.some(m=>!m.isEnabled())));
        await p.click("#sunOff");assert.deepEqual(await dir(),initial);
        const material=()=>p.evaluate(()=>{
            const m=active.materials.find(m=>m.name==="oak");
            return [m.albedoTexture?.name||"",m.roughness,m.metallic,m.albedoColor.asArray()];
        });
        const source=await material();
        for(const id of [5,6,7]){
            await p.selectOption("#texture",String(id));
            assert.equal((await material())[0],"Study "+id);
            await p.click("#compare");assert.deepEqual(await material(),source);
            await p.click("#compare");
        }
        await p.click("#pinMode");
        const box=await p.locator("#view").boundingBox();
        await p.mouse.click(box.x+box.width*.5,box.y+box.height*.5);
        await p.fill("#pinText","Check sightline <main>");await p.click("#pinForm .primary");
        await p.waitForSelector("#markers button");
        await p.click("#pinList summary");
        const file=await download("#savePins");
        assert.equal(file.notes[0].scheme,"B");
        assert.equal(file.notes[0].text,"Check sightline <main>");
        const review=await download("#downloadReview");
        assert.equal(review.light,"day");
        assert.equal(review.scheme,"B");assert.equal(review.shade,7);
        assert(!JSON.stringify(review).includes("sightline"));
        if(await p.evaluate(()=>current.static)){
            await p.context().grantPermissions(["clipboard-write","clipboard-read"]);
            await p.click("#share");
            const link=await p.evaluate(()=>navigator.clipboard.readText());
            assert(link.includes("scheme=B")&&link.includes("finish=7")&&!link.includes("sightline"));
            await p.goto("about:blank");await p.goto(link);await p.waitForFunction(()=>current&&!busy);
            assert.deepEqual(await options(),[0,12]);assert.equal((await material())[0],"Study 7");
        }else{
            await p.reload();await p.waitForFunction(()=>current&&!busy);
        }
        assert.equal(await p.innerText("#pinCount"),"1");
        await p.selectOption("#scheme","A");assert.equal(await p.locator("#markers button").count(),0);
        await p.click("#pinList summary");await p.click("#pinRows button");
        assert.deepEqual(await options(),[0,12]);
        p.once("dialog",d=>d.accept());await p.click("#pinDelete");
        assert.equal(await p.innerText("#pinCount"),"0");
        const upload=data=>p.setInputFiles("#pinFile",{name:"notes.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(data))});
        await upload({...file,hash:"other"});
        await p.waitForFunction(()=>$("pinStatus").textContent.includes("revision"));
        assert.equal(await p.innerText("#pinCount"),"0");
        await upload(file);await p.waitForSelector("#markers button");
        await upload(file);await p.waitForFunction(()=>$("pinStatus").textContent.includes("No new"));
        assert.equal(await p.innerText("#pinCount"),"1");
        assert.equal(await p.locator("#pinRows main").count(),0);
        await p.setViewportSize({width:360,height:780});
        await p.click("#more");await p.click("#daylight");await p.click("#sunSite");
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        await p.click("#siteCancel");await p.click("#vr");
        assert(await p.isHidden("#sunBar"));await p.click("#dismiss");
        assert.deepEqual(errors,[]);
        console.log("PASS • sun path, site settings, alternative visibility, shadow casters, textures, private notes and review data");
    }finally{await p.close();}
};
