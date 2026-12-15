const fs=require('node:fs'),path=require('node:path');
const to=path.join(__dirname,'site','vendor');
fs.mkdirSync(to,{recursive:true});
for(const [file,name] of [
  ['babylonjs/babylon.js'],['babylonjs-loaders/babylon.glTF2FileLoader.js'],
  ['babylonjs/license.md','Babylon-LICENSE.md'],['babylonjs/NOTICE.md'],
  ['@fontsource/ibm-plex-sans/LICENSE','Plex-LICENSE.txt'],
  ...[400,600].map(w=>['@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-'+w+'-normal.woff2'])
]) fs.copyFileSync(path.join(__dirname,'node_modules',file),path.join(to,name||path.basename(file)));
