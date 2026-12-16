/* Exercise the live bridge with a digest-matched synthetic Max export. */
const assert=require("node:assert/strict");
const {execFileSync}=require("node:child_process");
module.exports=async function syncTest(browser,url,dir,python){
    const page=await browser.newPage({viewport:{width:1260,height:820}});
    const errors=[],downloads=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.on("request",r=>{if(r.url().endsWith(".glb"))downloads.push(r.url());});
    page.setDefaultTimeout(30000);
    const send=async(project,name,red)=>{
        execFileSync(python,["-B","-c",`
import bridge,example,hashlib,json,struct,sys
from pathlib import Path
project,name,red=sys.argv[1:]
dest=Path("incoming/MaxLink.glb")
temp=Path("state/pending.bin")
example.make(temp)
raw=temp.read_bytes()
size=struct.unpack_from("<I",raw,12)[0]
doc=json.loads(raw[20:20+size])
mat=doc["materials"][0]
mat["name"]=name
doc["extensionsUsed"]=["KHR_materials_clearcoat","KHR_materials_ior"]
mat["extensions"]={"KHR_materials_clearcoat":{"clearcoatFactor":.8},"KHR_materials_ior":{"ior":1.47}}
mat["pbrMetallicRoughness"].update(baseColorFactor=[float(red),.4,.3,1],roughnessFactor=.53,metallicFactor=.15)
payload=json.dumps(doc).encode()
payload+=b" "*(-len(payload)%4)
data=raw[:8]+struct.pack("<II",len(raw)+len(payload)-size,len(payload))+raw[16:20]+payload+raw[20+size:]
bridge.put_json(dest.with_suffix(".json"),dict(sha256=hashlib.sha256(data).hexdigest(),title="Home",
    project=project,scope="Scene",origin="3ds Max",objects={"Plinth 0":{"handle":"137"}}))
temp.write_bytes(data)
temp.replace(dest)
`,project,name,String(red)],{cwd:dir});
        await page.waitForFunction(([project,name,red])=>!busy&&current?.project===project&&
            current.finishBindings[name]&&(red!==.7||current.surfacePatch?.materials[name]?.[0]===red),[project,name,red]);
    };
    try{
        await page.goto(url);
        await page.waitForFunction(()=>current&&!busy);
        await send("source-a","Limestone",.2);
        await page.selectOption("#material","Limestone");
        await page.check("#retain");
        await page.click("[aria-label=Walnut]");
        await page.click("#saveView");
        await page.fill("#viewName","Entry detail");
        await page.click("#confirmView");
        await page.evaluate(()=>{
            window.lastContainer=active;
            $("sun").value="2.35";$("sun").dispatchEvent(new Event("input"));
        });
        const count=downloads.length;
        await send("source-a","Limestone",.7);
        assert.equal(downloads.length,count);
        assert(await page.evaluate(()=>active===window.lastContainer));
        assert.equal(await page.innerText("#finishName"),"Walnut");
        await page.click("#compare");
        const source=await page.evaluate(()=>{
            const m=active.materials.find(m=>m.name==="Limestone");
            return [...m.albedoColor.asArray(),m.metallic,m.roughness,m.clearCoat.intensity,m.indexOfRefraction];
        });
        assert.deepEqual(source,[.7,.4,.3,.15,.53,.8,1.47]);
        await page.click("#compare");
        await send("source-a","Marble",.6);
        assert.equal(await page.inputValue("#material"),"Marble");
        assert.equal(await page.innerText("#finishName"),"Walnut");
        await send("source-b","Marble",.3);
        assert.equal(await page.isChecked("#retain"),false);
        assert.equal(await page.evaluate(()=>sun.intensity),1.55);
        assert(!/Entry detail/.test(await page.innerText("#shots")));
        await send("source-a","Ivory",.5);
        await page.reload();
        await page.waitForFunction(()=>current?.project==="source-a"&&!busy);
        assert.equal(await page.inputValue("#material"),"Ivory");
        assert.equal(await page.innerText("#finishName"),"Walnut");
        assert.equal(await page.evaluate(()=>sun.intensity),2.35);
        assert.match(await page.innerText("#shots"),/Entry detail/);
        assert.deepEqual(errors,[]);
        console.log("PASS • PBR patch, material rename, project isolation, camera and lighting recall");
    }finally{await page.close();}
};
