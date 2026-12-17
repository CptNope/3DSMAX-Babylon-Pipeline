import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';

// One pinned archive in source control. Only the vendor build expands it for the web.
export function collection(){
    const data=readFileSync(new URL('./collection.gz',import.meta.url));
    if(createHash('sha256').update(data).digest('hex')!=='5cfa6fb2ee8d70df51d36723a2cd6c991e6728b21a8d0542969bf996ef7ec5a1')
        throw Error('Unexpected collection archive. Restore collection.gz from the repository.');
    const files=JSON.parse(gunzipSync(data,{maxOutputLength:16*1024*1024}));
    for(const name of Object.keys(files)){
        if(!/^[a-z-]+\.(glb|webp|jpg)$/.test(name))throw Error('Invalid collection filename.');
    }
    return files;
}
