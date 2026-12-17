/** Merge VRayMtl profiles into the export, retaining authored textures and advanced shading. */
import {KHRMaterialsIOR,KHRMaterialsTransmission,KHRMaterialsClearcoat,
    KHRMaterialsSpecular,KHRMaterialsEmissiveStrength,KHRMaterialsSheen} from '@gltf-transform/extensions';
import {unweldPrimitive} from '@gltf-transform/functions';
import {generateTangents} from 'three/examples/jsm/libs/mikktspace.module.js';
import {mapWriter} from './material-maps.mjs';
import {collection} from './collection.mjs';
import textures from './site/textures.js';
import sharp from 'sharp';
import {KHRTextureTransform} from '@gltf-transform/extensions';

const key=s=>s.trim().toLowerCase();
const unit=x=>Number.isFinite(x)&&x>=0&&x<=1;
const color=v=>Array.isArray(v)&&v.length===3&&v.every(unit);
const range=(x,min,max)=>Number.isFinite(x)&&x>=min&&x<=max;
function validate(r){
    if(!color(r.linearRGB)||!unit(r.glossiness)||!unit(r.metalness)||typeof r.useRoughness!=='boolean')
        throw Error('Invalid scalar VRayMtl values for '+r.name);
    if((r.ior!=null&&!range(r.ior,1,3))||(r.specular!=null&&!color(r.specular))||
        (r.emission!=null&&!color(r.emission))||(r.intensity!=null&&!range(r.intensity,0,10000))||
        (r.coat!=null&&(!unit(r.coat.amount)||!unit(r.coat.roughness)))||
        (r.sheen!=null&&(!color(r.sheen.color)||!unit(r.sheen.roughness)||r.glass||r.metalness!==0))||
        (r.glass!=null&&(!color(r.glass.tint)||!unit(r.glass.transmission)||!r.glass.transmission||
          !unit(r.glass.roughness)||r.metalness!==0||!r.ior))||
        (r.maps?.sheenRoughness&&r.maps?.sheenGlossiness)||
        (r.maps?.roughness&&r.maps?.glossiness)||(r.maps?.height&&r.maps?.normal))
        throw Error('Invalid or conflicting material profile for '+r.name);
    for(const name of Object.keys(r.maps||{})){
        if(!['baseColor','emissive','glossiness','roughness','metalness','normal','height',
            'specularColor','coatAmount','coatGlossiness','sheenColor','sheenRoughness','sheenGlossiness'].includes(name))
            throw Error('Unsupported map role '+name);
    }
}
// MikkTSpace produces a tangent per triangle corner. Split indexed seams first.
function tangents(doc,primitives,uv){
    for(const p of primitives){
        if(p.getAttribute('TANGENT'))continue;
        unweldPrimitive(p);
        const components=name=>{
            const a=p.getAttribute(name);
            if(a.getArray() instanceof Float32Array)return a.getArray();
            const out=new Float32Array(a.getCount()*a.getElementSize()),tmp=[];
            for(let i=0;i<a.getCount();i++)out.set(a.getElement(i,tmp),i*a.getElementSize());
            return out;
        };
        const data=generateTangents(components('POSITION'),components('NORMAL'),components('TEXCOORD_'+uv));
        // glTF uses the opposite bitangent sign convention.
        for(let i=3;i<data.length;i+=4)data[i]*=-1;
        if(!data.every(Number.isFinite))throw Error('Invalid tangent frame. Check the mesh UVs and normals.');
        p.setAttribute('TANGENT',doc.createAccessor().setBuffer(p.getAttribute('POSITION').getBuffer())
            .setArray(data).setType('VEC4'));
    }
}
// The presence of a full-weight map supersedes its constant, even a black
// reflection swatch. If recovery fails, leave the affected layer untouched.
async function optics(doc,m,r,record,write,primitives,report,warn){
    const {applied:done,kept}=record,slots=r.maps||{};
    async function recover(role,extension,wanted,eligible){
        if(!wanted)return null;
        if(m.getExtension(extension)||r.blocked?.[role]){
            kept.push(role);
            return null;
        }
        try{
            if(!eligible)throw Error('check V-Ray layer parameters');
            const map=await write(primitives,slots,role);
            report.mapsAdded++;
            return map;
        }catch(e){
            kept.push(role);
            warn(role+' preserved • '+(e.code?'image unavailable':e.message));
            return null;
        }
    }
    // Each write appends to the GLB. Keep the texture indices and report
    // stable on repeated live exports regardless of image decoding speed.
    const specular=await recover('specularColor','KHR_materials_specular',slots.specularColor,r.metalness<1);
    const coat=await recover('coat','KHR_materials_clearcoat',slots.coatAmount||slots.coatGlossiness,!!r.coat);
    const width=slots.sheenRoughness||slots.sheenGlossiness;
    const mapped=slots.sheenColor||width;
    const sheen=await recover('sheen','KHR_materials_sheen',mapped,!!r.sheen&&!slots.metalness);
    if(r.sheen&&!r.blocked?.sheen&&(!mapped||sheen)&&!m.getExtension('KHR_materials_sheen')){
        const layer=doc.createExtension(KHRMaterialsSheen).createSheen()
            .setSheenColorFactor(r.sheen.color).setSheenRoughnessFactor(width?1:r.sheen.roughness);
        if(slots.sheenColor){
            layer.setSheenColorTexture(sheen.texture);
            sheen.bind(layer.getSheenColorTextureInfo());
            done.push('sheen color map');
        }
        if(width){
            layer.setSheenRoughnessTexture(sheen.texture);
            sheen.bind(layer.getSheenRoughnessTextureInfo());
            done.push('sheen roughness map');
        }
        m.setExtension('KHR_materials_sheen',layer);
        done.push('fabric sheen');
    }
    if(r.ior!=null&&!m.getExtension('KHR_materials_ior')){
        m.setExtension('KHR_materials_ior',doc.createExtension(KHRMaterialsIOR).createIOR().setIOR(r.ior));
        done.push('IOR');
    }
    if(specular){
        const layer=doc.createExtension(KHRMaterialsSpecular).createSpecular()
            .setSpecularColorTexture(specular.texture);
        specular.bind(layer.getSpecularColorTextureInfo());
        m.setExtension('KHR_materials_specular',layer);
        done.push('specular color map');
    }else if(!slots.specularColor&&!r.blocked?.specularColor&&r.specular&&r.metalness<1&&!m.getExtension('KHR_materials_specular')){
        const peak=Math.max(...r.specular);
        m.setExtension('KHR_materials_specular',doc.createExtension(KHRMaterialsSpecular)
            .createSpecular().setSpecularFactor(peak).setSpecularColorFactor(r.specular.map(x=>peak?x/peak:1)));
        done.push('specular');
    }
    if(coat){
        const layer=doc.createExtension(KHRMaterialsClearcoat).createClearcoat()
            .setClearcoatFactor(slots.coatAmount?1:r.coat.amount)
            .setClearcoatRoughnessFactor(slots.coatGlossiness?1:r.coat.roughness);
        if(slots.coatAmount){
            layer.setClearcoatTexture(coat.texture);
            coat.bind(layer.getClearcoatTextureInfo());
            done.push('clearcoat amount map');
        }
        if(slots.coatGlossiness){
            layer.setClearcoatRoughnessTexture(coat.texture);
            coat.bind(layer.getClearcoatRoughnessTextureInfo());
            done.push('clearcoat gloss map');
        }
        m.setExtension('KHR_materials_clearcoat',layer);
    }else if(!slots.coatAmount&&!slots.coatGlossiness&&!r.blocked?.coat&&r.coat?.amount&&!m.getExtension('KHR_materials_clearcoat')){
        m.setExtension('KHR_materials_clearcoat',doc.createExtension(KHRMaterialsClearcoat)
            .createClearcoat().setClearcoatFactor(r.coat.amount).setClearcoatRoughnessFactor(r.coat.roughness));
        done.push('clearcoat');
    }
}
function glazing(doc,m,r,mode,done){
    const {transmission,tint,roughness}=r.glass;
    m.setExtras({...m.getExtras(),maxLinkGlass:mode});
    m.setMetallicFactor(0).setRoughnessFactor(roughness).setDoubleSided(true);
    if(mode==='transmission'){
        m.setAlphaMode('OPAQUE').setBaseColorFactor([...tint,1]);
        m.setExtension('KHR_materials_transmission',doc.createExtension(KHRMaterialsTransmission)
            .createTransmission().setTransmissionFactor(transmission));
        done.push('transmission');
    }else{
        // Low-cost opacity approximation for a thin sheet. Leave a faint visible edge.
        m.setAlphaMode('BLEND').setBaseColorFactor([...tint,1-.88*transmission]);
        done.push('lightweight glass');
    }
}
// Sample only already embedded JPEG/PNG pixels, once per texture. A failed
// thumbnail is nonfatal and never causes a read from an authoring path.
async function mapColor(m,cache){
    const tex=m.getBaseColorTexture(),bytes=tex?.getImage();
    if(!bytes||bytes.length>32*1024*1024||!['image/jpeg','image/png'].includes(tex.getMimeType()))return;
    if(!cache.has(tex)){
        try{
            const pixel=await sharp(bytes,{limitInputPixels:16777216}).removeAlpha()
                .toColourspace('srgb').resize(1,1,{fit:'fill'}).raw().toBuffer();
            cache.set(tex,Array.from(pixel,x=>textures.linear(x/255)));
        }catch{cache.set(tex,null);}
    }
    return cache.get(tex)?.map((c,i)=>c*m.getBaseColorFactor()[i]);
}
function decoded(attr){
    if(!attr||!attr.getNormalized())return attr?.getArray();
    const values=new Float32Array(attr.getCount()*attr.getElementSize()),v=[];
    for(let i=0;i<attr.getCount();i++)values.set(attr.getElement(i,v),i*attr.getElementSize());
    return values;
}
function surfaceParts(doc){
    const result=new Map();
    for(const node of doc.getRoot().listNodes()){
        if(!node.getMesh())continue;
        const matrix=node.getWorldMatrix();
        for(const p of node.getMesh().listPrimitives()){
            const mat=p.getMaterial();
            if(!result.has(mat))result.set(mat,[]);
            result.get(mat).push({p,matrix,unsupported:p.getMode()!==4||p.listTargets().length||
                node.getSkin()||node.getExtension('EXT_mesh_gpu_instancing')});
        }
    }
    return result;
}
function density(parts){
    if(parts.reduce((n,{p})=>n+(p.getIndices()??p.getAttribute('POSITION')).getCount(),0)>750000)
        return {state:"complex"};
    return textures.measure(parts.map(({p,matrix,unsupported})=>({matrix,unsupported,
        indices:p.getIndices()?.getArray(),pos:decoded(p.getAttribute('POSITION')),uv:decoded(p.getAttribute('TEXCOORD_0'))})));
}
// Only create missing UVs on static flat panels. Project onto a local
// orthonormal plane, then apply the same world-space density checks as authored UVs.
function panelUV(p){
    const position=p.getAttribute('POSITION'),normals=p.getAttribute('NORMAL');
    if(!normals||p.getAttribute('TANGENT')||position.getCount()>100000)return;
    const n=normals.getElement(0,[]),len=Math.hypot(...n);
    if(!(len>.99))return;
    const [x,y,z]=n.map(c=>c/len),l=Math.hypot(x,z);
    const [a,b,c]=l>.0001?[z/l,0,-x/l]:[1,0,0];
    const uvs=new Float32Array(position.getCount()*2),o=position.getElement(0,[]),v=[];
    for(let i=0;i<position.getCount();i++){
        position.getElement(i,v);
        const X=v[0]-o[0],Y=v[1]-o[1],Z=v[2]-o[2];
        if(Math.abs(x*X+y*Y+z*Z)>1e-5)return;
        uvs[i*2]=a*X+b*Y+c*Z;
        uvs[i*2+1]=(z*b-y*c)*X+(x*c-z*a)*Y+(y*a-x*b)*Z;
    }
    return uvs;
}
function addPanelUVs(doc,parts,id){
    if(!parts.length||doc.getRoot().listAnimations().length||parts.some(s=>s.unsupported)||
       parts.reduce((n,{p})=>n+(p.getIndices()??p.getAttribute('POSITION')).getCount(),0)>750000)return false;
    const planned=new Map();
    for(const {p} of parts){
        if(p.getAttribute('TEXCOORD_0')||planned.has(p))continue;
        const uv=panelUV(p);
        if(!uv)return false;
        planned.set(p,uv);
    }
    const check=textures.measure(parts.map(({p,matrix})=>({matrix,pos:decoded(p.getAttribute('POSITION')),
        uv:planned.get(p)??decoded(p.getAttribute('TEXCOORD_0')),indices:p.getIndices()?.getArray()})));
    if(!textures.fit(check,id).scale)return false;
    for(const [p,coords] of planned)p.setAttribute('TEXCOORD_0',doc.createAccessor()
        .setBuffer(p.getAttribute('POSITION').getBuffer()).setType('VEC2').setArray(coords));
    return true;
}
function catalogWriter(doc,textureSize){
    let files;
    const cache=new Map();
    async function image(name){
        if(!cache.has(name)){
            files??=collection();
            let bytes=Buffer.from(files[name+'.jpg'],'base64');
            if(textureSize&&textureSize<768)bytes=await sharp(bytes).resize(textureSize).jpeg({quality:90}).toBuffer();
            cache.set(name,doc.createTexture('MaxLink '+name).setMimeType('image/jpeg').setImage(bytes));
        }
        return cache.get(name);
    }
    return async(m,id,scale)=>{
        const [,,base,tint]=textures.catalog[id];
        const factor=textures.tintRGB(tint).map(textures.linear);
        m.setBaseColorTexture(await image(base)).setBaseColorFactor([...factor,1]);
        m.setNormalTexture(await image(base+'-n')).setNormalScale(.65);
        const ext=doc.createExtension(KHRTextureTransform);
        for(const info of [m.getBaseColorTextureInfo(),m.getNormalTextureInfo()])
            info.setExtension('KHR_texture_transform',ext.createTransform().setScale(scale));
    };
}

export async function translate(doc,records,folder,report,{glass='light',textureSize,catalog=false,bakes,surfaceBakes}={}){
    if(!Array.isArray(records))throw Error('Material profile must be an array.');
    if(!['light','transmission'].includes(glass))throw Error('Choose light or transmission glass.');
    const write=mapWriter(doc,folder,textureSize);
    const fill=catalogWriter(doc,textureSize),averages=new Map(),parts=surfaceParts(doc);
    const targets=new Map(),usage=new Map(),counts=new Map();
    report.materials=[];
    report.mapsAdded=0;
    for(const mesh of doc.getRoot().listMeshes())for(const p of mesh.listPrimitives()){
        const mat=p.getMaterial();
        if(!mat)continue;
        const name=key(mat.getName());
        if(!usage.has(mat)){
            if(!targets.has(name))targets.set(name,[]);
            targets.get(name).push(mat);
            usage.set(mat,[]);
        }
        usage.get(mat).push(p);
    }
    for(const r of records)counts.set(key(r.name),(counts.get(key(r.name))||0)+1);
    for(const r of records){
        const name=key(r.name),hits=targets.get(name)||[],m=hits[0];
        const applied=[],kept=[],notes=[];
        const warn=text=>{notes.push(text);report.warnings.push(r.name+' • '+text);};
        const record={name:r.name,applied,kept,notes,catalog:null};
        report.materials.push(record);
        if(!name||counts.get(name)!==1||hits.length!==1){warn('no unique material match');continue;}
        const special=m.listExtensions().find(e=>!['KHR_materials_ior','KHR_materials_clearcoat',
            'KHR_materials_specular','KHR_materials_emissive_strength'].includes(e.extensionName));
        if(r.skip||special||m.getAlphaMode()==='MASK'||(!r.glass&&m.getAlphaMode()!=='OPAQUE')){
            warn('preserved exporter material ('+(r.skip||special?.extensionName||'alpha coverage')+')');continue;
        }
        validate(r);
        const slots=r.maps||{},blocked=r.blocked||{};
        for(const [role,why] of Object.entries(blocked))warn(role+' preserved • '+why);
        for(const note of r.notes||[])warn(note);
        const hasBase=m.getBaseColorTexture(),hasSurface=m.getMetallicRoughnessTexture();
        if(r.glass){
            if(hasBase||hasSurface||Object.keys(slots).length||Object.keys(blocked).length){
                warn('preserved textured glass • review the tint and refraction');continue;
            }
            glazing(doc,m,r,glass,applied);
        }else{
            for(const role of ['baseColor','surface','normal','emissive']){
                const existing={baseColor:hasBase,surface:hasSurface,normal:m.getNormalTexture(),emissive:m.getEmissiveTexture()}[role];
                if(existing||blocked[role]||(role==='emissive'&&m.getExtension('KHR_materials_emissive_strength'))){
                    kept.push(role);continue;
                }
                let map;
                try{map=await write(usage.get(m),slots,role);}
                catch(e){
                    kept.push(role);warn(role+' preserved • '+(e.code?'image unavailable':e.message));continue;
                }
                if(role==='baseColor'){
                    if(map){
                        m.setBaseColorTexture(map.texture);
                        map.bind(m.getBaseColorTextureInfo());
                    }
                    m.setBaseColorFactor(map?[1,1,1,1]:[...r.linearRGB,1]);
                }else if(role==='surface'){
                    if(map){
                        m.setMetallicRoughnessTexture(map.texture);
                        map.bind(m.getMetallicRoughnessTextureInfo());
                    }
                    m.setMetallicFactor(slots.metalness?1:r.metalness)
                        .setRoughnessFactor(slots.glossiness||slots.roughness?1:r.useRoughness?r.glossiness:1-r.glossiness);
                }else if(role==='normal'){
                    if(!map)continue;
                    m.setNormalTexture(map.texture).setNormalScale(map.strength);
                    map.bind(m.getNormalTextureInfo());
                    tangents(doc,usage.get(m),m.getNormalTextureInfo().getTexCoord());
                }else{
                    if(!map&&!r.emission)continue;
                    if(map){
                        m.setEmissiveTexture(map.texture);
                        map.bind(m.getEmissiveTextureInfo());
                    }
                    m.setEmissiveFactor(map?[1,1,1]:r.emission);
                    if(r.intensity!=null&&r.intensity!==1)m.setExtension('KHR_materials_emissive_strength',
                        doc.createExtension(KHRMaterialsEmissiveStrength).createEmissiveStrength().setEmissiveStrength(r.intensity));
                }
                if(map)report.mapsAdded++;
                applied.push(role+(map?' map':''));
            }
        }
        const primitives=usage.get(m);
        await optics(doc,m,r,record,write,primitives,report,warn);
        const uv=primitives.every(p=>p.getAttribute('TEXCOORD_0'));
        const textured=!!(m.getBaseColorTexture()||slots.baseColor||blocked.baseColor);
        if(!r.glass&&!r.emission&&!m.getEmissiveTexture()&&!m.getEmissiveFactor().some(v=>v>0)&&
           !slots.metalness&&!blocked.surface&&m.getBaseColorFactor()[3]===1){
            const params={name:r.name,hint:r.catalogHint,uv:true,textured,
                rgb:r.linearRGB,metallic:r.metalness,roughness:r.useRoughness?r.glossiness:1-r.glossiness};
            record.catalog=textures.match(params);
            if(record.catalog&&m.getBaseColorTexture()){
                const mapRGB=await mapColor(m,averages);
                if(mapRGB)record.catalog=textures.match({...params,mapRGB});
            }
        }
        const pick=record.catalog,instances=parts.get(m)||[];
        if(!pick||!textures.dimensions(pick.id)){
            if(!uv&&pick?.id>=5)record.catalog=null;
        }else{
            const canFill=catalog&&pick.confidence==="High"&&!textured&&!m.getNormalTexture()&&!m.getOcclusionTexture()&&
                !m.getMetallicRoughnessTexture()&&!Object.keys(slots).length&&!Object.keys(blocked).length&&
                !bakes&&!surfaceBakes&&primitives.every(p=>p.getAttribute('NORMAL')&&!p.getAttribute('COLOR_0'));
            if(!uv&&canFill&&addPanelUVs(doc,instances,pick.id))applied.push('planar UVs');
            const fit=textures.fit(density(instances),pick.id);
            record.uv=fit;
            if(fit.state!=="ready")notes.push("Review UVs · "+fit.state);
            if(fit.state==="missing"||fit.state==="collapsed")record.catalog=null;
            if(canFill&&fit.scale){
                await fill(m,pick.id,fit.scale);
                pick.embedded=true;
                applied.push('catalog base color and normal');
                report.mapsAdded+=2;
            }
        }
        if(applied.length)report.converted++;
    }
}
