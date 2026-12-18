// Pass the built tour URL. All changes happen in a temporary browser context.
const {chromium}=require("playwright-core"),assert=require("node:assert/strict");
const fs=require("node:fs/promises"),path=require("node:path"),os=require("node:os"),{pathToFileURL}=require("node:url");
(async()=>{
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),"maxlink-board-"));
 const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]});
 try{
 const ctx=await browser.newContext({viewport:{width:1340,height:850},hasTouch:true,reducedMotion:"reduce"});
 const errors=[];
 const setup=p=>{
    p.setDefaultTimeout(20000);
    p.on("pageerror",e=>{console.log(e.message);errors.push(e.message);});
    p.on("dialog",d=>d.accept());
    p.on("console",m=>{if(m.type()==="error")console.log(m.text().slice(0,140));});
 };
 const p=await ctx.newPage();setup(p);
 const shot=async (pg,tag)=>{
    if(process.env.BOARD_SHOTS)await pg.screenshot({path:process.env.BOARD_SHOTS+tag+".jpg",quality:90});
 };
 async function saveFile(pg,btn,name){
    const file=path.join(temp,name);
    const [d]=await Promise.all([pg.waitForEvent("download"),pg.click("#"+btn)]);
    await d.saveAs(file);return file;
 }
 const open=async()=>{
    await p.click("#designTool");
    await p.waitForSelector("#dbName,.dbLoading+button",{timeout:90000});
    if(!await p.isVisible("#dbName"))throw Error(await p.innerText("#designBoard"));
 };
 const click=id=>p.click("#"+id);
 async function save(name){
    await p.fill("#dbName",name);await click("dbSave");
    await p.waitForSelector("#dbSend");return p.inputValue("#dbAfter");
 }
 await p.goto(process.argv[2]+"#view=2&contact=0&room=0&cast=0&render=review");
 await p.waitForFunction(()=>typeof current!=="undefined"&&current&&!busy&&scene.isReady(),null,{timeout:150000});
 await p.evaluate(()=>$("firm").value="PRIVATE-MAXLINK-TEST");
 await open();await shot(p,"before");
 const a=await save("Daylight");await click("dbDone");
 await p.selectOption("#lightPreset","evening");
 await p.selectOption("#shots","3");
 await open();assert(await p.isVisible("#dbAlign"));
 await click("dbAlign");await p.waitForSelector("#dbName",{timeout:90000});
 await p.waitForSelector("#dbAlign",{state:"hidden"});
 const b=await save("Evening lighting");
 assert.notEqual(a,b);assert.equal(await p.inputValue("#dbBefore"),a);
 const images=await p.locator(".dbFrame img:not(.dbOverlay)").evaluateAll(nodes=>nodes.map(n=>n.src.length));
 assert.equal(images.length,2);assert(images.every(n=>n>5000));assert.notEqual(images[0],images[1]);
 console.log("PASS · two saved options",images);
 await shot(p,"compare");
 await p.getByText("Enlarge",{exact:true}).click();assert(await p.isHidden("#dbAfter"));
 await p.getByText("Show panel",{exact:true}).click();
 await p.getByText("Wipe",{exact:true}).click();
 await p.locator("#designBoard input[type=range]").press("ArrowRight");
 assert.equal(await p.locator("#designBoard input[type=range]").inputValue(),"51");
 await p.locator("#designBoard input[type=range]").blur();await shot(p,"wipe");
 await click("dbSwap");assert.equal(await p.inputValue("#dbAfter"),a);await click("dbSwap");
 const archive=await saveFile(p,"dbBackup","options.json");
 const stored=JSON.parse(await fs.readFile(archive,"utf8"));
 assert.equal(stored.options.length,2);assert(stored.options.every(o=>o.config.notes===null));
 if(process.env.BOARD_SHOTS){
    for(const option of stored.options)option.config.settings.firm="";
    await fs.writeFile(process.env.BOARD_SHOTS+"sample.designs.json",JSON.stringify(stored));
 }
 const file=await saveFile(p,"dbSend","sheet.html");
 if(process.env.BOARD_SHOTS)await fs.copyFile(file,process.env.BOARD_SHOTS+"sample.html");
 const html=await fs.readFile(file,"utf8");
 assert(!html.includes("PRIVATE-MAXLINK-TEST")&&!html.includes("scene.glb")&&!html.includes("maxlink:workspace"));
 const client=await ctx.newPage();setup(client);
 const requests=[];client.on("request",r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});
 await client.goto(pathToFileURL(file).href);
 await client.fill("#dbWho","Design team");await client.click("#dbPin");
 await client.locator(".dbPicture:visible").click();
 await client.fill("#dbText","Can we soften the light over the mantel?");
 await client.click("#dbPost");await client.getByText("Reply",{exact:true}).click();
 await client.fill("#dbText","Keep the warm tone.");await client.click("#dbPost");
 await client.selectOption("#dbAction","approved");await client.click("#dbPost");
 await client.waitForSelector(".dbEntry:nth-child(3)");
 await shot(client,"client");
 for(const width of [820,390,320]){
    await client.setViewportSize({width,height:844});
    await client.evaluate(()=>document.getElementById("designBoard").scrollTop=0);
    assert(await client.evaluate(()=>document.getElementById("designBoard").scrollWidth<=innerWidth+1));
    await shot(client,"client"+width);
 }
 const response=await saveFile(client,"dbFeedback","comments.json");
 assert.deepEqual(requests,[]);
 const result=JSON.parse(await fs.readFile(response,"utf8"));
 assert(result.items[0].point);assert.equal(result.items[1].parent,result.items[0].id);
 assert.equal(result.items[2].kind,"approved");
 console.log("PASS · offline client, pin, reply, approval and private data exclusion");
 await client.close();
 await click("dbDelete");await p.waitForSelector("#dbName");
 await p.setInputFiles("#dbArchive",archive);
 await p.waitForFunction(()=>$("dbNotice").textContent.startsWith("Restored 1"));
 assert.equal(await p.inputValue("#dbAfter"),b);
 await click("dbSwap");await p.setInputFiles("#dbFile",response);
 await p.waitForFunction(()=>$("dbNotice").textContent.includes("belongs"));
 await click("dbSwap");await p.setInputFiles("#dbFile",response);
 await p.waitForFunction(()=>$("dbNotice").textContent.startsWith("Imported 3"));
 await p.setInputFiles("#dbFile",response);await p.waitForFunction(()=>$("dbNotice").textContent.startsWith("Imported 0"));
 const conflict=structuredClone(result);
 conflict.items[2].kind="withdrawn";
 await p.setInputFiles("#dbFile",{name:"conflict.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(conflict))});
 await p.waitForFunction(()=>$("dbNotice").textContent.startsWith("Conflicting feedback"));
 await click("dbClient");assert.match(await p.innerText("#dbDecision"),/Approved/);
 await p.fill("#dbWho","Studio");await p.selectOption("#dbAction","changes");
 await p.fill("#dbText","Test a dimmer fixture.");await click("dbPost");
 await p.waitForSelector(".dbEntry:nth-child(4)");await click("dbReturn");await click("dbDone");
 await p.reload();await p.waitForFunction(()=>typeof current!=="undefined"&&current&&!busy&&scene.isReady(),null,{timeout:150000});
 await open();await p.selectOption("#dbBefore",a);await p.selectOption("#dbAfter",b);await click("dbClient");
 assert.equal(await p.locator(".dbEntry").count(),4);await click("dbReturn");
 await p.selectOption("#dbAfter",a);await click("dbLoad");
 await p.waitForFunction(()=>$("workspaceFeedback").textContent.startsWith("Loaded"));
 assert.equal(await p.inputValue("#lightPreset"),"day");
 await click("workspaceClose");await p.setViewportSize({width:390,height:844});
 await shot(p,"toolbar390");await open();await shot(p,"studio390");
 await p.setViewportSize({width:320,height:666});await shot(p,"studio320");
 assert(await p.evaluate(()=>$("designBoard").scrollWidth<innerWidth+1));
 assert.deepEqual(errors,[]);console.log("PASS · wrong option rejected, duplicate import ignored, feedback persisted and before restored");
 }finally{await browser.close();await fs.rm(temp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
