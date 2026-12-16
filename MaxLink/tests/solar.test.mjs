import test from "node:test";
import assert from "node:assert/strict";
import solar from "../site/study.js";

const site={lat:40.7128,lon:-74.006,offset:-4,day:"2026-06-21",north:0};
test("New York near solar noon in summer and winter",()=>{
    const summer=solar(site,777);
    const winter=solar({...site,offset:-5,day:"2026-12-21"},714);
    assert(Math.abs(summer.altitude-72.7)<.4);
    assert(Math.abs(winter.altitude-25.9)<.4);
    for(const s of [summer,winter]){
        assert(Math.abs(s.azimuth-180)<2);
        assert(s.direction[1]<0&&s.direction[2]<0);
    }
    assert(solar(site,0).altitude<0);
});
test("north offset rotates the light without changing geographic bearing",()=>{
    const a=solar(site,540),b=solar({...site,north:90},540);
    assert.equal(a.azimuth,b.azimuth);
    assert(a.direction[0]<0&&solar(site,1050).direction[0]>0);
    assert(Math.abs(a.direction[0]-b.direction[2])<1e-8);
    assert(Math.abs(a.direction[2]+b.direction[0])<1e-8);
});
test("leap day, polar day and polar night keep a finite unit vector",()=>{
    for(const lat of [-90,90])for(const day of ["2024-02-29","2024-06-21","2024-12-21"]){
        const s=solar({...site,day,lat},100);
        assert(Math.abs(Math.hypot(...s.direction)-1)<1e-8);
        if(day.includes("-06-"))assert.equal(s.altitude>0,lat>0);
        if(day.includes("-12-"))assert.equal(s.altitude>0,lat<0);
    }
});
