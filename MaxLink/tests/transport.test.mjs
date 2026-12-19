import test from "node:test";
import assert from "node:assert/strict";
import {prepare, solve} from "../blueprint/transport.js";

// Floor on the lower boundary and a movable black partition. The wall cuts
// both solar and fixture visibility but contributes no reflected light.
const plane=(vertices,color,dx=0)=>({
 vertices,indices:[0,1,2,0,2,3],color,
 matrix:[1,0,0,0,0,1,0,0,0,0,1,0,dx,0,0,1]
});
const oak=plane([-6,0,-14,6,0,-14,6,0,3,-6,0,3],[.8,.36,.12]);
const wall=dx=>plane([0,0,-14,0,6,-14,0,6,3,0,0,3],[0,0,0],dx);
const lights=[[[.6,5,1],19]];
const cache=prepare([oak,wall(0)],lights);
const render=(params,scene=cache)=>solve(scene,{
 sun:[.8,.6,0],power:0,tint:[1,1,1],fixture:0,ambient:0,...params
});
function sample(pixels,x,y=.4,z=-5){
 const k=4*(Math.floor(4*(6+x))+96*(Math.floor(4*(3-z))+68*Math.floor(4*y)));
 return [...pixels.slice(k,k+4),...pixels.slice(k+192,k+196)];
}
test("floor at zero reflects colored sunlight upwards into the room",()=>{
 const noon=render({power:1,sun:[0,1,0]});
 assert.equal(noon.length,96*1632*4);
 const [r,g,b,a,,dy,,alpha]=sample(noon,1);
 assert.ok(r>g&&g>b&&b>20);
 assert.equal(a,255);assert.equal(alpha,255);
 assert.ok(dy<100,"light should arrive from below");
 assert.deepEqual(sample(render({}),1).slice(0,3),[0,0,0]);
 assert.deepEqual(sample(render({power:1,sun:[0,-1,0]}),1).slice(0,3),[0,0,0]);
});
test("turning the sun reverses the shadow, moving the wall changes it again",()=>{
 const east=render({power:1}),west=render({power:1,sun:[-.8,.6,0]});
 assert.ok(sample(east,1)[0]>sample(east,-1)[0]+50);
 assert.ok(sample(west,-1)[0]>sample(west,1)[0]+50);
 const moved=render({power:1},prepare([oak,wall(-2)],lights));
 assert.ok(sample(moved,-1)[0]>sample(east,-1)[0]+50);
});
test("fixture occlusion, sky transfer and surface absorption are independent",()=>{
 const lamp=render({fixture:1}),sky=render({ambient:1});
 assert.ok(sample(lamp,.5)[0]>10);
 assert.equal(sample(lamp,-.5)[0],0);
 assert.ok(sample(sky,-.5)[0]>0);
 const black=prepare([{...oak,color:[0,0,0]}],lights);
 assert.equal(sample(render({power:2,ambient:2,fixture:2},black),.5)[0],0);
});

test("a ceiling facing a lit floor receives more secondary light than its reverse",()=>{
 // Give a single sky-lit patch to a low probe, then let a second probe
 // see only its ceiling. No direct light reaches that ceiling.
 // Invert the readback row used by sample(), including exact cell edges.
 const at=(x,y,z)=>Math.floor((x+6)*4)+3264*Math.floor(y*4)+48*(67-Math.floor((3-z)*4));
 const floor=at(1,.4,-5),ceiling=at(1,1.4,-5),observer=at(1,1.9,-5);
 const links=new Int32Array(cache.links.length),sky=new Float32Array(cache.sky.length);
 const rays=links.length/sky.length;
 sky[floor]=1;
 links.fill(1,ceiling*rays,(ceiling+.5)*rays);
 links.fill(2,observer*rays,(observer+1)*rays);
 const surfaces=[null,{n:[0,1,0],origin:floor,color:[.8,.5,.3]},
  {n:[0,-1,0],origin:ceiling,color:[.75,.75,.75]}];
 const sampleCeiling=()=>sample(render({ambient:1},{...cache,links,sky,surfaces}),1,1.9)[0];
 const facing=sampleCeiling();
 surfaces[2].n=[0,1,0];
 assert.ok(facing>sampleCeiling()+50);
});

test("disk flux falls with distance, stops at a partition and emits downwards",()=>{
 const beam=(x,y)=>cache.lamps[Math.floor(4*(6+x))+48*36+3264*Math.floor(y*4)];
 assert.ok(beam(.6,.65)>beam(.6,.12)*2);
 assert.equal(beam(.6,1.4),0);
 assert.equal(beam(-.5,.5),0);
 assert.equal(cache.disk.length,48*1632*4);
});

test("probe interpolation respects off-center walls, doorways, ceilings and reversed north rows",()=>{
 const cut=(scene,x,y,z,axis)=>{
  const i=Math.floor((x+6)*4)+48*(67-Math.floor((z+14)*4)+68*Math.floor(y*4));
  return scene.cuts[4*i+axis];
 };
 const black=[0,0,0];
 // A thin wall at +5 cm falls 70% across the link from -12.5 to +12.5 cm.
 // A 1 m doorway has a lintel but no occluder below it.
 const section=(z,Z,h)=>plane([.05,h,z,.05,6,z,.05,6,Z,.05,h,Z],black);
 const a=prepare([section(-14,-6,0),section(-6,-5,2),section(-5,3,0),
  plane([-6,3,-14,6,3,-14,6,3,3,-6,3,3],black),
  plane([-6,0,-2.05,6,0,-2.05,6,6,-2.05,-6,6,-2.05],black)],[]);
 assert.equal(cut(a,-.125,1,-6.5,0),178);
 assert.equal(cut(a,-.125,1,-5.5,0),255);
 assert.equal(cut(a,-.125,2.5,-5.5,0),178);
 assert.equal(cut(a,1,2.875,-5.5,1),127);
 assert.equal(cut(a,1,1,-1.875,2),178);
 assert.equal(cut(a,1,1,-2.125,2),255);
});
