// Run against a hosted Blueprint tour. Check rendered pixels, not just the controls.
const {chromium}=require("playwright-core");
const assert=require("node:assert/strict");
const sharp=require("sharp");
(async()=>{
 const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]});
 try{
  for(const touch of [false,true]){
   const page=await browser.newPage({viewport:{width:touch?390:1280,height:810},hasTouch:touch,reducedMotion:"reduce"});
   const errors=[];
   page.setDefaultTimeout(120000);
   page.on("pageerror",e=>errors.push(e.message));
   page.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,180));});
   await page.goto(process.argv[2]+"#view=3&render=cinematic&bearing=70&elevation=24&room=0");
   async function ready(){
    await page.waitForFunction(()=>typeof current!=="undefined"&&current?.objects&&!busy&&scene.isReady());
    await page.evaluate(()=>new Promise(done=>{
     let frames=0;
     const obs=scene.onAfterRenderObservable.add(()=>{
      if(++frames===4){scene.onAfterRenderObservable.remove(obs);done(true);}
     });
    }));
   }
   await ready();
   if(touch){
    assert(await page.evaluate(()=>!renderTools.cinematic()&&!renderTools.liveSun()&&
     $("renderQuality").value==="review"&&$("beamPanel").hidden&&!scene.geometryBufferRenderer));
   }else{
    await page.waitForFunction(()=>renderTools.cinematic()&&scene.geometryBufferRenderer&&
      $("bakedLight").getAttribute("aria-pressed")==="true");
    assert(await page.evaluate(()=>{
     const config=scene.imageProcessingConfiguration,map=shadows.getShadowMap();
     return config.vignetteEnabled&&config.toneMappingType===1&&map.getSize().width===4096&&
        !map.renderList.some(m=>m.material?.metadata?.gltf?.extras?.maxLinkGlass)&&
        map.renderList.some(m=>m.name==="Shell roof")&&
        scene.getMeshByName("Soft floor contact").getTotalVertices()>600;
    }));
    await page.locator("#renderPanel summary").click();
    await page.click("#matchLens");await ready();
    if(process.env.TEST_SHOTS)await page.screenshot({path:process.env.TEST_SHOTS+"/cinematic-panel.jpg"});
    // Keep the camera fixed so the band of direct light moves over the table.
    const shot=async()=>{
     await ready();
     const data=await page.locator("#view").screenshot();
     return sharp(data).resize(256,160,{fit:"fill"}).greyscale().raw().toBuffer();
    };
    const a=await shot();
    await page.evaluate(()=>{
     $("bearing").value="225";$("elevation").value="32";
     $("bearing").dispatchEvent(new Event("input"));
    });
    const b=await shot();
    let diff=0;
    for(let y=87;y<112;y++)for(let x=105;x<178;x++){
     const k=y*256+x;
     if(a[k]-b[k]>14)diff++;
    }
    assert(diff>35,"Expected moving sunlight on the dining table. Changed pixels "+diff);
    const link=await page.evaluate(()=>presentation.viewURL().href);
    assert.match(link,/render=cinematic/);assert.match(link,/bearing=225/);assert.match(link,/elevation=32/);
    await page.selectOption("#lightPreset","evening");await ready();
    assert(await page.evaluate(()=>!renderTools.liveSun()));
    await page.selectOption("#lightPreset","day");
    await page.click("#useStudySun");await ready();
    assert(await page.evaluate(()=>{
     const sample=solarPosition(study.site(),+$("time").value);
     return renderTools.liveSun()&&V.Dot(V.FromArray(sample.direction),sun.direction)>.9998;
    }));
    await page.selectOption("#renderQuality","studio");await ready();
    assert(await page.evaluate(()=>renderTools.studio()&&!renderTools.cinematic()&&!scene.imageProcessingConfiguration.vignetteEnabled));
    await page.selectOption("#renderQuality","review");await ready();
    assert(await page.evaluate(()=>!renderTools.studio()&&!renderTools.liveSun()&&!scene.imageProcessingConfiguration.toneMappingEnabled));
    await page.goto(link);await ready();
    assert(await page.evaluate(()=>renderTools.cinematic()&&$("bearing").value==="225"&&$("elevation").value==="32"));
    console.log("PASS moving window light",diff,"pixels, contact patches, shadow casters, study direction and link");
   }
   assert.deepEqual(errors.slice(0,3),[]);
   await page.close();
   console.log("PASS",touch?"touch fallback":"Cinematic quality transitions");
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
