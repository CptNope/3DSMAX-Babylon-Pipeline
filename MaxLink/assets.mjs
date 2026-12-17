/** Resolve private replacement rules on a staged GLB, before welding, sky and LOD. */
import fs from 'node:fs';
import {dirname,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {Box3,Matrix4,Vector3} from 'three';
import {copyToDocument,transformMesh,unpartition} from '@gltf-transform/functions';
import {starter,presets} from './starter-assets.mjs';
import assetRules from './site/asset-rules.js';
import {collection} from './collection.mjs';

const count=mesh=>mesh.listPrimitives().reduce((n,p)=>n+(p.getIndices()??p.getAttribute('POSITION')).getCount()/3,0);
function bounds(mesh,matrix){
    const box=new Box3(),point=new Vector3(),v=[];
    for(const p of mesh.listPrimitives()){
        const a=p.getAttribute('POSITION');
        for(let i=0;i<a.getCount();i++){
            point.fromArray(a.getElement(i,v)).applyMatrix4(matrix);
            box.expandByPoint(point);
        }
    }
    if(![...box.min.toArray(),...box.max.toArray()].every(Number.isFinite)||box.isEmpty())
        throw Error('Asset fit requires finite vertices.');
    return {base:new Vector3((box.min.x+box.max.x)/2,box.min.y,(box.min.z+box.max.z)/2),
        size:box.getSize(new Vector3())};
}

// Work in metres on the source object's axes. The largest vertical component
// identifies its up axis even when a Max parent converts Z-up to glTF Y-up.
function fitFrame(n){
    const m=new Matrix4().fromArray(n.getWorldMatrix());
    const axes=[0,1,2].map(i=>new Vector3().setFromMatrixColumn(m,i));
    const lengths=axes.map(a=>a.length());
    if(lengths.some(x=>!Number.isFinite(x)||x<1e-8))throw Error('Cannot fit an asset to a collapsed transform.');
    const vertical=axes.map(a=>a.normalize().y);
    const k=vertical.map(Math.abs).indexOf(Math.max(...vertical.map(Math.abs)));
    const up=new Vector3().setComponent(k,Math.sign(vertical[k]));
    const x=new Vector3().setComponent(k===0?2:0,1);
    const z=x.clone().cross(up);
    const frame=new Matrix4().makeBasis(x,up,z).transpose().multiply(new Matrix4().makeScale(...lengths));
    const target=bounds(n.getMesh(),frame);
    return {...target,toLocal:frame.invert()};
}

async function importAsset(doc,file,io,guard){
    const stat=fs.lstatSync(file);
    if(!stat.isFile()||stat.isSymbolicLink()||stat.size>128*1024*1024)
        throw Error('Choose a regular, unlinked asset GLB up to 128 MiB.');
    return importBytes(doc,fs.readFileSync(file),io,guard);
}
async function importBytes(doc,bytes,io,guard){
    guard(bytes);
    const src=await io.readBinary(bytes),r=src.getRoot();
    const hash=createHash('sha256').update(bytes).digest('hex');
    const label='Asset '+hash.slice(0,10);
    const parts=[];
    r.listScenes()[0].traverse(n=>{if(n.getMesh())parts.push([n.getMesh(),n.getWorldMatrix()]);});
    if(!parts.length)throw Error('Replacement contains no visible mesh nodes.');
    for(const ext of r.listExtensionsUsed()){
        const target=doc.createExtension(ext.constructor);
        if(ext.isRequired())target.setRequired(true);
    }
    const map=copyToDocument(doc,src,[...new Set(parts.map(([mesh])=>mesh))]);
    // Do not carry authoring paths, helper names or vendor extras into the scene.
    let material=0;
    for(const item of map.values()){
        if(item.propertyType==='Root')continue;
        item.setExtras({});
        item.setName(item.propertyType==='Material'?label+' / '+(++material):'');
        if(item.propertyType==='Texture')item.setURI('');
    }
    const merged=doc.createMesh(label);
    for(const [mesh,matrix] of parts){
        const piece=map.get(mesh).clone();
        transformMesh(piece,matrix);
        for(const p of piece.listPrimitives())merged.addPrimitive(p);
        piece.dispose();
    }
    return {mesh:merged,hash};
}

export async function applyAssets(doc,path,io,guard,report){
    const manifest=JSON.parse(fs.readFileSync(path,'utf8').replace(/^\uFEFF/,''));
    if(manifest.version!==1||!Array.isArray(manifest.rules)||manifest.rules.length>5000)
        throw Error('Expected a version 1 asset list with up to 5000 rules.');
    const root=doc.getRoot(),scene=root.listScenes()[0];
    const names=new Map(),library=new Map(),fitted=new Map(),used=new Set(),boxes=new Map();
    let pack;
    for(const n of root.listNodes())names.set(n.getName(),names.has(n.getName())?null:n);
    const summary=report.assets={replaced:0,placed:0,removedTriangles:0,addedTriangles:0,items:[]};
    const rules=manifest.rules.slice(),explicit=new Set(rules.map(r=>r.node));
    const automatic=assetRules.substitutions(manifest.substitutions);
    const matches=new Map(automatic.map(rule=>[rule,0]));
    for(const [node,target] of names){
        if(explicit.has(node))continue;
        const rule=assetRules.match(node,automatic);
        if(!rule)continue;
        if(!target?.getMesh()||target.getMesh().listPrimitives().length!==1){
            report.warnings.push(node+' • automatic substitution needs a unique, single-part mesh.');
            continue;
        }
        rules.push({node,preset:rule.preset,scale:rule.scale,yaw:rule.yaw});
        matches.set(rule,matches.get(rule)+1);
        if(rules.length>5000)throw Error('Narrow the asset rules to at most 5000 objects.');
    }
    for(const [rule,n] of matches)if(!n)report.warnings.push(rule.prefix+' • no eligible objects for this rule.');
    for(const rule of rules){
        const {node,file,preset,at,fit='height',yaw=0,scale=1,sha256}=rule;
        if(typeof node!=='string'||!node.trim()||node.length>512||used.has(node))
            throw Error('Each asset target needs a unique, nonempty name.');
        used.add(node);
        if((file===undefined)===(preset===undefined)||!['height','contain','bounds'].includes(fit)||
           !Number.isFinite(yaw)||!Number.isFinite(scale)||scale<=0||scale>1000||
           (at!==undefined&&(!Array.isArray(at)||at.length!==3||!at.every(x=>Number.isFinite(x)&&Math.abs(x)<1e6))))
            throw Error('Invalid placement or asset choice for '+node);
        if(file!==undefined&&(typeof file!=='string'||!/^([^/\\:\x00-\x1f]+)\.glb$/i.test(file)))
            throw Error('Choose a plain GLB filename beside the asset list.');
        if(preset!==undefined&&!assetRules.presets.includes(preset))throw Error('Unknown starter asset.');
        if(at&&names.has(node))throw Error('Placement conflicts with existing node '+node);
        const target=names.get(node);
        if(!at&&!target?.getMesh()){
            if(manifest.strict)throw Error('Missing or ambiguous replacement target: '+node);
            report.warnings.push(node+' • no unique exported mesh. Replacement skipped.');
            continue;
        }
        const id=preset??file;
        if(!library.has(id)){
            let entry;
            if(!preset)entry=await importAsset(doc,resolve(dirname(path),file),io,guard);
            else if(presets.includes(preset))entry={mesh:starter(doc,preset)};
            else{
                pack??=collection();
                entry=await importBytes(doc,Buffer.from(pack[preset+'.glb'],'base64'),io,guard);
            }
            library.set(id,entry);
        }
        const {mesh,hash}=library.get(id);
        if(sha256!==undefined&&(!hash||hash!==sha256))throw Error('Asset fingerprint mismatch for '+node);
        const angle=yaw*Math.PI/180;
        const rotation=new Matrix4().makeRotationY(at?0:angle);
        const boxKey=JSON.stringify([id,at?0:yaw]);
        if(!boxes.has(boxKey))boxes.set(boxKey,bounds(mesh,rotation));
        const source=boxes.get(boxKey);
        const m=new Matrix4().makeTranslation(...source.base.clone().negate().toArray()).multiply(rotation);
        let old=0,n;
        if(at){
            n=doc.createNode(node).setTranslation(at).setScale([scale,scale,scale])
                .setRotation([0,Math.sin(angle/2),0,Math.cos(angle/2)]);
            scene.addChild(n);
            summary.placed++;
        }else{
            n=target;
            const frame=fitFrame(n);
            const ratios=frame.size.clone().divide(source.size);
            const factor=fit==='bounds'?ratios:new Vector3().setScalar(fit==='height'?ratios.y:Math.min(...ratios.toArray()));
            factor.multiplyScalar(scale);
            if(!factor.toArray().every(v=>Number.isFinite(v)&&v>0))
                throw Error('A target or asset has no usable extent for '+node);
            m.premultiply(new Matrix4().makeScale(...factor.toArray()))
             .premultiply(new Matrix4().makeTranslation(...frame.base.toArray())).premultiply(frame.toLocal);
            old=count(n.getMesh());
            const {maxLinkDetail,...extras}=n.getExtras();
            n.setExtras(extras);
            summary.replaced++;
        }
        if(!m.elements.every(Number.isFinite))throw Error('Unsafe fitting transform for '+node);
        // Ignore sub-micron differences from exported quaternion rounding.
        const key=JSON.stringify([hash??preset,...m.elements.map(v=>Math.abs(v)<1e-9?0:Number(v.toPrecision(7)))]);
        if(!fitted.has(key)){
            const copy=mesh.clone();
            transformMesh(copy,m.toArray());
            fitted.set(key,copy);
        }
        n.setMesh(fitted.get(key));
        const triangles=count(n.getMesh());
        summary.removedTriangles+=old;
        summary.addedTriangles+=triangles;
        summary.items.push({node,asset:preset??'Local GLB',before:old,after:triangles,placed:!!at});
    }
    summary.uniqueMeshes=fitted.size;
    const swaps=summary.items.filter(item=>!item.placed&&item.after>item.before);
    if(swaps.length)report.warnings.push(swaps.length+' web replacements increased the triangle count before LOD. Check the asset report.');
    await doc.transform(unpartition());
    return summary;
}
