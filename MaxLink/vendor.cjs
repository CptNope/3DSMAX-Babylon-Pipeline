const fs=require('node:fs'),path=require('node:path');
const to=path.join(__dirname,'site','vendor');
fs.mkdirSync(to,{recursive:true});
const engine=path.join(to,'engine-07.js');
require('esbuild').buildSync({
  entryPoints:[path.join(__dirname,'engine-entry.mjs')],outfile:engine,
  bundle:true,format:'iife',globalName:'BABYLON',minify:true,target:'es2022',legalComments:'inline'
});
console.log('Browser engine bundle:',fs.statSync(engine).size,'bytes');
for(const [file,name] of [
  ['@babylonjs/core/license.md','Babylon-LICENSE.md'],['@babylonjs/core/NOTICE.md'],
  ['@fontsource/ibm-plex-sans/LICENSE','Plex-LICENSE.txt'],
  ...[400,600].map(w=>['@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-'+w+'-normal.woff2'])
]) fs.copyFileSync(path.join(__dirname,'node_modules',file),path.join(to,name||path.basename(file)));
