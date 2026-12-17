/** Build the optional starter shelf from the same shapes the processor fits. */
import {Document,NodeIO} from '@gltf-transform/core';
import {dedup,weld,prune} from '@gltf-transform/functions';
import {fileURLToPath} from 'node:url';
import {starter,presets} from './starter-assets.mjs';
import {writeFileSync,copyFileSync} from 'node:fs';
import {collection} from './collection.mjs';

const doc=new Document(),scene=doc.createScene();
doc.createBuffer();
for(const id of presets){
    const mesh=starter(doc,id),p=mesh.listPrimitives()[0],pos=p.getAttribute('POSITION');
    const lo=pos.getMin([]),hi=pos.getMax([]);
    // Match the processor's base-centre pivot, including asymmetrical seats.
    const a=pos.getArray();
    for(let i=0;i<a.length;i+=3){
        a[i]-=(lo[0]+hi[0])/2;a[i+1]-=lo[1];a[i+2]-=(lo[2]+hi[2])/2;
    }
    scene.addChild(doc.createNode(id).setMesh(mesh));
}
await doc.transform(weld(),prune({keepAttributes:true}),dedup());
await new NodeIO().write(fileURLToPath(new URL('./site/vendor/library.glb',import.meta.url)),doc);
const vendor=new URL('./site/vendor/',import.meta.url);
for(const [name,value] of Object.entries(collection()))writeFileSync(new URL(name,vendor),Buffer.from(value,'base64'));
copyFileSync(new URL('./collection.txt',import.meta.url),new URL('collection.txt',vendor));
