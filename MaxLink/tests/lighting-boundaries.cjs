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
 const diagonal=(x,slope)=>[-.005,.005].map(offset=>{
  const mesh=wall(-4.75,-3.25);
  for(let i=0;i<12;i+=3)mesh.vertices[i]=x+.047+offset+slope*(mesh.vertices[i+2]+4);
  return mesh;
 });
 const {cuts,planes}=prepare([wall(-14,-6),wall(-6,-5,2),wall(-5,3),...diagonal(2,1),...diagonal(-2,-.5)],[]);
 const browser=await chromium.launch({channel:"chrome",args:["--enable-unsafe-swiftshader"]});
 try{
  const p=await browser.newPage();
  const values=await p.evaluate(({filter,encoded,partitions})=>{
   const canvas=document.createElement("canvas");canvas.width=10;canvas.height=1;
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
     if(pixel>=6)p=vec3(6.+(pixel<8?2.:-2.)+.047+x,1.,7.)*4.-.5;
     vec3 q=mlRoomCoord(p);
     float raw=textureLod(mlDiffuse,(p.xz+vec2(.5,68.*floor(p.y)+.5))/vec2(240.,1632.),0.).r;
     float fixedValue=mlRead(mlFootprint(p,q,int(floor(p.y))),0.).r;
     color=vec4(raw,fixedValue,0.,1.);
    }`);
   gl.linkProgram(program);
   if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
   gl.useProgram(program);
   const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   const data=new Uint8Array(240*1632*4);
   for(let row=0;row<1632;row++)for(let i=0;i<48;i++){
    const x=(i+.5)*.25-6,z=3-((row%68)+.5)*.25;
    const edge=x>1?2+.047+(z+4):x< -1?-2+.047-.5*(z+4):0;
    data[4*(row*240+i)]=x>edge?255:0;
   }
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,240,1632,0,gl.RGBA,gl.UNSIGNED_BYTE,data);
   gl.texSubImage2D(gl.TEXTURE_2D,0,192,0,48,1632,gl.RGBA,gl.UNSIGNED_BYTE,Uint8Array.from(atob(partitions),c=>c.charCodeAt(0)));
   gl.texSubImage2D(gl.TEXTURE_2D,0,144,0,48,1632,gl.RGBA,gl.UNSIGNED_BYTE,Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)));
   gl.drawArrays(gl.TRIANGLES,0,3);
   const rgb=new Uint8Array(40);gl.readPixels(0,0,10,1,gl.RGBA,gl.UNSIGNED_BYTE,rgb);
   if(gl.getError()!==gl.NO_ERROR)throw Error("Lighting test failed to draw");
   return Array.from({length:10},(_,i)=>[rgb[4*i],rgb[4*i+1]]);
  },{filter,partitions:Buffer.from(planes).toString('base64'),encoded:Buffer.from(cuts).toString("base64")});
  console.log("Raw and filtered light levels",values);
  assert.deepEqual(values.slice(6).map(x=>x[1]),[0,255,0,255]);
  for(const i of [0,4]){
   assert(values[i][0]>100&&values[i][1]===0);
   assert(values[i+1][0]<155&&values[i+1][1]===255);
  }
  for(const i of [2,3])assert(Math.abs(values[i][0]-values[i][1])<=1&&values[i][1]>100);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
