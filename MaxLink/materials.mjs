/** Merge VRayMtl profiles into the export, retaining authored textures and advanced shading. */
import {KHRMaterialsIOR,KHRMaterialsTransmission,KHRMaterialsClearcoat,
    KHRMaterialsSpecular,KHRMaterialsEmissiveStrength,KHRMaterialsSheen} from '@gltf-transform/extensions';
import {unweldPrimitive} from '@gltf-transform/functions';
import {generateTangents} from 'three/examples/jsm/libs/mikktspace.module.js';
import {mapWriter} from './material-maps.mjs';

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
        (r.maps?.roughness&&r.maps?.glossiness)||(r.maps?.height&&r.maps?.normal))
        throw Error('Invalid or conflicting material profile for '+r.name);
    for(const name of Object.keys(r.maps||{})){
        if(!['baseColor','emissive','glossiness','roughness','metalness','normal','height'].includes(name))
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
function optics(doc,m,r,done){
    if(r.sheen&&!m.getExtension('KHR_materials_sheen')){
        m.setExtension('KHR_materials_sheen',doc.createExtension(KHRMaterialsSheen).createSheen()
            .setSheenColorFactor(r.sheen.color).setSheenRoughnessFactor(r.sheen.roughness));
        done.push('fabric sheen');
    }
    if(r.ior!=null&&!m.getExtension('KHR_materials_ior')){
        m.setExtension('KHR_materials_ior',doc.createExtension(KHRMaterialsIOR).createIOR().setIOR(r.ior));
        done.push('IOR');
    }
    if(r.specular&&r.metalness<1&&!m.getExtension('KHR_materials_specular')){
        const peak=Math.max(...r.specular);
        m.setExtension('KHR_materials_specular',doc.createExtension(KHRMaterialsSpecular)
            .createSpecular().setSpecularFactor(peak).setSpecularColorFactor(r.specular.map(x=>peak?x/peak:1)));
        done.push('specular');
    }
    if(r.coat?.amount&&!m.getExtension('KHR_materials_clearcoat')){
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
export async function translate(doc,records,folder,report,{glass='light',textureSize}={}){
    if(!Array.isArray(records))throw Error('Material profile must be an array.');
    if(!['light','transmission'].includes(glass))throw Error('Choose light or transmission glass.');
    const write=mapWriter(doc,folder,textureSize);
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
        report.materials.push({name:r.name,applied,kept,notes});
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
        optics(doc,m,r,applied);
        if(applied.length)report.converted++;
    }
}
