/** Per-instance V-Ray component bakes. The preview retains PBR lighting. */
import {createHash} from 'node:crypto';
import {mapWriter} from './material-maps.mjs';
import {localMesh} from './sky-bake.mjs';

const eps=1e-8;
function intersects(a,b){
    // Separating axes of both convex triangles. Sharing a boundary is legal.
    for(const tri of [a,b])for(let i=0;i<3;i++){
        const [x,y]=tri[i],[u,v]=tri[(i+1)%3];
        const project=([s,t])=>(s-x)*(v-y)-(t-y)*(u-x);
        const p=a.map(project),q=b.map(project),tol=eps*Math.hypot(v-y,u-x);
        if(Math.max(...p)<=Math.min(...q)+tol||Math.max(...q)<=Math.min(...p)+tol)return false;
    }
    return true;
}
function checkUVs(parts,uv){
    // One atlas per object, so triangles in different primitives must also be disjoint.
    const cells=new Map(),side=64;
    let budget=4000000;
    const cell=x=>Math.max(0,Math.min(side-1,Math.floor(x*side)));
    for(const p of parts){
        const coords=p.getAttribute('TEXCOORD_'+uv),indices=p.getIndices();
        if(!coords)throw Error('missing UV set '+uv);
        const count=(indices||coords).getCount();
        if(!count||count%3)throw Error('expected complete UV triangles');
        for(let i=0;i<count;i+=3){
            const tri=[0,1,2].map(k=>coords.getElement(indices?indices.getScalar(i+k):i+k,[]));
            if(tri.some(pair=>pair.some(x=>!Number.isFinite(x)||x < -eps||x>1+eps)))
                throw Error('unwrap into a single 0–1 UV tile');
            const [[x,y],[u,v],[s,t]]=tri;
            if(Math.abs((u-x)*(t-y)-(s-x)*(v-y))<1e-12)throw Error('collapsed UV triangle');
            const seen=new Set();
            for(let r=cell(Math.min(x,u,s));r<=cell(Math.max(x,u,s));r++)
                for(let c=cell(Math.min(y,v,t));c<=cell(Math.max(y,v,t));c++){
                    const key=r*side+c,near=cells.get(key)||[];
                    budget-=near.length+1;
                    if(budget<0)throw Error('UV layout too dense to verify. Split the target.');
                    for(const other of near)if(!seen.has(other)){
                        if(intersects(tri,other))throw Error('overlapping UV triangles');
                        seen.add(other);
                    }
                    near.push(tri);cells.set(key,near);
                }
        }
    }
}

const unit=v=>Number.isFinite(v)&&v>=0&&v<=1;
export function checkBakes(doc,bytes,plan){
    const sourceHash=createHash('sha256').update(bytes).digest('hex');
    if(plan.version!==1||!Array.isArray(plan.targets)||!plan.targets.length)
        throw Error('Expected a version 1 surface bake plan with targets.');
    if(plan.sourceHash!==undefined&&plan.sourceHash!==sourceHash)throw Error('Bake plan belongs to a different GLB.');
    const nodes=new Map(),counts=new Map(),ready=[],skipped=[];
    for(const n of doc.getRoot().listNodes())if(n.getMesh()){
        const key=n.getName();
        nodes.set(key,nodes.has(key)?null:n);
    }
    for(const row of plan.targets)counts.set(row.node,(counts.get(row.node)||0)+1);
    for(const row of plan.targets){
        const {node,material,uv=0,maps,size}=row;
        try{
            const target=nodes.get(node);
            if(!node||!target||counts.get(node)!==1)throw Error('expected a unique mesh node');
            if(!Number.isInteger(uv)||uv<0||uv>7)throw Error('invalid UV index');
            if(size!==undefined&&![512,1024,2048,4096].includes(size))throw Error('invalid map size');
            const keys=Object.keys(maps||{});
            if(!keys.length||keys.some(k=>!['baseColor','glossiness','roughness','metalness'].includes(k))||
                (maps.glossiness&&maps.roughness)||keys.some(k=>typeof maps[k]!=='string'||!/^[-a-z0-9_ .]+\.png$/i.test(maps[k])))
                throw Error('use supported channels and local PNG filenames');
            if(!['raw','srgb','gamma22'].includes(row.dataEncoding??'raw'))throw Error('unknown data map encoding');
            if((maps.glossiness||maps.roughness)&&!maps.metalness&&!unit(row.metalness))
                throw Error('supply the complementary metalness scalar');
            if(maps.metalness&&!maps.glossiness&&!maps.roughness&&!unit(row.roughness))
                throw Error('supply the complementary roughness scalar');
            const parts=target.getMesh().listPrimitives(),m=parts[0]?.getMaterial();
            if(!material||!m||m.getName()!==material||parts.some(p=>p.getMaterial()!==m))
                throw Error('expected one matching material on the entire object');
            if(m.getAlphaMode()!=='OPAQUE'||m.listExtensions().some(e=>!['KHR_materials_specular',
                'KHR_materials_clearcoat','KHR_materials_ior','KHR_materials_emissive_strength'].includes(e.extensionName)))
                throw Error('use an opaque, lit metallic-roughness material');
            if(maps.baseColor&&parts.some(p=>p.getAttribute('COLOR_0')))
                throw Error('existing vertex color may tint the bake');
            checkUVs(parts,uv);
            ready.push(row);
        }catch(e){skipped.push({node,reason:e.message});}
    }
    return {sourceHash,ready,skipped};
}

export async function applySurfaceBakes(doc,bytes,plan,folder,report,limit){
    const {ready,skipped}=checkBakes(doc,bytes,plan);
    if(skipped.length)throw Error(skipped.map(s=>s.node+' • '+s.reason).join('\n'));
    const write=mapWriter(doc,folder,limit);
    report.surfaceBakes=[];
    const nodes=new Map(doc.getRoot().listNodes().filter(n=>n.getMesh()).map(n=>[n.getName(),n]));
    for(const row of ready){
        const {node,material,uv=0,maps,size,dataEncoding='raw'}=row;
        const parts=localMesh(doc,nodes.get(node)).listPrimitives();
        const mat=parts[0].getMaterial().clone().setName(material+' • '+node);
        const slots=Object.fromEntries(Object.entries(maps).map(([key,file])=>[key,{file,uv,size,dataEncoding}]));
        try{
            for(const role of ['baseColor','surface']){
                const map=await write(parts,slots,role);
                if(!map)continue;
                let info;
                if(role==='baseColor'){
                    mat.setBaseColorFactor([1,1,1,1]).setBaseColorTexture(map.texture);
                    info=mat.getBaseColorTextureInfo();
                }else{
                    mat.setMetallicRoughnessTexture(map.texture)
                        .setMetallicFactor(maps.metalness?1:row.metalness)
                        .setRoughnessFactor(maps.glossiness||maps.roughness?1:row.roughness);
                    info=mat.getMetallicRoughnessTextureInfo();
                }
                // The rendered bitmap already includes Max's texture placement.
                info.setExtension('KHR_texture_transform',null);
                map.bind(info);
            }
        }catch(err){throw Error(node+' • '+err.message);}
        for(const p of parts)p.setMaterial(mat);
        report.surfaceBakes.push({node,material,channels:Object.keys(maps),uv});
    }
}
