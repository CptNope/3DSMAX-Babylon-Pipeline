// Run against the staged or deployed Blueprint tour URL.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),sharp=require('sharp');
(async()=>{
 const url=process.argv[2];
 const browser=await chromium.launch({channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  for(const touch of [false,true]){
   const p=await browser.newPage({viewport:{width:touch?390:720,height:540},hasTouch:touch,reducedMotion:'reduce'});
   const errors=[],loads=[];
   p.on('pageerror',e=>errors.push(e.message));
   p.on('console',m=>{if(m.type()==='error'&&/shader|sampler|WebGL/i.test(m.text()))errors.push(m.text().slice(0,180));});
   p.on('response',r=>{if(r.url().includes('/bounce.png'))loads.push(r)});
   p.setDefaultTimeout(120000);
   await p.goto(url+'#view=2&room=0&contact=0&present=1');
   const ready=()=>p.waitForFunction(()=>typeof current!=='undefined'&&current?.showcase==='blueprint'&&
      !busy&&scene.isReady()&&$('bakedLight')?.getAttribute('aria-pressed')==='true');
   await ready();
   const tint=await p.evaluate(()=>['Cabin glass','Privacy glass'].map(name=>
    active.meshes.find(m=>m.material?.name===name)?.material.alpha));
   assert.ok(tint[0]>0&&tint[0]<.6&&tint[1]>.8&&tint[1]<1,'Keep separate front and privacy glass in HDR');
   assert(await p.evaluate(()=>{
    const tinted=active.meshes.find(m=>m.material?.name==="Privacy glass");
    return tinted&&!castsOpaqueShadow(tinted)&&!shadows.getShadowMap().renderList.includes(tinted);
   }),"Privacy tint must not cast a solid shadow");
   const info=await p.evaluate(()=>{
    const find=name=>active.materials.find(m=>m.name===name);
    return {studio:renderTools.studio(),plugin:!!find('Lime plaster').pluginManager.getPlugin('Blueprint bounce'),
      seams:!!find('Zinc roof')?.bumpTexture && !!find('Zinc roof')?.metallicTexture,
      pores:!!find('Maple boards')?.metallicTexture,quartz:!!find('Warm quartz')?.albedoTexture,
      mosaic:!!find('Ivory hex mosaic')?.bumpTexture,linen:!!find('Ivory canvas')?.bumpTexture};
   });
   assert.deepEqual(info,{studio:!touch,plugin:!touch,seams:true,pores:true,quartz:true,mosaic:true,linen:true});
   assert.deepEqual(await p.evaluate(()=>[+$("bearing").value,+$("elevation").value,renderTools.liveSun()]),[157.5,40,true]);
   if(touch){
    assert.deepEqual(await p.evaluate(()=>{
     const width=shadows.getShadowMap().getSize().width,map=shadows.getShadowMap(),old=sun.direction.clone();
     $("bearing").value=70;$("bearing").dispatchEvent(new Event("input"));
     const changed=V.Distance(sun.direction,old)>.2&&map===shadows.getShadowMap();
     $("shade").click();
     const off=!shadows&&!renderTools.liveSun();
     $("shade").click();
     return [width,changed,off,!!shadows,renderTools.liveSun(),$("beamPanel").hidden];
    }),[1024,true,true,true,true,false]);
    await p.setViewportSize({width:720,height:420});
    for(const [mode,size] of [["hand",1024],["split",768]]){
     await p.evaluate(mode=>{$("sensor").checked=false;beginPhone(mode)},mode);
     await p.waitForFunction(mode=>phone===mode&&scene.isReady(),mode);
     assert.deepEqual(await p.evaluate(()=>[renderTools.liveSun(),shadows.getShadowMap().getSize().width,
      shadows.getShadowMap().refreshRate,!!indirect.level()]),[true,size,0,false]);
     await p.evaluate(()=>exitPhone());
     await ready();
    }
   }
   assert.equal(loads.length,touch?0:1);
   if(!touch){
    const shadow=await p.evaluate(()=>{
     const veil=active.meshes.find(m=>m.material?.name==="Ivory voile");
     const siding=active.meshes.find(m=>m.material?.name==="Clapboard");
     return [!!veil.material.needDepthPrePass,!shadows.getShadowMap().renderList.includes(veil),
      shadows.getShadowMap().renderList.includes(siding),shadows.frustumEdgeFalloff>0,
      siding.subMeshes[0].effect.fragmentSourceCode.includes("mlDirectional=shadow")];
    });
    assert.deepEqual(shadow,[true,true,true,true,true],"Voile, solid walls and independent sun visibility");
    const cuts=await p.evaluate(()=>{
     $("videoTool").click();
     const rows=Array.from(document.querySelectorAll('#filmList select[aria-label^="Transition"]'));
     const modes=rows.map(el=>el.value);
     $("filmClose").click();
     return modes;
    });
    assert.deepEqual(cuts,Array(13).fill("cut"),"Published cameras must not fly through walls");
   }
   const matched=await p.evaluate(()=>{
    const previous=$('verticals').checked;
    const states=[];
    presentation.visit(2);
    walk.position.x+=.34;
    const eye=walk.position.clone();
    $('matchLens').click();$('matchLens').click();
    if(V.Distance(eye,walk.position)>.001)throw Error("Lost the camera offset");
    for(const upright of [true,false]){
     $('verticals').checked=upright;
     presentation.visit(9);$('matchLens').click();
     states.push($('verticals').checked);
     $('matchLens').click();states.push($('verticals').checked);
    }
    $('verticals').checked=previous;presentation.visit(2);
    return states;
   });
   assert.deepEqual(matched,[false,true,false,false],'Aerial match and perspective restoration');
   if(!touch){
    const {data,info:shape}=await sharp(await loads[0].body()).raw().toBuffer({resolveWithObject:true});
    assert.deepEqual([shape.width,shape.height,shape.channels],[96,1632,4]);
    const probe=(x,y,north,k,bank=0)=>data[4*(bank*48+Math.floor((x+6)*4)+96*(Math.floor((3+north)*4)+68*Math.floor(y*4)))+k];
    assert(probe(-4.46,1.8,1.74,2)>probe(-2.9,.5,2,2)+100,'Mantel light');
    assert(probe(5.25,1.1,1.72,1)>probe(-4.46,1.8,1.74,1)+40,'Bay daylight');
    assert(probe(4,1.3,1.7,3)>64,'Reflected daylight in the dining bay');
    assert(probe(4,1.3,1.7,3)>probe(-1,1.5,8,3),'Indirect light varies between rooms');
    assert(probe(4,1.3,1.7,0,1)>probe(4,1.3,1.7,2,1),'Warm diffuse return near the dining floor');
    assert(probe(-4.46,1.8,1.74,3,1)>probe(-2.9,.5,2.2,3,1),'Indirect lamp energy near the mantel');
    for(const value of ['evening','day']){
     await p.evaluate(v=>{$('lightPreset').value=v;$('lightPreset').dispatchEvent(new Event('change'))},value);
     await p.waitForFunction(v=>$('bakedLight').textContent===(v==='day'?'Baked light':'Evening light'),value);
     await ready();
     const exterior=await p.evaluate(()=>active.materials.filter(m=>["Carriage lantern","Bell sconce"].includes(m.name))
       .map(m=>[!!m.emissiveTexture,m.emissiveColor.r]));
     const fixtures=await p.evaluate(()=>active.materials.filter(m=>["Walnut ceiling fan","Reading opal","Recessed downlight"].includes(m.name))
       .map(m=>[m.name==="Reading opal"||!!m.emissiveTexture,m.emissiveColor.r]));
     assert.equal(fixtures.length,3);
     assert(fixtures.every(([mask,red])=>mask&&(value==="evening"?red>3:red<1)));
     assert.equal(exterior.length,2);
     assert(exterior.every(([mask,red])=>mask&&(value==="evening"?red>4:red<.5)));
    }
    await p.evaluate(()=>{
     presentation.visit(6);
     $('room').checked=true;
     $('room').dispatchEvent(new Event('change'));
    });
    const captured=()=>p.waitForFunction(()=>scene.isReady()&&scene.reflectionProbes?.length===1&&
     ['Window glass','Shower screen'].every(name=>active.materials.find(m=>m.name===name)
       ?.reflectionTexture===scene.reflectionProbes[0].cubeTexture));
    await captured();
    assert(await p.evaluate(()=>{
     const probe=scene.reflectionProbes[0];
     const valid=probe.renderList.every(m=>m.material?.reflectionTexture!==probe.cubeTexture);
     presentation.visit(11);
     return valid&&!scene.reflectionProbes.includes(probe);
    }),'Camera changes must release the previous room');
    await captured();
    // Crossing the living-room pane is shorter than a usual probe refresh.
    await p.evaluate(()=>{walk.position.set(-2.76,1.55,.09);visual.invalidate();});
    await captured();
    await p.evaluate(()=>{walk.position.z=-.21;});
    await p.waitForFunction(()=>scene.reflectionProbes.some(m=>Math.abs(m.position.z+.21)<.001));
    await captured();
    await p.evaluate(()=>{
     $('room').checked=false;
     $('room').dispatchEvent(new Event('change'));
    });
    assert(await p.evaluate(()=>active.materials.filter(m=>['Window glass','Shower screen'].includes(m.name))
     .every(m=>!m.reflectionTexture&&m.metadata.gltf.extras.maxLinkGlass==='light'&&Math.abs(m.indexOfRefraction-1.52)<.001)));
    await p.evaluate(()=>{
     mode(orbit);
     orbit.setTarget(new V(1.1,4.72,-7.85));
     orbit.setPosition(new V(1.15,4.68,-6.7));
    });
    await p.waitForFunction(()=>scene.meshes.filter(m=>m.name==='Vanity reflection'&&m.isVisible&&m.material?.reflectionTexture).length===1);
    await p.evaluate(()=>{$('renderQuality').value='review';$('renderQuality').dispatchEvent(new Event('change'))});
    await p.waitForFunction(()=>!renderTools.studio());
   }
   // A mobile Review link must reproduce the same direction and shadow
   // switch on desktop, including when only the URL fragment changes.
   assert.deepEqual(await p.evaluate(()=>{
    const params=new URLSearchParams("render=review&beams=1&bearing=135&elevation=30&cast=1");
    renderTools.readLink(params);
    const on=renderTools.liveSun()&&!!shadows&&Math.abs(sun.direction.y+.5)<1e-4;
    params.set("cast","0");renderTools.readLink(params);
    const link=new URLSearchParams();renderTools.link(link);
    return [on,!shadows&&!renderTools.liveSun(),link.get("cast"),link.get("bearing"),link.get("elevation")];
   }),[true,true,"0","135","30"]);
   await p.waitForFunction(()=>scene.meshes.every(m=>m.name!=='Vanity reflection'||!m.isVisible));
   assert.deepEqual(errors,[]);
   console.log('PASS',touch?'touch, handheld and split shadows':'Studio volume, glazing, day/evening and Review',info);
   await p.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
