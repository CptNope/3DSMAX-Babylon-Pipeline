// Use the isolated bridge created by browser.cjs, never a user's incoming folder.
const assert=require("node:assert/strict");
module.exports=async(browser,url,send)=>{
 const p=await browser.newPage({viewport:{width:1220,height:768}});
 const errors=[];p.on("pageerror",e=>errors.push(e.message));
 try{
  await p.goto(url+"#editor=1");
  await p.waitForFunction(()=>typeof current!=="undefined"&&current&&!busy&&editor.active()&&$("timeline").open);
  const rev=()=>p.evaluate(()=>current.revision);
  const before=await rev();
  await p.click("#sourceMode");
  await p.getByRole("button",{name:"Pause sync",exact:true}).click();
  send(.53);
  await p.waitForTimeout(3300);
  assert.equal(await rev(),before);
  await p.click("#sourceMode");
  await p.getByRole("button",{name:"Resume sync",exact:true}).click();
  await p.waitForFunction(r=>!busy&&current.revision>r,before);
  const second=await rev();
  await p.evaluate(()=>{orbit.alpha=1.63;});
  send(.91);
  await p.waitForFunction(r=>!busy&&current.revision>r,second);
  assert(await p.evaluate(()=>editor.active()&&$("timeline").open&&Math.abs(orbit.alpha-1.63)<.001));
  assert.match(await p.innerText("#sourceMode"),/Live/);
  assert.deepEqual(errors,[]);
  console.log("PASS • live editor pause, resume, two revisions, camera and open timeline");
 }finally{await p.close();}
};
