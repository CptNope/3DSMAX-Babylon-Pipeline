import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import validator from 'gltf-validator';
import {NodeIO,Document} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {processScene} from '../process.mjs';
import textures from '../site/textures.js';
import {skyBake} from '../sky-bake.mjs';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'maxlink-processor-'));
after(()=>fs.rmSync(dir,{recursive:true,force:true}));
const file=name=>path.join(dir,name);
const save=(name,data)=>{fs.writeFileSync(file(name),JSON.stringify(data));return file(name);};
const sample=file('input.glb');
execFileSync(process.env.PYTHON||'python',['-B','-c','import example,sys;example.make(sys.argv[1])',sample]);
const original=fs.readFileSync(sample);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
async function checked(filename){
    const bytes=fs.readFileSync(filename);
    const report=await validator.validateBytes(new Uint8Array(bytes));
    assert.equal(report.issues.numErrors,0,JSON.stringify(report.issues.messages.slice(0,4)));
    return io.readBinary(bytes);
}

test('weld reduces stored positions, preserves placed triangles and avoids source changes',async()=>{
    const dest=file('compact.glb');
    const {before,after}=await processScene(sample,dest);
    assert.ok(after.positionRows<before.positionRows);
    assert.equal(after.triangles,before.triangles);
    assert.ok(after.bytes<before.bytes);
    assert.deepEqual(original,fs.readFileSync(sample));
    const model=await checked(dest);
    assert.ok(model.getRoot().listNodes().some(n=>n.getName().startsWith("Walkable_Start")));
    await assert.rejects(processScene(sample,dest),/Existing files/);
    await assert.rejects(processScene(sample,sample),/Existing files/);
});

test('map glossiness and roughness with exact material identity and skip ambiguous names',async()=>{
    const dest=file('pbr.glb');
    const oak={name:'OAK',linearRGB:[.5,.2,.3],glossiness:.8,metalness:.25,useRoughness:false};
    const materials=save('source.json',[oak,{...oak,name:'clay',useRoughness:true},
        {...oak,name:'pool'},{...oak,name:'pool'},{...oak,name:'glass'}]);
    const report=await processScene(sample,dest,{materials});
    assert.equal(report.converted,2);
    assert.equal(report.warnings.length,3);
    const doc=await checked(dest);
    const mat=name=>doc.getRoot().listMaterials().find(m=>m.getName()===name);
    assert.deepEqual(mat('oak').getBaseColorFactor(),[.5,.2,.3,1]);
    assert.equal(mat('oak').getMetallicFactor(),.25);
    assert.ok(Math.abs(mat('oak').getRoughnessFactor()-.2)<1e-6);
    assert.equal(mat('clay').getRoughnessFactor(),.8);
    assert.equal(mat('glass').getAlphaMode(),'BLEND');
});

test('sky bake transfers the color of the nearest surface and deepens short contacts',()=>{
    function sample(gap){
        const doc=new Document(),buf=doc.createBuffer(),scene=doc.createScene();
        const vec=values=>doc.createAccessor().setBuffer(buf).setType('VEC3').setArray(Float32Array.from(values));
        function plane(size,height,rgb){
            const mat=doc.createMaterial().setMetallicFactor(0).setBaseColorFactor([...rgb,1]);
            const p=doc.createPrimitive().setMaterial(mat)
                .setAttribute('POSITION',vec([-size,height,-size,0,height,size,size,height,-size]))
                .setAttribute('NORMAL',vec([0,1,0,0,1,0,0,1,0]));
            const n=doc.createNode().setMesh(doc.createMesh().addPrimitive(p));
            scene.addChild(n);return n;
        }
        plane(40,2,[0,0,1]);
        const floor=plane(.1,0,[1,1,1]);
        plane(40,gap,[1,0,0]);
        skyBake(doc);
        return floor.getMesh().listPrimitives()[0].getAttribute('COLOR_0').getElement(0,[]);
    }
    const near=sample(.05),far=sample(.5);
    assert.ok(near[0]>near[2]&&near[2]===near[1]);
    assert.ok(near[0]<far[0]&&near[1]<far[1]);
    assert.equal(near[3],1);
});
test('bake has spatial variation and leaves transparent glass alone',async()=>{
    const dest=file('sky.glb');
    const report=await processScene(sample,dest,{sky:true});
    assert.ok(report.skyVertices>0);
    const root=(await checked(dest)).getRoot();
    const colors=new Set();
    for(const n of root.listNodes()){
        for(const p of n.getMesh().listPrimitives()){
            const a=p.getAttribute('COLOR_0');
            if(p.getMaterial().getName()==='glass')assert.equal(a,null);
            else for(let i=0;i<a.getCount();i++)colors.add(a.getElement(i,[])[0]);
        }
    }
    assert.ok(colors.size>3);
});

test('complete maps bind only the named instance, require UVs and remain unlit',async()=>{
    const doc=new Document(),buf=doc.createBuffer(),scene=doc.createScene();
    const data=(type,list)=>doc.createAccessor().setBuffer(buf).setType(type).setArray(Float32Array.from(list));
    const p=doc.createPrimitive().setMaterial(doc.createMaterial('Oak'))
        .setAttribute('POSITION',data('VEC3',[0,0,0,1,0,0,0,1,0]))
        .setAttribute('TEXCOORD_0',data('VEC2',[0,0,1,0,0,1]));
    const mesh=doc.createMesh('Panel').addPrimitive(p);
    for(const name of ['East','West'])scene.addChild(doc.createNode(name).setMesh(mesh));
    const src=file('uv.glb'),dest=file('lit.glb');
    fs.writeFileSync(src,await io.writeBinary(doc));
    fs.writeFileSync(file('light.png'),Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a2kAAAAASUVORK5CYII=','base64'));
    const target={node:'East',file:'light.png'};
    const bakes=save('bakes.json',[{...target,uv:1}]);
    await assert.rejects(processScene(src,dest,{bakes}),/TEXCOORD_1/);
    assert.ok(!fs.existsSync(dest));
    save('bakes.json',[target]);
    const report=await processScene(src,dest,{bakes});
    assert.equal(report.completeMaps,1);
    const result=await checked(dest);
    for(const n of result.getRoot().listNodes()){
        const mat=n.getMesh().listPrimitives()[0].getMaterial();
        assert.equal(!!mat.getExtension('KHR_materials_unlit'),n.getName()==='East');
        assert.equal(!!mat.getBaseColorTexture(),n.getName()==='East');
    }
});

const basic={name:'oak',linearRGB:[.45,.23,.09],glossiness:.75,metalness:.18,useRoughness:false};
const find=(model,name='oak')=>model.getRoot().listMaterials().find(m=>m.getName()===name);
async function translateFixture(name,rows,options={},src=sample){
    const dest=file(name+'.glb'),materials=save(name+'.json',rows);
    const report=await processScene(src,dest,{materials,...options});
    return [await checked(dest),report,dest];
}
async function imageData(name,bytes){
    const sharp=(await import('sharp')).default;
    await sharp(Buffer.from(bytes),{raw:{width:bytes.length/3,height:1,channels:3}}).png().toFile(file(name));
    return {file:name};
}
async function pixels(texture){
    const sharp=(await import('sharp')).default;
    return [...await sharp(texture.getImage()).raw().toBuffer()];
}
test('catalog resolves names, ignores bitmap multipliers and refuses uncertain families',()=>{
    const match=(name,opts={})=>textures.match({name,uv:true,metallic:0,...opts});
    for(const [name,id] of [['VRayMtl_SmokedOak.002',9],['Oak floor 05',11],['dark oak planks',12],
        ['Navy linen',15],['Rose marble',19],['red_brick',20],['DryGrass',23],['Paint Sage',2],
        ['Olive linen',24],['Plum linen',25],['Ebonized oak',26],['Driftwood boards',27],
        ['Ink marble',28],['Kiln brick',29],['Cast Concrete',6],['Terrazzo 01',7]])assert.equal(match(name).id,id,name);
    assert.equal(match('Material 008',{hint:'honey oak'}).id,10);
    assert.equal(match('oak',{rgb:[.08,.03,.01]}).id,9);
    assert.equal(match('oak',{rgb:[.08,.03,.01],textured:true}).id,8);
    assert.equal(match('marble',{roughness:.55}).id,18);
    assert.equal(match('Cedar').direct,false);
    assert.equal(match('oak',{rgb:[0,1,0]}).direct,false);
    for(const name of ['soaked','Oak Glass','Oak / Marble','Oak Metal','Wood laminate','Material #25'])
        assert.equal(match(name),null,name);
    assert.equal(match('oak',{uv:false}),null);
    assert.equal(match('oak',{metallic:.5}),null);
    assert.equal(match('Chalk paint',{uv:false}).id,4);
});
test('world-space UV measurement handles mirrored UVs, parent scale, skew and conflicting instances',()=>{
    const panel={pos:[0,0,0,2,0,0,2,1,0,0,1,0],indices:[0,1,2,0,2,3],
        uv:[1,0,0,0,0,1,1,1],matrix:[0,2,0,0,-3,0,0,0,0,0,1,0,25,100,0,1]};
    const fit=textures.fit(textures.measure([panel]),20);
    assert.deepEqual(fit.meters,[4,3]);
    assert.deepEqual(fit.scale,[1.33333,1]);
    assert.equal(textures.measure([panel,{...panel,matrix:panel.matrix.map(v=>2*v)}]).state,'mixed');
    assert.equal(textures.measure([{...panel,uv:null}]).state,'missing');
    assert.equal(textures.measure([{...panel,uv:Array(8).fill(0)}]).state,'collapsed');
    assert.equal(textures.measure([{...panel,uv:[0,0,1,0,2,1,1,1]}]).state,'skew');
    assert.equal(textures.match({name:'oak',uv:true}).confidence,'Medium');
    assert.equal(textures.match({name:'smoked oak',uv:true}).confidence,'High');
    assert.equal(textures.match({name:'cedar',uv:true}).confidence,'Similar');
});
test('flat panels can acquire missing UVs without modifying source or guessing curved and mixed mappings',async()=>{
    const row={...basic,name:'Natural oak',metalness:0,linearRGB:[.35,.21,.1],glossiness:.52};
    for(const mode of ['plane','curved','mixed','collapsed','authored']){
        const doc=new Document(),buf=doc.createBuffer(),scene=doc.createScene();
        const data=(type,list)=>doc.createAccessor().setBuffer(buf).setType(type).setArray(Float32Array.from(list));
        const p=doc.createPrimitive().setMaterial(doc.createMaterial(row.name))
            .setAttribute('POSITION',data('VEC3',[0,0,0,1,0,0,0,1,0,0,1,0,1,0,0,1,1,mode==='curved'?.3:0]))
            .setAttribute('NORMAL',data('VEC3',Array(6).fill([0,0,1]).flat()));
        if(['mixed','authored','collapsed'].includes(mode))p.setAttribute('TEXCOORD_0',
            data('VEC2',mode==='collapsed'?Array(12).fill(0):[0,0,1,0,0,1,0,1,1,0,1,1]));
        const mesh=doc.createMesh('panel').addPrimitive(p),parent=doc.createNode().setScale([3.66,1.83,1]);
        scene.addChild(parent.addChild(doc.createNode().setMesh(mesh)));
        if(mode==='mixed')scene.addChild(doc.createNode().setMesh(mesh));
        const src=file('input-'+mode+'.glb'),bytes=Buffer.from(await io.writeBinary(doc));
        fs.writeFileSync(src,bytes);
        const [out,r]=await translateFixture('scale-'+mode,[row],{catalog:true},src);
        const m=find(out,row.name),entry=r.materials[0];
        assert.deepEqual(fs.readFileSync(src),bytes);
        if(mode==='plane'||mode==='authored'){
            assert.equal(entry.catalog.embedded,true);
            for(const info of [m.getBaseColorTextureInfo(),m.getNormalTextureInfo()])
                assert.deepEqual(info.getExtension('KHR_texture_transform').getScale(),[2,1]);
            assert.equal(entry.applied.includes('planar UVs'),mode==='plane');
        }else{
            assert.equal(entry.uv.state,mode==='curved'?'missing':mode);
            assert.equal(m.getBaseColorTexture(),null);
            if(mode==='curved')assert.equal(out.getRoot().listMeshes()[0].listPrimitives()[0].getAttribute('TEXCOORD_0'),null);
        }
    }
});
test('catalog is advisory by default and embeds a real CC0 pair only on request',async()=>{
    const oak={...basic,metalness:0,linearRGB:[.35,.21,.1],glossiness:.52};
    const [plain,r]=await translateFixture('suggestions',[oak]);
    assert.equal(r.materials[0].catalog.label,'Natural oak');
    assert.equal(find(plain).getBaseColorTexture(),null);
    const [filled,result]=await translateFixture('autofill',[oak],{catalog:true,textureSize:512});
    assert.equal(result.materials[0].catalog.embedded,true);
    assert.equal(result.mapsAdded,2);
    const m=find(filled);
    assert.equal(m.getBaseColorTexture().getMimeType(),'image/jpeg');
    assert.equal(m.getNormalTexture().getMimeType(),'image/jpeg');
    assert.equal(m.getNormalScale(),.65);
    assert.equal(m.getRoughnessFactor(),.48);
    assert.deepEqual(fs.readFileSync(sample),original);
    const baseColor=await imageData('authored.png',[45,87,28]);
    const [kept,report]=await translateFixture('prefer-authored',[{...oak,maps:{baseColor}}],{catalog:true});
    assert.deepEqual(await pixels(find(kept).getBaseColorTexture()),[45,87,28]);
    assert.equal(report.materials[0].catalog.embedded,undefined);
    assert.equal(report.materials[0].catalog.reason,'Map color');
    const dark=await imageData('brown.png',[82,49,26]);
    const [,tinted]=await translateFixture('dark-map',[{...oak,maps:{baseColor:dark}}]);
    assert.equal(tinted.materials[0].catalog.id,9);
    const [blocked]=await translateFixture('blocked-catalog',[{...oak,blocked:{baseColor:'bake'}}],{catalog:true});
    assert.equal(find(blocked).getBaseColorTexture(),null);
    const [skipped,info]=await translateFixture('skip-matches',[oak,oak,{...oak,name:'clay',skip:'unsupported'}],{catalog:true});
    assert.ok(info.materials.every(row=>row.catalog===null));
    assert.equal(find(skipped).getNormalTexture(),null);
    await assert.rejects(processScene(sample,file('no-profile.glb'),{catalog:true}),/requires --materials/);
});
test('packs linear gloss/metal bytes, shares identical maps and carries UV tiling',async()=>{
    const glossiness=await imageData('gloss.png',[15,0,0,200,0,0]);
    const metalness=await imageData('metal.png',[42,0,0]);
    const baseColor={...await imageData('base.png',[75,111,221]),tile:[3,2]};
    const maps={glossiness,metalness,baseColor};
    const [doc,r]=await translateFixture('packed',[{...basic,maps},{...basic,name:'clay',maps}]);
    const m=find(doc);
    assert.deepEqual(await pixels(m.getMetallicRoughnessTexture()),[255,240,42,255,55,42]);
    assert.deepEqual(await pixels(m.getBaseColorTexture()),[75,111,221]);
    assert.deepEqual(m.getBaseColorTextureInfo().getExtension('KHR_texture_transform').getScale(),[3,2]);
    assert.equal(m.getMetallicFactor(),1);
    assert.equal(m.getRoughnessFactor(),1);
    assert.deepEqual(m.getBaseColorFactor(),[1,1,1,1]);
    assert.equal(doc.getRoot().listTextures().length,2);
    assert.equal(r.mapsAdded,4);
});
test('fractional repeat and offsets stay on each texture slot',async()=>{
    const map=await imageData('offset.png',[100,110,120]);
    const [doc]=await translateFixture('offsets',[
        {...basic,maps:{baseColor:{...map,tile:[.75,1.5],offset:[.125,-.25]}}},
        {...basic,name:'clay',maps:{baseColor:{...map,offset:[.5,0]}}}]);
    const transform=m=>m.getBaseColorTextureInfo().getExtension('KHR_texture_transform');
    assert.deepEqual(transform(find(doc)).getScale(),[.75,1.5]);
    assert.deepEqual(transform(find(doc)).getOffset(),[.125,-.25]);
    assert.deepEqual(transform(doc.getRoot().listMaterials().find(m=>m.getName()==='clay')).getOffset(),[.5,0]);
    assert.equal(doc.getRoot().listTextures().length,1);
});
test('preserves texture factors and transforms while recovering a different slot',async()=>{
    const baseColor={...await imageData('kept.png',[24,60,80]),tile:[4,3]};
    const [input]=await translateFixture('kept',[{...basic,maps:{baseColor}}]);
    find(input).setBaseColorFactor([.8,.6,.4,1]);
    const src=file('tinted.glb');
    fs.writeFileSync(src,await io.writeBinary(input));
    const roughness=await imageData('rough.png',[64,22,22]);
    const [doc,r]=await translateFixture('filled',[{...basic,maps:{roughness,baseColor:{file:'absent.jpg'}}}],{},src);
    const m=find(doc);
    assert.equal(r.mapsAdded,1);
    assert.deepEqual(r.warnings,[]);
    assert.deepEqual(r.materials[0].kept,['baseColor']);
    assert.deepEqual(m.getBaseColorFactor(),[.8,.6,.4,1]);
    assert.deepEqual(m.getBaseColorTextureInfo().getExtension('KHR_texture_transform').getScale(),[4,3]);
    assert.equal(m.getMetallicFactor(),.18);
    assert.deepEqual(await pixels(m.getMetallicRoughnessTexture()),[255,64,255]);
});
test('generates tangent normals from height and supports DirectX green channel conversion',async()=>{
    const height={...await imageData('bump.png',[0,0,0,255,255,255,0,0,0]),scale:.45};
    const normal={...await imageData('norm.png',[128,218,218]),flipY:true};
    const [doc]=await translateFixture('normals',[{...basic,maps:{height}},{...basic,name:'clay',maps:{normal}}]);
    const a=await pixels(find(doc).getNormalTexture());
    assert.ok(a[0]<64&&a[6]>190);
    assert.equal(find(doc).getNormalScale(),.45);
    for(const mesh of doc.getRoot().listMeshes())for(const p of mesh.listPrimitives()){
        if(p.getMaterial().getNormalTexture())assert.equal(p.getAttribute('TANGENT').getType(),'VEC4');
        else assert.equal(p.getAttribute('TANGENT'),null);
    }
    assert.ok((await pixels(find(doc,'clay').getNormalTexture()))[1]<50);
});
test('preserves a uniform fabric sheen as glTF material data',async()=>{
    const sheen={color:[.5,.2,.1],roughness:.75};
    const [doc,report]=await translateFixture('fabric',[{...basic,metalness:0,sheen}]);
    const layer=find(doc).getExtension('KHR_materials_sheen');
    assert.deepEqual(layer.getSheenColorFactor(),sheen.color);
    assert.equal(layer.getSheenRoughnessFactor(),sheen.roughness);
    assert(report.materials[0].applied.includes('fabric sheen'));
});
test('maps dielectric properties, varnish and bright emission with glTF extensions',async()=>{
    const [doc]=await translateFixture('coat',[{...basic,metalness:0,ior:1.62,specular:[.8,.4,.2],
        coat:{amount:.45,roughness:.17},emission:[1,.3,.1],intensity:3}]);
    const m=find(doc);
    assert.equal(m.getExtension('KHR_materials_ior').getIOR(),1.62);
    assert.deepEqual(m.getExtension('KHR_materials_specular').getSpecularColorFactor(),[1,.5,.25]);
    assert.equal(m.getExtension('KHR_materials_specular').getSpecularFactor(),.8);
    assert.equal(m.getExtension('KHR_materials_clearcoat').getClearcoatRoughnessFactor(),.17);
    assert.equal(m.getExtension('KHR_materials_emissive_strength').getEmissiveStrength(),3);
});
test('separates lightweight glass and physical transmission, skips both during sky bake',async()=>{
    const row={...basic,name:'glass',metalness:0,ior:1.52,glass:{transmission:.9,tint:[.5,.8,1],roughness:.06}};
    for(const glass of ['light','transmission']){
        const [doc]=await translateFixture('glass-'+glass,[row],{glass,sky:true});
        const m=find(doc,'glass');
        assert.equal(m.getAlphaMode(),glass==='light'?'BLEND':'OPAQUE');
        assert.equal(m.getExtension('KHR_materials_transmission')?.getTransmissionFactor(),glass==='light'?undefined:.9);
        assert.equal(m.getBaseColorFactor()[3],glass==='light'?1-.88*.9:1);
        for(const mesh of doc.getRoot().listMeshes())for(const p of mesh.listPrimitives())
            if(p.getMaterial()===m)assert.equal(p.getAttribute('COLOR_0'),null);
    }
});
test('reports unsafe, incompatible and missing maps without leaking paths or flattening a channel',async()=>{
    const maps={baseColor:{file:'../private.png'},roughness:{file:'a.png'},metalness:{file:'b.png',tile:[2,2]},
        normal:{file:'missing.png',uv:1},emissive:{file:'missing.jpg'}};
    const [doc,r]=await translateFixture('bad-maps',[{...basic,maps}]);
    assert.equal(r.converted,0);
    assert.equal(r.warnings.length,4);
    assert.doesNotMatch(JSON.stringify(r),/private|missing.jpg/);
    assert.deepEqual(find(doc).getBaseColorFactor(),find(await io.readBinary(original)).getBaseColorFactor());
    await assert.rejects(translateFixture('bad-ior',[{...basic,ior:-1}]),/Invalid/);
    await assert.rejects(translateFixture('bad-size',[basic],{textureSize:16000}),/texture limit/);
});

test('packs mapped coat, inverts gloss and retains the RGB Fresnel map with independent UV transforms',async()=>{
    const coatAmount={...await imageData('weight.png',[16,0,0,210,0,0]),tile:[2,1]};
    const coatGlossiness={...await imageData('polish.png',[45,0,0]),tile:[2,1]};
    const specularColor={...await imageData('reflect.png',[112,97,43]),offset:[.3,.25]};
    const profile={...basic,specular:[0,0,0],coat:{amount:0,roughness:.7},maps:{coatAmount,coatGlossiness,specularColor}};
    const [doc,report,dest]=await translateFixture('mapped-coat',[profile]);
    assert.deepEqual(report.warnings,[]);
    assert.equal(report.mapsAdded,2);
    const coat=find(doc).getExtension('KHR_materials_clearcoat');
    const spec=find(doc).getExtension('KHR_materials_specular');
    assert.equal(coat.getClearcoatFactor(),1);
    assert.equal(coat.getClearcoatRoughnessFactor(),1);
    assert.equal(coat.getClearcoatTexture(),coat.getClearcoatRoughnessTexture());
    assert.deepEqual(await pixels(coat.getClearcoatTexture()),[16,210,255,210,210,255]);
    for(const info of [coat.getClearcoatTextureInfo(),coat.getClearcoatRoughnessTextureInfo()])
        assert.deepEqual(info.getExtension('KHR_texture_transform').getScale(),[2,1]);
    assert.deepEqual(spec.getSpecularColorFactor(),[1,1,1]);
    assert.deepEqual(await pixels(spec.getSpecularColorTexture()),[112,97,43]);
    assert.deepEqual(spec.getSpecularColorTextureInfo().getExtension('KHR_texture_transform').getOffset(),[.3,.25]);
    const [,again]=await translateFixture('preserved-layers',[profile],{},dest);
    assert.equal(again.mapsAdded,0);
    assert.ok(again.materials[0].kept.includes('coat'));
});
test('keeps the untextured coat channel and isolates map failures',async()=>{
    const coatAmount=await imageData('patch.png',[46,0,0]);
    const coat={amount:.35,roughness:.24};
    const [a]=await translateFixture('amount-only',[{...basic,coat,maps:{coatAmount}}]);
    const layer=find(a).getExtension('KHR_materials_clearcoat');
    assert.equal(layer.getClearcoatRoughnessFactor(),.24);
    assert.equal(layer.getClearcoatRoughnessTexture(),null);
    const maps={coatAmount,coatGlossiness:{...coatAmount,tile:[3,1]},specularColor:{file:'../client.png'}};
    const [b,report]=await translateFixture('bad-layers',[{...basic,coat,specular:[.3,.3,.3],maps}]);
    assert.equal(find(b).getExtension('KHR_materials_clearcoat'),null);
    assert.equal(find(b).getExtension('KHR_materials_specular'),null);
    assert.equal(report.warnings.length,2);
    assert.doesNotMatch(JSON.stringify(report),/client/);
    assert.deepEqual(find(b).getBaseColorFactor(),[...basic.linearRGB,1]);
});

test('recovers sRGB sheen with linear alpha roughness, keeping the fibre amount and UVs',async()=>{
    const tile=[1.5,2];
    const sheenColor={...await imageData('fibres.png',[28,90,43,80,40,20]),tile};
    const sheenGlossiness={...await imageData('fluff.png',[34,0,0]),tile};
    const fabric={...basic,metalness:0,sheen:{color:[.5,.5,.5],roughness:.77}};
    const [doc,report]=await translateFixture('weave',[{...fabric,maps:{sheenColor,sheenGlossiness}}]);
    assert.deepEqual(report.warnings,[]);
    assert.equal(report.mapsAdded,1);
    const layer=find(doc).getExtension('KHR_materials_sheen');
    assert.deepEqual(layer.getSheenColorFactor(),fabric.sheen.color);
    assert.equal(layer.getSheenRoughnessFactor(),1);
    assert.equal(layer.getSheenColorTexture(),layer.getSheenRoughnessTexture());
    assert.deepEqual(await pixels(layer.getSheenColorTexture()),[28,90,43,221,80,40,20,221]);
    for(const info of [layer.getSheenColorTextureInfo(),layer.getSheenRoughnessTextureInfo()])
        assert.deepEqual(info.getExtension('KHR_texture_transform').getScale(),tile);
    const [rough]=await translateFixture('flax',[{...fabric,maps:{sheenRoughness:sheenGlossiness}}]);
    assert.deepEqual(await pixels(find(rough).getExtension('KHR_materials_sheen').getSheenRoughnessTexture()),[255,255,255,34]);
    const [bad,r]=await translateFixture('bad-weave',[{...fabric,maps:{sheenColor,sheenRoughness:{...sheenGlossiness,tile:[3,1]}}}]);
    assert.match(r.warnings[0],/matching UVs/);
    assert.equal(find(bad).getExtension('KHR_materials_sheen'),null);
    const [blocked]=await translateFixture('locked-weave',[{...fabric,blocked:{sheen:'bake first'}}]);
    assert.equal(find(blocked).getExtension('KHR_materials_sheen'),null);
});
