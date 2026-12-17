/** Deterministic, build-time sky visibility. The viewer only needs ordinary vertex colors. */
import {BufferGeometry, BufferAttribute, Vector3, Matrix4, Matrix3, DoubleSide, Ray} from 'three';
import {MeshBVH} from 'three-mesh-bvh';

export function localMesh(doc,node){
    const original=node.getMesh();
    // Keep geometry buffers and UVs shared. Only material and color assignments diverge.
    const copy=doc.createMesh(original.getName()).setExtras({...original.getExtras()});
    for(const p of original.listPrimitives())copy.addPrimitive(p.clone());
    node.setMesh(copy);
    return copy;
}
const samples=12;
function opaque(p){
    const m=p.getMaterial();
    return !m || (m.getAlphaMode()==='OPAQUE' && !m.getExtension('KHR_materials_transmission'));
}
function worldPoint(a,i,m,target){
    return target.fromArray(a.getElement(i,[])).applyMatrix4(m);
}
function occluders(nodes){
    const entries=[];let size=0;
    for(const n of nodes){
        const matrix=new Matrix4().fromArray(n.getWorldMatrix());
        for(const prim of n.getMesh().listPrimitives()){
            if(!opaque(prim))continue;
            const a=prim.getAttribute('POSITION'),idx=prim.getIndices();
            entries.push({matrix,a,idx});
            size+=(idx||a).getCount();
        }
    }
    if(!size)throw Error('No opaque triangles for a sky bake.');
    if(size>3000000)throw Error('Sky bake exceeds one million triangles. Export a smaller area.');
    const positions=new Float32Array(size*3),pt=new Vector3();
    let offset=0;
    for(const {matrix,a,idx} of entries){
        for(let j=0;j<(idx||a).getCount();j++){
            worldPoint(a,idx?idx.getScalar(j):j,matrix,pt).toArray(positions,offset);
            offset+=3;
        }
    }
    const geo=new BufferGeometry();
    geo.setAttribute('position',new BufferAttribute(positions,3));
    return new MeshBVH(geo);
}

export function skyBake(doc,assets=new Set()){
    const nodes=[];
    doc.getRoot().listScenes()[0].traverse(n=>{if(n.getMesh())nodes.push(n);});
    // A fixed sky bake must not retain shadows from a hidden design alternative.
    const common=nodes.filter(node=>{
        for(let p=node;p;p=p.getParentNode())if(/^Scheme_[a-z0-9]{1,16}_.{1,60}?__/i.test(p.getName()))return false;
        return true;
    });
    const bvh=common.some(n=>n.getMesh().listPrimitives().some(opaque))?occluders(common):null;
    const ray=new Ray(),n=new Vector3(),u=new Vector3(),v=new Vector3();
    const up=new Vector3(0,1,0),right=new Vector3(1,0,0);
    let count=0;
    for(const node of nodes){
        const world=new Matrix4().fromArray(node.getWorldMatrix());
        const normalMatrix=new Matrix3().getNormalMatrix(world);
        for(const p of localMesh(doc,node).listPrimitives()){
            const a=p.getAttribute('POSITION'),normal=p.getAttribute('NORMAL');
            const tint=p.getAttribute("COLOR_0");
            if(!normal||!opaque(p)||(tint&&!assets.has(node.getName()))||p.getMaterial()?.getExtension('KHR_materials_unlit'))continue;
            // Normalized RGBA8 keeps every vertex aligned to four bytes.
            const colors=new Uint8Array(a.getCount()*4);
            for(let i=0;i<a.getCount();i++){
                n.fromArray(normal.getElement(i,[])).applyNormalMatrix(normalMatrix);
                worldPoint(a,i,world,ray.origin).addScaledVector(n,.003);
                u.crossVectors(Math.abs(n.y)>.95?right:up,n).normalize();
                v.crossVectors(n,u);
                let blocked=0;
                for(let j=0;j<samples;j++){
                    const r=Math.sqrt((j+.5)/samples),phi=j*2.399963229728653;
                    ray.direction.copy(n).multiplyScalar(Math.sqrt(1-r*r))
                        .addScaledVector(u,r*Math.cos(phi)).addScaledVector(v,r*Math.sin(phi));
                    const hit=bvh?.raycastFirst(ray,DoubleSide,.002,3);
                    if(hit)blocked+=1-hit.distance/3;
                }
                const c=Math.round(255*(1-.68*blocked/samples));
                if(tint){
                    const [r,g,b,alpha=1]=tint.getElement(i,[]);
                    colors.set([r,g,b].map(k=>Math.round(Math.max(0,Math.min(1,k))*c)),4*i);
                    colors[4*i+3]=Math.round(Math.max(0,Math.min(1,alpha))*255);
                }else colors.set([c,c,c,255],4*i);
            }
            const attr=doc.createAccessor().setType('VEC4').setArray(colors).setNormalized(true).setBuffer(a.getBuffer());
            p.setAttribute('COLOR_0',attr);
            count+=a.getCount();
        }
    }
    bvh?.geometry.dispose();
    if(!count)throw Error('No eligible sky receivers. Use opaque meshes with normals and no vertex colors.');
    return count;
}
