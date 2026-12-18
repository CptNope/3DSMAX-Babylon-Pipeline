/* Exercise the live bridge with a digest-matched synthetic Max export. */
const assert=require("node:assert/strict");
const {execFileSync}=require("node:child_process");
module.exports=async function syncTest(browser,url,dir,python){
    const page=await browser.newPage({viewport:{width:1260,height:820}});
    const errors=[],downloads=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.on("request",r=>{if(r.url().endsWith(".glb"))downloads.push(r.url());});
    page.setDefaultTimeout(30000);
    page.on("console",m=>{if(m.text().includes("geometry update failed"))console.log(m.text());});
    const send=async(project,name,red,edit=0,beforeRefresh)=>{
        const hash=execFileSync(python,["-B","-c",`
import bridge,example,hashlib,json,struct,sys
from pathlib import Path
project,name,red,edit=sys.argv[1:]
dest=Path("incoming/MaxLink.glb")
temp=Path("state/pending.bin")
example.make(temp)
raw=temp.read_bytes()
size=struct.unpack_from("<I",raw,12)[0]
doc=json.loads(raw[20:20+size])
binary=bytearray(raw[28+size:])
if int(edit):
    # Repack the shared plinth mesh and add a triangle. Other meshes retain
    # their original accessors, materials and GPU buffers.
    p=doc["meshes"][0]["primitives"][0]
    for key,index in list(p["attributes"].items()):
        a=doc["accessors"][index]
        view=doc["bufferViews"][a["bufferView"]]
        lo=view["byteOffset"]
        values=binary[lo:lo+view["byteLength"]]
        values+=values[:3*len(values)//a["count"]]
        if key=="POSITION":
            struct.pack_into("<f",values,0,-float(edit))
        doc["bufferViews"].append(dict(view,byteOffset=len(binary),byteLength=len(values)))
        binary+=values
        p["attributes"][key]=len(doc["accessors"])
        doc["accessors"].append(dict(a,count=a["count"]+3,bufferView=len(doc["bufferViews"])-1))
        if key=="POSITION":doc["accessors"][-1]["min"]=[-float(edit),-.5,-.5]
    doc["buffers"][0]["byteLength"]=len(binary)
mat=doc["materials"][0]
mat["name"]=name
doc["extensionsUsed"]=["KHR_materials_clearcoat","KHR_materials_ior"]
mat["extensions"]={"KHR_materials_clearcoat":{"clearcoatFactor":.8},"KHR_materials_ior":{"ior":1.47}}
mat["pbrMetallicRoughness"].update(baseColorFactor=[float(red),.4,.3,1],roughnessFactor=.53,metallicFactor=.15)
payload=json.dumps(doc).encode()
payload+=b" "*(-len(payload)%4)
data=raw[:8]+struct.pack("<II",28+len(binary)+len(payload),len(payload))+raw[16:20]+payload+struct.pack("<I",len(binary))+raw[24+size:28+size]+binary
bridge.put_json(dest.with_suffix(".json"),dict(sha256=hashlib.sha256(data).hexdigest(),title="Home",
    project=project,scope="Scene",origin="3ds Max",objects={"Plinth 0":{"handle":"137"}}))
temp.write_bytes(data)
temp.replace(dest)
print(hashlib.sha256(data).hexdigest())
`,project,name,String(red),String(edit)],{cwd:dir,encoding:"utf8"}).trim();
        if(beforeRefresh)await beforeRefresh();
        await page.waitForFunction(([project,hash])=>!busy&&current?.project===project&&
            current.hash===hash,[project,hash]);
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
        await page.evaluate(()=>reviewTools.restore({
            lights:[{xyz:[0,2,0],k:3400,power:90,radius:8,on:true,type:"spot",beam:35,tilt:0,pan:0,soft:15}],
            dimensions:[],zone:""
        }));
        await page.click("#planTool");await page.click("#measureTool");
        const box=await page.locator("#view").boundingBox();
        await page.mouse.click(box.x+box.width*.43,box.y+box.height*.6);
        await send("source-a","Limestone",.7,0,async()=>{
            await page.waitForFunction(()=>$("sync").textContent.includes("Finish measurement"));
            assert(await page.evaluate(()=>inspection.hasDraft()));
            await page.mouse.click(box.x+box.width*.62,box.y+box.height*.6);
            await page.click("#keepMeasure");
        });
        const reviewState=()=>page.evaluate(()=>reviewTools.snapshot());
        assert.equal((await reviewState()).lights[0].beam,35);
        assert.equal((await reviewState()).dimensions.length,1);
        assert(await page.isVisible("#reviewChanged"));
        await page.click("#reviewChecked");assert(await page.isHidden("#reviewChanged"));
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
        assert.equal((await reviewState()).dimensions.length,1);
        assert.equal(await page.evaluate(()=>scene.lights.filter(l=>l instanceof B.SpotLight).length),1);
        assert.equal(await page.innerText("#finishName"),"Walnut");
        await send("source-b","Marble",.3);
        assert.deepEqual(await reviewState(),{lights:[],zone:"",dimensions:[]});
        assert(await page.isHidden("#reviewChanged"));
        console.log("PASS • draft measurement blocks sync until kept, same-project review edits retained, other projects isolated");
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
        // A browser-only rule survives both a geometry update and fallback.
        await page.click("#assetToggle");
        await page.click("#replaceMode");
        await page.click('[data-preset="bench"]');
        await page.fill("#assetPrefix","Table");
        await page.click("#applyRule");
        const tableReplaced=()=>page.evaluate(()=>scene.meshes.filter(m=>m.name==="Layout / Table*").length===1&&
            !active.meshes.find(m=>m.name.startsWith("Table ")).isVisible);
        assert(await tableReplaced());
        await page.click("#assetDone");
        await page.evaluate(()=>{
            const find=name=>active.meshes.find(m=>m.name.startsWith(name));
            const main=find("Plinth");
            window.tracked={container:active,main,material:main.material,other:find("Pool").geometry,
                first:main.geometry,geometries:active.geometries.length};
            orbit.alpha=2.15;
        });
        for(const edit of [1,2]){
            const start=downloads.length;
            await send("source-a","Ivory",.3+edit/10,edit);
            const status=await page.innerText("#revision");
            assert.match(status,/Geometry updated/);
            assert(await tableReplaced());
            assert.equal(downloads.length,start+1);
            assert.match(downloads.at(-1),/\.mesh\.glb$/);
            const stats=await page.evaluate(()=>{
                const {container,main,material,other,first,geometries}=window.tracked;
                const floor=active.meshes.find(m=>m.name.startsWith("Floor pavilion"));
                const pool=active.meshes.find(m=>m.name.startsWith("Pool"));
                return [container===active,main.material===material,other===pool.geometry,
                    main.geometry!==first,active.geometries.length===geometries,
                    main.getTotalVertices(),main.getVerticesData("position")[0],main.checkCollisions,
                    floor.getBoundingInfo().boundingBox.minimum.x,orbit.alpha,
                    current.meshPatch.bytes<current.info.bytes,main.subMeshes.length];
            });
            assert.deepEqual(stats,[true,true,true,true,true,39,-edit,true,-edit,2.15,true,1]);
            assert.equal(await page.innerText("#finishName"),"Walnut");
        }
        // A stale or damaged packet must never partially update the active model.
        await page.route("**/*.mesh.glb",route=>route.fulfill({body:"truncated"}));
        await send("source-a","Ivory",.5,3);
        assert(await tableReplaced());
        assert(await page.evaluate(()=>active!==window.tracked.container&&
            active.meshes.find(m=>m.name==="Plinth 0").getVerticesData("position")[0]===-3));
        assert.equal(await page.innerText("#finishName"),"Walnut");
        console.log("PASS • shared geometry, changed topology, retained meshes and corrupt packet fallback");
        assert.deepEqual(errors,[]);
        console.log("PASS • PBR patch, material rename, project isolation, camera and lighting recall");
    }finally{await page.close();}
};
