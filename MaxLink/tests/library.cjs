/* Exercise the live asset editor on a generated garden snapshot. */
const {chromium}=require("playwright-core");
const assert=require("node:assert/strict");
const fs=require("node:fs");

async function check(){
    const url=process.argv[2];
    if(!url)throw Error("Pass the garden demo URL including its trailing slash.");
    const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||
        "C:/Program Files/Google/Chrome/Application/chrome.exe",args:["--enable-unsafe-swiftshader"]});
    try{
        for(const width of [1360,390]){
            const mobile=width===390,errors=[];
            const p=await browser.newPage({viewport:{width,height:mobile?844:900},isMobile:mobile,hasTouch:mobile});
            p.setDefaultTimeout(35000);
            p.on("pageerror",e=>errors.push(e.message));
            p.on("console",m=>{if(m.text().includes("GL_INVALID_OPERATION")&&errors.length<3)errors.push(m.text());});
            p.on("response",r=>{if(r.status()>=400)errors.push(r.url());});
            await p.goto(url+"#assets=1");
            const ready=()=>p.waitForFunction(()=>typeof current!=="undefined"&&current&&!busy&&
                $("stock").children.length===14&&scene.isReady(),null,{timeout:90000});
            await ready();
            const editor=()=>p.evaluate(()=>scene.meshes.filter(m=>m.name.startsWith("Layout / ")).length);
            const tap=async selector=>mobile?p.tap(selector):p.click(selector);
            const floor=async()=>p.evaluate(()=>{
                const box=canvas.getBoundingClientRect();
                for(let y=.44;y<.92;y+=.012)for(let x=.21;x<.82;x+=.025){
                    // Choose a patch of floor away from edges. Native drops round to whole pixels.
                    const px=Math.round(x*box.width),py=Math.round(y*box.height);
                    if([[0,0],[-2,-2],[2,-2],[-2,2],[2,2]].every(([dx,dy])=>{
                        const hit=scene.pick(px+dx,py+dy,m=>m.isVisible&&m.isEnabled()&&m.isPickable&&active.meshes.includes(m));
                        return hit?.getNormal(true)?.y>.8&&hit.pickedMesh.name.startsWith("Floor");
                    }))return {x:px,y:py};
                }
            });
            const pos=await floor();
            assert(pos,"Expected a visible floor");
            const tile='[data-preset="shrub"]';
            if(mobile){
                await tap(tile);await p.locator("#view").tap({position:pos});
            }else await p.locator(tile).dragTo(p.locator("#view"),{targetPosition:pos});
            assert.equal(await editor(),1);
            for(const [id,value] of [["assetYaw",45],["assetScale",1.5]]){
                await p.locator("#"+id).evaluate((el,v)=>{
                    el.value=String(v);el.dispatchEvent(new Event("input"));el.dispatchEvent(new Event("change"));
                },value);
            }
            const result=await p.evaluate(()=>{
                const m=scene.meshes.find(m=>m.name.startsWith("Layout / "));
                return [m.scaling.y,m.rotation.y];
            });
            assert.deepEqual(result,[1.5,Math.PI/4]);
            await tap("#replaceMode");await tap('[data-preset="bench"]');
            await p.fill("#assetPrefix","Chair");await tap("#applyRule");
            assert.equal(await editor(),3);
            const download=p.waitForEvent("download");
            await tap("#exportLayout");
            const file=await download;
            const data=JSON.parse(fs.readFileSync(await file.path()));
            assert.equal(file.suggestedFilename(),"planting.json");
            assert.deepEqual(data.substitutions,[{prefix:"Chair",preset:"bench",scale:1,yaw:0}]);
            assert.equal(data.rules[0].scale,1.5);
            assert.equal(data.rules[0].yaw,45);
            await p.reload();await ready();
            assert.equal(await editor(),3);
            await tap("#clearLayout");assert.equal(await editor(),0);
            await tap("#assetUndo");assert.equal(await editor(),3);
            await tap("#clearLayout");
            await p.setInputFiles("#assetFile",{name:"layout.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(data))});
            await p.waitForFunction(()=>scene.meshes.some(m=>m.name.startsWith("Layout / ")));
            assert.equal(await editor(),3);
            await tap("#assetDone");
            if(mobile)await tap("#more");
            await tap("#compareRevs");await p.waitForSelector("#revisionBar");
            assert.equal(await editor(),0);
            await tap("#reviewDone");assert.equal(await editor(),3);
            await tap("#assetToggle");
            await tap("#clearLayout");
            await tap("#placeMode");
            await p.selectOption("#stockCategory","Decor");
            assert.equal(await p.locator("#stock button:visible").count(),4);
            await p.fill("#stockSearch","terracotta");
            await tap("#stockReset");
            await p.fill("#stockSearch","POTTED");
            await tap('[data-preset="planter"]');
            const spot=await floor();
            if(mobile)await p.locator("#view").tap({position:spot});
            else await p.locator("#view").click({position:spot});
            await p.waitForFunction(()=>scene.meshes.some(m=>m.name.startsWith("Layout / Potted plant")&&
                m.getChildMeshes().length&&m.material.albedoTexture?.isReady()));
            await p.reload();await ready();
            await p.waitForFunction(()=>scene.meshes.some(m=>m.name.startsWith("Layout / Potted plant")));
            await tap("#materialMode");
            assert.equal(await p.locator("#stock button").count(),24);
            await p.selectOption("#surfaceTarget","oak");
            assert.equal(await p.textContent("#matchName"),"Natural oak");
            assert.equal(await p.textContent("#matchReason"),"V-Ray · High");
            assert.equal(await p.textContent("#finishName"),"Original");
            await tap("#matchTry");
            assert.equal(await p.textContent("#finishName"),"Natural oak");
            assert.match(await p.textContent("#scaleStatus"),/1\.83 × 1\.83 m/);
            await p.waitForFunction(()=>{
                const m=active.materials.find(m=>m.name==="oak");
                return Math.abs(m.albedoTexture.uScale-1/1.83)<.0001&&m.albedoTexture.uScale===m.bumpTexture.uScale;
            });
            await tap('[data-finish="9"]');
            await tap("#matchRemember");
            assert.equal(await p.textContent("#matchReason"),"Saved match");
            await tap("#surfaceReset");
            await p.reload();await ready();
            await tap("#materialMode");
            await p.selectOption("#surfaceTarget","oak");
            assert.equal(await p.textContent("#matchName"),"Smoked oak");
            assert.equal(await p.textContent("#finishName"),"Original");
            await tap("#matchRemember");
            assert.equal(await p.textContent("#matchName"),"Natural oak");
            await tap("#matchNext");
            assert.notEqual(await p.inputValue("#surfaceTarget"),"oak");
            await p.selectOption("#surfaceTarget","oak");
            await p.fill("#stockSearch","indigo linen");
            assert.equal(await p.locator("#stock button:visible").count(),1);
            await tap("#surfaceKeep");
            await tap('[data-finish="15"]');
            await p.waitForFunction(()=>{
                const m=active.materials.find(m=>m.name==="oak");
                return m.albedoTexture?.isReady()&&m.bumpTexture?.isReady()&&m.albedoTexture.url.endsWith("linen.jpg");
            });
            const link=await p.evaluate(()=>presentation.viewURL().href);
            assert.ok(link.includes("finish=15")&&link.includes("kept="));
            await tap("#surfaceReset");
            assert.equal(await p.textContent("#finishName"),"Original");
            await p.goto(url+"?catalog#assets=materials");
            await p.waitForSelector('[data-finish="8"]');
            await p.waitForFunction(()=>$("matchName").textContent==="Natural oak");
            assert.equal(await p.locator("#materialMode").getAttribute("aria-pressed"),"true");
            await p.goto(link);
            await p.waitForFunction(()=>$("finishName").textContent==="Indigo linen");
            assert.equal(await p.evaluate(()=>document.body.scrollWidth),width);
            assert.deepEqual(errors,[]);
            console.log("PASS • layout, automatic matches, filters, mapped finishes and share links at",width);
            await p.close();
        }
    }finally{await browser.close();}
}
check().catch(e=>{console.error(e);process.exitCode=1;});
