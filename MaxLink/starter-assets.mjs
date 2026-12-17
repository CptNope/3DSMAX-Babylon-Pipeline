/** Original, metre-scale starter models. All share ordinary glTF vertex colours. */
import {BoxGeometry, Color, CylinderGeometry, IcosahedronGeometry, Matrix4, Quaternion, Vector3} from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const presets=['cypress','shrub','armchair','bench'];
export function starter(doc,id){
    if(!presets.includes(id))throw Error('Unknown starter asset.');
    const positions=[],normals=[],colors=[],indices=[],up=new Vector3(0,1,0);
    let seed=819;
    const random=()=>((seed=seed*16807%2147483647)/2147483647);
    function add(g,hex,shade=1){
        const {position,normal}=g.attributes,start=positions.length/3;
        const color=new Color(hex).multiplyScalar(shade);
        for(let i=0;i<position.count;i++){
            positions.push(position.getX(i),position.getY(i),position.getZ(i));
            normals.push(normal.getX(i),normal.getY(i),normal.getZ(i));
            const v=.91+.09*normal.getY(i);
            colors.push(...color.toArray().map(x=>Math.round(Math.min(1,x*v)*255)));
        }
        if(g.index)for(const k of g.index.array)indices.push(start+k);
        else for(let k=0;k<position.count;k++)indices.push(start+k);
    }
    function rail(a,b,r1,r2,hex){
        const p=new Vector3(...a),q=new Vector3(...b),d=q.clone().sub(p);
        const rotation=new Quaternion().setFromUnitVectors(up,d.clone().normalize());
        add(new CylinderGeometry(r2,r1,d.length(),8).applyMatrix4(
            new Matrix4().compose(p.lerp(q,.5),rotation,new Vector3(1,1,1))),hex);
    }
    function block(x,y,z,w,h,d,hex,round=0,angle=0){
        const g=round?new RoundedBoxGeometry(w,h,d,1,round):new BoxGeometry(w,h,d);
        add(g.rotateX(angle).translate(x,y,z),hex);
    }
    const oak=0x936441,wood=0x63432f,brass=0xbc9458;
    if(id==='bench'||id==='armchair'){
        const chair=id==='armchair',width=chair ? .71 : 1.54;
        for(const s of [-1,1]){
            const x=s*width/2;
            for(const t of [-1,1]){
                rail([x*1.05,0,t*.29],[x,.43,t*.24],.022,.032,wood);
                rail([x*1.05,0,t*.29],[x*1.046,.023,t*.286],.023,.024,brass);
            }
            block(x,.351,0,.056,.089,.61,wood,.009);
            rail([x,.32,-.243],[x,.895,-.352],.037,.031,oak);
            if(chair){
                rail([x,.36,.213],[x,.633,.227],.026,.023,oak);
                block(x,.631,-.02,.072,.05,.68,oak,.016);
            }
        }
        for(const s of [-1,1])block(0,.335,s*.235,width,.078,.041,wood,.007);
        if(chair){
            block(0,.398,0,.758,.052,.651,oak,.014);
            block(0,.483,.025,.69,.147,.598,0xe5d8bb,.066);
            block(0,.686,-.247,.681,.467,.153,0xd8cbae,.073,-.185);
            block(0,.621,-.107,.425,.175,.113,0x597569,.05,-.18);
            for(let k=0;k<4;k++)block(0,.531+.097*k,-.307-.019*k,width,.066,.026,oak,.008,-.185);
        }else{
            for(let k=0;k<7;k++)block(0,.421,-.213+.078*k,1.72,.055,.069,oak,.008);
            for(let k=0;k<4;k++)block(0,.536+.105*k,-.276-.021*k,1.72,.09,.041,oak,.009,-.191);
        }
    }else{
        const tree=id==='cypress';
        rail([0,0,0],[0,tree?3.65:.56,0],tree ? .091 : .04,.018,wood);
        const foliage=tree?[0x234b34,0x315838,0x456839,0x5c7840]:[0x355a2b,0x4b7233,0x67863c,0x8a9d47];
        function sprig(x,y,z,r,h,a,level,detail=0){
            const g=new IcosahedronGeometry(1,detail).scale(r,h,r*.79).rotateZ(-.31).rotateY(-a).translate(x,y,z);
            add(g,foliage[level],.78+.22*random());
        }
        if(tree){
            for(let i=0;i<10;i++){
                const t=i/10,r=.13+.48*(1-t**1.75),y=.92+t*3.98;
                sprig(0,y,0,r*.87,.76,i,0,1);
                for(let j=0;j<11;j++){
                    const a=j*2.4+i*.39,b=r*(.58+.21*random());
                    sprig(b*Math.cos(a),y+random()*.34,b*Math.sin(a),r*.36,.43+random()*.33,a,
                        Math.min(3,Math.floor(random()*2.3+t)));
                }
            }
        }else{
            sprig(0,.39,0,.58,.39,0,0,1);
            for(let i=0;i<75;i++){
                const a=i*2.4,t=random()*1.54-.54,r=.52*Math.sqrt(1-t*t);
                sprig(r*Math.cos(a),.406+.36*t,r*Math.sin(a),.139,.148,a,Math.floor((t+.54)*1.3+random()*1.8));
            }
        }
    }
    const buffer=doc.getRoot().listBuffers()[0];
    const attr=(array,type)=>doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
    const mat=doc.createMaterial('Garden / '+id).setMetallicFactor(0).setRoughnessFactor(.8);
    return doc.createMesh(id).addPrimitive(doc.createPrimitive().setMaterial(mat)
        .setAttribute('POSITION',attr(Float32Array.from(positions),'VEC3'))
        .setAttribute('NORMAL',attr(Float32Array.from(normals),'VEC3'))
        .setAttribute('COLOR_0',attr(Uint8Array.from(colors),'VEC3').setNormalized(true))
        .setIndices(attr(Uint16Array.from(indices),'SCALAR')));
}
