/* Run against a generated garden/ folder served over HTTP, or the published demo. */
const {chromium}=require("playwright-core");
const assert=require("node:assert/strict");

async function check(){
    const url=process.argv[2];
    if(!url)throw Error("Pass the garden demo URL including its trailing slash.");
    const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||
        "C:/Program Files/Google/Chrome/Application/chrome.exe",args:["--enable-unsafe-swiftshader"]});
    try{
        for(const width of [1360,390]){
            const mobile=width===390,errors=[];
            const page=await browser.newPage({viewport:{width,height:mobile?844:900},isMobile:mobile,hasTouch:mobile});
            page.setDefaultTimeout(45000);
            page.on("pageerror",e=>errors.push(e.message));
            page.on("console",m=>{
                if(m.text().includes("GL_INVALID_OPERATION")&&errors.length<3)errors.push(m.text());
            });
            page.on("response",r=>{if(r.status()>=400)errors.push(r.url());});
            await page.goto(url);
            await page.waitForFunction(()=>typeof current!=="undefined"&&current&&!busy&&scene.isReady(),null,{timeout:90000});
            assert.deepEqual(await page.evaluate(()=>[current.title,current.processing.assets.replaced,
                current.processing.assets.placed,current.audit.changes.length,$("shots").options.length,
                document.body.scrollWidth]),["Garden study",6,8,14,6,width]);
            if(mobile)await page.tap("#more");
            await page.click("#compareRevs");
            await page.waitForSelector("#revisionBar");
            for(const id of ["priorView","deltaView","latestView"]){
                await page.click("#"+id);
                await page.waitForFunction(id=>$(id).getAttribute("aria-pressed")==="true"&&scene.isReady(),id);
            }
            await page.click("#reviewDone");
            await page.selectOption("#shots","1");
            await page.waitForFunction(()=>!audit.running()&&$("shots").value==="1"&&scene.isReady());
            assert.deepEqual(errors,[]);
            console.log("PASS • garden asset counts, comparison, shadow transition and camera at",width);
            await page.close();
        }
    }finally{await browser.close();}
}
check().catch(e=>{console.error(e);process.exitCode=1;});
