/** Build offline detail levels. The GLB retains normal, independent scene nodes. */
import {createHash} from 'node:crypto';
import {MeshoptSimplifier as simplifier} from 'meshoptimizer';
import {compactPrimitive} from '@gltf-transform/functions';

const protectedName=/(?:^|[ _.-])(floor|walkable|stair|ramp|wall|ceiling|roof|glass|glaz|window|door|collider|structure|rail|column|keep)/i;
function category(name){
    if(protectedName.test(name))return '';
    if(/^Detail_/i.test(name))return 'detail';
    if(/^(?:Tree|Crown|Bush|Plant|Shrub|Foliage|Grass|Hedge|Palm|Landscape)(?:[ _.-]|\d|$)/i.test(name))return 'landscape';
    if(/^(?:LOD|Furniture|Chair|Desk|Bench|Seat|Stool|Table|Sofa|Cushion|Cabinet|Bed|Lamp|Planter)(?:[ _.-]|\d|$)/i.test(name))return 'furniture';
    return '';
}
function fingerprint(mesh){
    const hash=createHash('sha256');
    for(const p of mesh.listPrimitives()){
        // Per-instance sky colors and material settings do not change the shape.
        for(const key of ['INDICES',...p.listSemantics().filter(k=>!k.startsWith('COLOR_')).sort()]){
            const a=key==='INDICES'?p.getIndices():p.getAttribute(key);
            if(!a)continue;
            hash.update([key,a.getComponentType(),a.getType(),a.getNormalized(),a.getCount()].join(':'));
            hash.update(a.getArray());
        }
    }
    return hash.digest('hex').slice(0,24);
}
function reduce(prim,ratio,error){
    const position=prim.getAttribute('POSITION'),normals=prim.getAttribute('NORMAL'),uv=prim.getAttribute('TEXCOORD_0');
    const indices=prim.getIndices().getArray(),count=position.getCount();
    const weights=uv?[.08,.08,.08,.15,.15]:[.08,.08,.08];
    const attr=new Float32Array(count*weights.length),vec=[];
    for(let i=0;i<count;i++){
        normals.getElement(i,vec);
        attr.set(vec,i*weights.length);
        if(uv){
            const pair=uv.getElement(i,[]);
            attr[i*5+3]=pair[0];attr[i*5+4]=pair[1];
        }
    }
    const [result]=simplifier.simplifyWithAttributes(Uint32Array.from(indices),position.getArray(),3,
        attr,weights.length,weights,null,Math.max(36,3*Math.floor(ratio*indices.length/3)),error,['LockBorder']);
    if(result.length<36||result.length>=indices.length*.95||result.length%3)return null;
    return count<65536?Uint16Array.from(result):result;
}
export async function geometryPlan(doc,quest){
    await simplifier.ready;
    const users=new Map(),shapes=new Map(),tables=new Set(),ranked=[];
    for(const node of doc.getRoot().listNodes()){
        const mesh=node.getMesh();
        if(!mesh)continue;
        if(!users.has(mesh))users.set(mesh,[]);
        users.get(mesh).push(node);
    }
    let original=0,near=0,far=0,levels=0,reduced=0,cullable=0,lodBytes=0;
    for(const [mesh,nodes] of users){
        const parts=mesh.listPrimitives(),p=parts[0],m=p.getMaterial();
        const before=parts.reduce((n,q)=>n+(q.getIndices()||q.getAttribute('POSITION')).getCount()/3,0);
        const kinds=nodes.map(n=>category(n.getName()));
        const kind=kinds.every(k=>k===kinds[0])?kinds[0]:'';
        // A mesh can be shared between detail objects and protected architecture.
        const eligible=kind&&parts.length===1&&p.getIndices()&&p.getAttribute('NORMAL')&&
            p.getAttribute('POSITION').getArray() instanceof Float32Array&&
            (!m||(m.getAlphaMode()==='OPAQUE'&&!m.getExtension('KHR_materials_transmission')&&
                !m.getExtension('KHR_materials_unlit')&&!/glass|glaz/i.test(m.getName())));
        const foliage=kind==='landscape';
        let low=null,base=before;
        if(eligible&&before>=96){
            if(quest&&!nodes.some(n=>n.getExtras().maxLinkDetail?.quest)){
                const close=reduce(p,foliage ? .55 : .72,foliage ? .025 : .006);
                if(close){
                    p.setIndices(doc.createAccessor().setBuffer(p.getAttribute('POSITION').getBuffer()).setArray(close).setType('SCALAR'));
                    compactPrimitive(p);
                    base=close.length/3;
                    reduced+=nodes.length;
                }
            }
            low=reduce(p,foliage ? .3 : .45,foliage ? .065 : .022);
        }
        const shape=fingerprint(mesh);
        shapes.set(shape,(shapes.get(shape)||0)+nodes.length);
        const small=low?low.length/3:base;
        original+=before*nodes.length;near+=base*nodes.length;far+=small*nodes.length;
        if(low){
            levels+=nodes.length;
            const bytesPerVertex=p.listAttributes().reduce((s,a)=>s+a.getElementSize()*4,0);
            lodBytes+=new Set(low).size*bytesPerVertex+low.byteLength;
        }
        const hide=!!eligible&&kind==='detail';
        if(hide)cullable+=nodes.length;
        for(const node of nodes){
            const data={shape,base,far:small,hide,quest};
            if(low&&!tables.has(shape)){
                data.indexBytes=low.BYTES_PER_ELEMENT;
                data.indices=Buffer.from(low.buffer,low.byteOffset,low.byteLength).toString('base64');
                tables.add(shape);
            }
            node.setExtras({...node.getExtras(),maxLinkDetail:data});
            ranked.push({name:node.getName(),triangles:base,far:small});
        }
    }
    const repeats=[...shapes.values()].filter(n=>n>1);
    return {original,near,far,levels,reduced,cullable,lodBytes,profile:quest?'Quest':'Desktop',
        placements:ranked.length,shapes:shapes.size,repeatedShapes:repeats.length,
        repeatedPlacements:repeats.reduce((sum,n)=>sum+n-1,0),
        top:ranked.sort((a,b)=>b.triangles-a.triangles).slice(0,10)};
}
