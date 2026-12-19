// Run against a hosted Blueprint tour. Check rendered pixels, not just the controls.
const {chromium}=require("playwright-core");
const assert=require("node:assert/strict");
const sharp=require("sharp");
(async()=>{
 const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]});
 try{
  for(const touch of [false,true]){
   const page=await browser.newPage({viewport:{width:touch?390:1280,height:810},hasTouch:touch,reducedMotion:"reduce"});
   const errors=[],jobs=[];
   page.on("request",r=>{if(/\/(transport\.js|fixtures\.json)$/.test(new URL(r.url()).pathname))jobs.push(r.url());});
   page.setDefaultTimeout(120000);
   page.on("pageerror",e=>errors.push(e.message));
   page.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,180));});
   await page.goto(process.argv[2]+"#view=3&render=cinematic&bearing=70&elevation=24&room=0");
   async function ready(){
    await page.waitForFunction(()=>typeof current!=="undefined"&&current?.objects&&!busy&&scene.isReady());
    await page.waitForFunction(()=>indirect.settled()&&optics.settled());
    await page.evaluate(()=>new Promise(done=>{
     let frames=0;
     const obs=scene.onAfterRenderObservable.add(()=>{
      if(++frames===4){scene.onAfterRenderObservable.remove(obs);done(true);}
     });
    }));
   }
   await ready();
   if(touch){
    assert.equal(jobs.length,0);
    assert(await page.evaluate(()=>$("bouncePanel").hidden&&!indirect.level()&&!optics.state().captures&&!optics.state().frames));
    assert(await page.evaluate(()=>!renderTools.cinematic()&&renderTools.liveSun()&&shadows.getShadowMap().getSize().width===1024&&
     $("renderQuality").value==="review"&&!$("beamPanel").hidden&&!scene.geometryBufferRenderer));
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
    assert(await page.evaluate(()=>indirect.level()===1&&!$("bouncePanel").hidden));
    const adjust=v=>page.evaluate(v=>{
     $("bounceLevel").value=v;$("bounceLevel").dispatchEvent(new Event("input"));
    },v);
    const energy=()=>page.evaluate(()=>{
     const pixels=indirect.texture().getContext().getImageData(0,0,96,1632).data;
     // Red energy around the bay, ignoring the second half of the atlas.
     let sum=0;
     for(let y=1;y<11;y++)for(let z=14;z<26;z++)for(let x=35;x<46;x++)
      sum+=pixels[4*(x+96*(z+68*y))]**2;
     return sum;
    });
    assert(await page.evaluate(()=>{
     const context=indirect.texture().getContext();
     if(context.canvas.width!==192)return false;
     const cuts=context.getImageData(144,0,48,1632).data;
     return [0,1,2].every(axis=>cuts.some((v,i)=>i%4===axis&&v<255));
    }),"The live atlas needs wall crossings on all three axes");
    const east=await energy();
    await adjust(0);
    const off=await shot();
    const lit=a.filter((pixel,i)=>pixel>off[i]+5).length;
    assert(lit>250,"Bounce should brighten the room, measured "+lit+" pixels");
    assert.match(await page.evaluate(()=>presentation.viewURL().href),/bounce=0/);
    await adjust(100);await ready();
    await page.evaluate(()=>{
     $("bearing").value="225";$("elevation").value="32";
     $("bearing").dispatchEvent(new Event("input"));
    });
    const b=await shot();
    const west=await energy();
    assert(east>west*1.1,"Expected east bay response "+east+" vs "+west);
    console.log("PASS indirect daylight",lit,"pixels, east/west bay energy ratio",(east/west).toFixed(2));
    let diff=0;
    for(let y=87;y<112;y++)for(let x=105;x<178;x++){
     const k=y*256+x;
     if(a[k]-b[k]>14)diff++;
    }
    assert(diff>35,"Expected moving sunlight on the dining table. Changed pixels "+diff);
    await adjust(115);await ready();
    const link=await page.evaluate(()=>presentation.viewURL().href);
    assert.match(link,/bounce=115/);assert.match(link,/render=cinematic/);assert.match(link,/bearing=225/);assert.match(link,/elevation=32/);
    await page.selectOption("#lightPreset","evening");await ready();
    assert(await page.evaluate(()=>!renderTools.liveSun()&&indirect.level()===1.15));
    assert.notEqual(await energy(),west);
    await page.selectOption("#lightPreset","day");
    await page.click("#useStudySun");await ready();
    assert(await page.evaluate(()=>{
     const sample=solarPosition(study.site(),+$("time").value);
     return renderTools.liveSun()&&V.Dot(V.FromArray(sample.direction),sun.direction)>.9998;
    }));
    await page.selectOption("#renderQuality","studio");await ready();
    assert(await page.evaluate(()=>!indirect.level()&&$("bouncePanel").hidden&&renderTools.studio()&&!renderTools.cinematic()&&!scene.imageProcessingConfiguration.vignetteEnabled));
    await page.selectOption("#renderQuality","review");await ready();
    assert(await page.evaluate(()=>!renderTools.studio()&&renderTools.liveSun()&&!scene.imageProcessingConfiguration.toneMappingEnabled));
    await page.goto(link);await ready();
    assert(await page.evaluate(()=>renderTools.cinematic()&&indirect.level()===1.15&&$("bearing").value==="225"&&$("elevation").value==="32"));
    // Approach the front door. The moving leaf must invalidate the
    // visibility cache, even if the sun and material colors are unchanged.
    const entry=()=>{
     const px=indirect.texture().getContext().getImageData(0,0,96,1632).data;
     let value=0;
     for(let y=1;y<=8;y++)for(let z=12;z<18;z++)for(let x=21;x<27;x++)
      value+=px[4*(x+96*(z+68*y))]**2;
     return value;
    };
    const closed=await page.evaluate(entry);
    await page.evaluate(()=>{mode(walk);walk.position.set(.1,1.60,.74);});
    await page.waitForFunction(()=>scene.meshes.some(m=>m.name.startsWith("Swing D0 ")&&
     Math.abs(m.rotationQuaternion?.y)>.7));
    for(let i=0;i<48&&await page.evaluate(entry)===closed;i++)await page.waitForTimeout(250);
    await ready();
    assert.notEqual(await page.evaluate(entry),closed);
    console.log("PASS entry light follows the moving door");
    console.log("PASS moving window light",diff,"pixels, contact patches, shadow casters, study direction and link");
   }
   assert.deepEqual(errors.slice(0,3),[]);
   await page.close();
   console.log("PASS",touch?"touch fallback":"Cinematic quality transitions");
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
