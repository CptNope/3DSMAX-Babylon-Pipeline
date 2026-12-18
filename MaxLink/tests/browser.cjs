/* End-to-end test with its own site, inbox, server and port. No active Max session needed. */
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {spawn,execFileSync}=require("node:child_process");
const assert=require("node:assert/strict");
const {chromium}=require("playwright-core");
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"maxlink-test-"));
const file=(name)=>path.join(dir,name);
const src=path.resolve(__dirname,"..");
for(const item of ["bridge.py","example.py","revisions.py","mesh_patch.py","site/asset-rules.js","site/objects.js","site/library.js","site/editor.js","site/workspace.js","site/alternatives.js","site/alternatives.css","site/drawings.css","site/drawings.js","site/index.html","site/viewer.js","site/immersive.js","site/presentation.js","site/inspection.js","site/review.js","site/study.js","site/pins.js","site/textures.js","site/visual.js","site/render.js","site/film.js","site/client.js","site/audit.js","site/geometry.js","site/style.css","site/vendor"])
  fs.cpSync(path.join(src,item),file(item),{recursive:true});
fs.copyFileSync(path.join(src,"site/projects.js"),file("site/projects.js"));
const py=process.env.PYTHON||"python";
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const server=spawn(py,["-B","-u","bridge.py","--no-browser","--port","0"],{cwd:dir});
let output="",browser;
server.stdout.on("data",b=>output+=b);server.stderr.on("data",b=>output+=b);
function send(shift){
  execFileSync(py,["-B","-c","from example import make;make('incoming/Room.glb',"+shift+")"],{cwd:dir});
}
async function run(){
  for(let i=0;i<100&&!output.includes("Watching");i++)await sleep(100);
  assert.match(output,/Watching/);
  const url=output.match(/http:\/\/127.0.0.1:\d+\//)[0];
  const sample=JSON.parse(fs.readFileSync(file("site/model.json")));
  const report=await require("gltf-validator").validateBytes(new Uint8Array(fs.readFileSync(file("site/"+sample.file))));
  assert.equal(report.issues.numErrors,0);
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH||"C:/Program Files/Google/Chrome/Application/chrome.exe",
    args:["--enable-unsafe-swiftshader"]});
  await require("./visual.cjs")(browser,url);
  await require("./study.cjs")(browser,url);
  await require("./inspection.cjs")(browser,url);
  await require("./presentation.cjs")(browser,url,dir,py);
  await require("./client.cjs")(browser,url,dir,py);
  const p=await browser.newPage({viewport:{width:1050,height:720}});
  const errors=[];p.on("pageerror",e=>errors.push(e.message));
  p.on("console",m=>{if(m.type()==="error")console.log(m.text().slice(0,220))});
  await p.goto(url);
  const rev=n=>p.waitForFunction(n=>current?.revision===n,n,{timeout:14000});
  await rev(1);
  await p.click("#projectSwitch");
  assert.equal(await p.locator("#projectMenu [aria-current]").getAttribute("data-project"),"live");
  assert.equal(await p.locator("#projectMenu a[href]").count(),5);
  assert.equal(await p.locator("#overviewLink").getAttribute("href"),
    await p.locator('[data-project="overview"]').getAttribute("href"));
  assert.match(await p.locator('[data-project="blueprint"]').getAttribute("href"),/\/blueprint\/tour\/$/);
  await p.keyboard.press("Escape");
  await p.selectOption("#scheme","B");
  await p.selectOption("#texture","6");
  await p.click("#walk");assert(await p.evaluate(()=>scene.activeCamera===walk));
  await p.click("#orbit");await p.click("#wire");assert(await p.evaluate(()=>scene.forceWireframe));
  await p.click("#follow");send(0);
  await sleep(3100);assert.equal(await p.evaluate(()=>current.revision),1);
  await p.click("#follow");await rev(2);
  assert(await p.isHidden("#compareRevs"));
  // The new project title resets the study. Same-title revisions preserve it.
  assert.equal(await p.inputValue("#scheme"),"A");
  assert.equal(await p.inputValue("#texture"),"");
  await p.selectOption("#scheme","B");
  await p.check("#retain");await p.selectOption("#material","cedar");
  await p.click("[aria-label='Walnut']");await p.selectOption("#material","oak");
  await p.selectOption("#texture","6");
  const readFinishes=()=>p.evaluate(()=>active.materials.filter(m=>["oak","cedar"].includes(m.name))
    .map(m=>[m.name,m.albedoColor.asArray(),m.albedoTexture?.name||""]));
  const kept=await readFinishes();
  await p.evaluate(()=>{orbit.alpha=2.45;window.originalContainer=active;});
  await p.click("#explodeTool");
  assert(await p.isVisible("#toolOptions"));
  send(.4);await rev(3);
  assert.deepEqual(await readFinishes(),kept);
  assert.equal(await p.inputValue("#scheme"),"B");
  assert.equal(await p.inputValue("#texture"),"6");
  assert(await p.isHidden("#toolOptions"));
  await p.click("#compareRevs");await p.waitForSelector("#revisionBar");
  assert.equal(await p.locator("#changeFocus option").count(),2);
  assert.match(await p.innerText("#changeFocus"),/Book.*moved/);
  await p.click("#priorView");await p.click("#latestView");await p.click("#reviewDone");
  assert(await p.evaluate(()=>!audit.running()&&!scene.meshes.some(m=>m.name.startsWith("Change "))));
  const [same,x,angle]=await p.evaluate(()=>[active===window.originalContainer,active.meshes.find(m=>m.name.startsWith("Book ")).position.x,orbit.alpha]);
  assert(same,"Transform update must reuse the same Babylon container");
  assert(Math.abs(x+1.18)<1e-5);assert.equal(angle,2.45);
  fs.writeFileSync(file("incoming/Room.glb"),"incomplete");
  await p.waitForFunction(()=>document.querySelector("#sync").textContent==="Check export");
  assert.equal(await p.evaluate(()=>current.revision),3);
  send(0);
  const room=file("incoming/Room.glb");
  const bytes=fs.readFileSync(room);
  bytes.write("Panel",bytes.indexOf("Crown"));fs.writeFileSync(room,bytes);
  await rev(4);
  assert.equal(await p.inputValue("#scheme"),"B");
  assert.equal(await p.inputValue("#texture"),"6");
  assert(await p.evaluate(()=>active!==window.originalContainer && orbit.alpha===2.45));
  assert.deepEqual(await readFinishes(),kept);
  await p.reload();await rev(4);
  assert.deepEqual(await readFinishes(),kept);
  assert.deepEqual(errors,[]);
  console.log("PASS • GLB validation, walk, wireframe, pause, folder sync, node patch, rejected input, full replacement and camera continuity");
  await p.close();
  await require("./live-editor.cjs")(browser,url,send);
  await require("./devices.cjs")(browser,url);
  await require("./sync.cjs")(browser,url,dir,py);
}
run().catch(e=>{console.error(e,output);process.exitCode=1}).finally(async()=>{
  await browser?.close();server.kill();await sleep(400);
  fs.rmSync(dir,{force:true,recursive:true,maxRetries:4});
});
