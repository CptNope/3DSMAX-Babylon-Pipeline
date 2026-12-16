/* Browser checks for the generated paired pavilion. Pass its root URL. */
const {chromium}=require("playwright-core");
const assert=require("node:assert/strict");
const path=require("node:path");

async function check(){
    const url=process.argv[2];
    if(!url)throw Error("Pass the generated demo URL, including its trailing slash.");
    const b=await chromium.launch({executablePath:process.env.CHROME_PATH||"C:/Program Files/Google/Chrome/Application/chrome.exe",
        args:["--enable-unsafe-swiftshader"]});
    try{
        const p=await b.newPage({viewport:{width:1280,height:820}});
        const errors=[];
        p.on("pageerror",e=>errors.push(e.message));
        p.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,160));});
        p.setDefaultTimeout(45000);p.setDefaultNavigationTimeout(130000);
        const shot=async name=>{
            if(process.argv[3])await p.screenshot({path:path.join(process.argv[3],name+".jpg"),quality:85});
        };
        const ready=async profile=>{
            await p.waitForFunction(profile=>typeof current!=="undefined"&&current?.device===profile&&!busy&&scene.isReady()
                &&$("geoPanel").open&&parseInt($("farCount").textContent)>0,profile);
            assert.equal(await p.evaluate(()=>floors.length),8);
            assert(await p.evaluate(()=>floors.every(m=>!(m.sourceMesh||m).getLODLevels().length)));
        };
        await p.goto(new URL("#performance=1",url).href);
        await ready("Desktop");
        const cost=()=>p.evaluate(()=>Number($("activeCost").textContent.replace(/\D/g,"")));
        const desktop=await cost();
        await shot("desktop");
        const tiny=()=>p.evaluate(()=>{
            const book=active.meshes.find(m=>m.name.startsWith("Detail_Book"));
            return book.getLOD(orbit)===null;
        });
        await p.evaluate(()=>{orbit.radius=170;});
        await p.waitForFunction(()=>orbit.globalPosition.length()>150);
        assert(await tiny());
        await p.uncheck("#adaptive");
        await p.waitForFunction(()=>active.meshes.find(m=>m.name.startsWith("Detail_Book")).getLODLevels().length===0);
        assert(!await tiny());
        await p.click("#reset");
        await p.waitForFunction(()=>orbit.globalPosition.length()<50);
        await p.waitForFunction(()=>$("farCount").textContent==="0 distant");
        await p.waitForFunction(()=>Number($("activeCost").textContent.replace(/\D/g,""))>30000);
        const full=await cost();
        assert(full>desktop);
        await p.check("#adaptive");
        await p.waitForFunction(()=>parseInt($("farCount").textContent)>0);
        await p.selectOption("#costOrder","objects");
        await p.locator("#costList button").first().click();
        await p.waitForFunction(()=>{
            const m=active.meshes.find(n=>n.name===$("geometryNote").textContent);
            return m&&m._internalAbstractMeshDataInfo._currentLOD.get(orbit)?.[0]===m;
        });
        await p.click("#reset");
        await p.click("#compareRevs");
        await p.waitForSelector("#revisionBar");
        assert(await p.evaluate(()=>active.meshes.every(m=>!(m.getLODLevels?.().length))));
        await p.click("#reviewDone");
        await p.waitForFunction(()=>active.meshes.some(m=>m.getLODLevels?.().length));
        await p.click("#otherDevice");
        await ready("Quest");
        const quest=await cost();
        assert(quest<full);
        assert(await p.evaluate(()=>current.processing.geometry.near<current.processing.geometry.original));
        await shot("quest");
        for(const [width,height] of [[820,920],[390,810]]){
            await p.setViewportSize({width,height});
            if(!await p.isVisible("#geoPanel"))await p.click("#more");
            assert(await p.isVisible("#adaptive"));
            assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&$("panel").scrollWidth<=$("panel").clientWidth+1));
            await shot(width+"px");
        }
        assert.deepEqual(errors,[]);
        console.log("PASS • full, adaptive desktop, adaptive Quest",full,desktop,quest,
            "• near detail, layer-safe floors, comparison restore and mobile layout");
    }finally{await b.close();}
}
check().catch(error=>{console.error(error);process.exitCode=1;});
