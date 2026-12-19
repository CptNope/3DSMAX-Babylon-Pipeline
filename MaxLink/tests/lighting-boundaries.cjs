// Exercise the fragment shader's interpolation with an isolated 1 m doorway.
// Run with node tests/lighting-boundaries.cjs. No hosted walkthrough needed.
const assert=require("node:assert/strict"),fs=require("node:fs");
const {chromium}=require("playwright-core");
const {prepare}=require("../blueprint/transport.js");
const shader=fs.readFileSync(require.resolve("../blueprint/radiance.js"),"utf8");
const filter=shader.slice(shader.indexOf("vec3 mlRoomCoord("),shader.indexOf("float mlHash("));
const wall=(z,end,h=0)=>({
 vertices:[0,h,z,0,6,z,0,6,end,0,h,end],indices:[0,1,2,0,2,3],
 matrix:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],color:[0,0,0]
});
(async()=>{
 const {cuts}=prepare([wall(-14,-6),wall(-6,-5,2),wall(-5,3)],[]);
 const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]});
 try{
  const p=await browser.newPage();
  const values=await p.evaluate(({filter,encoded})=>{
   const canvas=document.createElement("canvas");canvas.width=6;canvas.height=1;
   const gl=canvas.getContext("webgl2"),program=gl.createProgram();
   function attach(type,source){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,"#version 300 es\n"+source);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
   }
   attach(gl.VERTEX_SHADER,`void main(){
    gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);
   }`);
   attach(gl.FRAGMENT_SHADER,`precision highp float;
    uniform highp sampler2D mlDiffuse;
    out vec4 color;
    ${filter}
    void main(){
     // One centimetre either side, at a closed wall, opening and lintel.
     int pixel=int(gl_FragCoord.x);
     float x=pixel%2==0?-.01:.01;
     vec3 p=vec3(6.+x,pixel<4?1.:2.5,pixel<2?9.5:8.5)*4.-.5;
     vec3 q=mlRoomCoord(p);
     float raw=textureLod(mlDiffuse,vec2(p.x+.5,.5)/vec2(192.,1632.),0.).r;
     float fixedValue=textureLod(mlDiffuse,vec2(q.x+.5,.5)/vec2(192.,1632.),0.).r;
     color=vec4(raw,fixedValue,0.,1.);
    }`);
   gl.linkProgram(program);
   if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
   gl.useProgram(program);
   const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,192,1632,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
   // Flat unit radiance to the east, zero to the west. Only the X gradient
   // varies, so a single row can be used to inspect the interpolation.
   gl.texSubImage2D(gl.TEXTURE_2D,0,24,0,24,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(96).fill(255));
   gl.texSubImage2D(gl.TEXTURE_2D,0,144,0,48,1632,gl.RGBA,gl.UNSIGNED_BYTE,Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)));
   gl.drawArrays(gl.TRIANGLES,0,3);
   const rgb=new Uint8Array(24);gl.readPixels(0,0,6,1,gl.RGBA,gl.UNSIGNED_BYTE,rgb);
   if(gl.getError()!==gl.NO_ERROR)throw Error("Lighting test failed to draw");
   return Array.from({length:6},(_,i)=>[rgb[4*i],rgb[4*i+1]]);
  },{filter,encoded:Buffer.from(cuts).toString("base64")});
  console.log("Raw and filtered light levels",values);
  for(const i of [0,4]){
   assert(values[i][0]>100&&values[i][1]===0);
   assert(values[i+1][0]<155&&values[i+1][1]===255);
  }
  for(const i of [2,3])assert(Math.abs(values[i][0]-values[i][1])<=1&&values[i][1]>100);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
