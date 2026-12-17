const fs=require('node:fs'),path=require('node:path');
const to=path.join(__dirname,'site','vendor');
fs.mkdirSync(to,{recursive:true});
require('node:child_process').execFileSync(process.execPath,[path.join(__dirname,'catalog.mjs')]);
const engine=path.join(to,'engine-10.js');
const notice=`/*! QR Code Generator for JavaScript • Copyright (c) 2009 Kazuhiko Arase
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:
The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.
THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE. */`;
require('esbuild').buildSync({
  banner:{js:notice},
  entryPoints:[path.join(__dirname,'engine-entry.mjs')],outfile:engine,
  bundle:true,format:'iife',globalName:'BABYLON',minify:true,target:'es2022',legalComments:'inline'
});
console.log('Browser engine bundle:',fs.statSync(engine).size,'bytes');
for(const [file,name] of [
  ['@babylonjs/core/license.md','Babylon-LICENSE.md'],['@babylonjs/core/NOTICE.md'],
  ['@fontsource/ibm-plex-sans/LICENSE','Plex-LICENSE.txt'],
  ...[400,600].map(w=>['@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-'+w+'-normal.woff2'])
]) fs.copyFileSync(path.join(__dirname,'node_modules',file),path.join(to,name||path.basename(file)));
