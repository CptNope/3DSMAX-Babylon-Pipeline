"use strict";
// Render-only additions for Blueprint House. None of these enter the authored
// scene container, the lightmap, the collision mesh or teleportation targets.
const landscape=(()=>{
    let skyMap,shadeMap;
    // Broad ground occlusion, separate from the sharp direct shadow map.
    // The 96 m field covers the lawn. Update on edits or sun changes.
    function groundShade(){
        const size=512,scale=size/96;
        shadeMap=new B.DynamicTexture("Ground shade",{width:size,height:size},scene,false,B.Texture.BILINEAR_SAMPLINGMODE);
        shadeMap.wrapU=shadeMap.wrapV=0;shadeMap.gammaSpace=false;
        const ctx=shadeMap.getContext();
        const patch=(x,z,rx,rz,angle,strength)=>{
            ctx.save();
            ctx.translate(size*.5+x*scale,size*.5+z*scale);
            ctx.rotate(angle);ctx.scale(rx*scale,rz*scale);
            const fade=ctx.createRadialGradient(0,0,0,0,0,1);
            fade.addColorStop(0,"rgba(0,0,0,"+strength+")");
            fade.addColorStop(.48,"rgba(0,0,0,"+strength*.62+")");
            fade.addColorStop(1,"rgba(0,0,0,0)");
            ctx.fillStyle=fade;ctx.fillRect(-1,-1,2,2);
            ctx.restore();
        };
        let last=-Infinity,previous="";
        return ()=>{
            const now=performance.now();
            if(now-last<240)return;
            last=now;
            const light=sun.direction;
            const direct=renderTools.liveSun()&&light.y<-.08;
            const parts=[],key=[direct,renderTools.portableMap(),...(direct?light.asArray():[])];
            for(const mesh of scene.meshes){
                const name=mesh.material?.name;
                if((name!=="Orchard bark"&&name!=="Azure SUV")||!mesh.isVisible||!mesh.isEnabled())continue;
                const m=mesh.getWorldMatrix().m;
                key.push(mesh.uniqueId,...m);
                parts.push(mesh);
            }
            const stamp=key.join(",");
            if(stamp===previous&&previous)return;
            previous=stamp;
            ctx.fillStyle="white";ctx.fillRect(0,0,size,size);
            for(const mesh of parts){
                const m=mesh.getWorldMatrix().m,x=m[12],z=m[14];
                if(mesh.material.name==="Azure SUV"){
                    const box=mesh.getBoundingInfo().boundingBox;
                    const depth=Math.max(.14,box.maximum.y-box.minimum.y);
                    const height=Math.max(0,box.minimumWorld.y-level-.52);
                    patch(x,z,(box.maximum.x-box.minimum.x)*.73,(box.maximum.z-box.minimum.z)*.69,
                        Math.atan2(m[2],m[0]),.85*Math.exp(-height/depth*4));
                }else{
                    const r=Math.hypot(m[0],m[2])*.0254*52;
                    const strength=Math.exp(-Math.max(0,m[13]-level)*1.6);
                    // Extend soft canopy shadows beyond the main shadow
                    // map. Fade out the approximation in the inner garden.
                    if(direct){
                        const h=Math.hypot(m[4],m[5],m[6])*1.5;
                        const dx=h*light.x/(-light.y),dz=h*light.z/(-light.y);
                        const fade=clamp((Math.hypot(x,z+6)-10)/7);
                        const k=fade*clamp(-light.y*4);
                        patch(x+dx,z+dz,r*1.15+.38*Math.hypot(dx,dz),r*.97,Math.atan2(dz,dx),.78*k);
                    }
                    patch(x,z,r,r,0,.57*strength);
                    patch(x,z,.32*r,.32*r,0,.7*strength);
                }
            }
            shadeMap.update(false);
        };
    }
    const tau=2*Math.PI,level=-.766;
    const clamp=n=>Math.max(0,Math.min(1,n));
    const lerp=(a,b,t)=>a+(b-a)*t;
    function random(seed){
        return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    }
    const rand=random(9027),grid=Float32Array.from({length:65536},rand);
    function noise(x,z){
        const i=Math.floor(x),j=Math.floor(z),a=x-i,b=z-j;
        const u=a*a*(3-2*a),v=b*b*(3-2*b);
        const r=(j&255)*256,s=((j+1)&255)*256,l=i&255,h=(i+1)&255;
        return lerp(lerp(grid[r+l],grid[r+h],u),lerp(grid[s+l],grid[s+h],u),v);
    }
    function cloud(x,z){
        let value=0,gain=.52;
        for(let k=0;k<5;k++){
            value+=gain*noise(x,z);
            const t=1.76*x+1.13*z;
            z=-1.13*x+1.76*z;x=t;gain*=.49;
        }
        return value;
    }
    // Project the upper hemisphere onto a cloud layer, so the horizon wraps
    // seamlessly. Reuse the density field when the lighting changes.
    function atmosphere(mat){
        const width=matchMedia("(pointer: coarse)").matches?1024:2048,height=width/2;
        const tex=new B.DynamicTexture("Meadow sky",{width,height},scene,true,B.Texture.TRILINEAR_SAMPLINGMODE);
        tex.wrapV=0;mat.albedoTexture=tex;skyMap=tex;
        const ctx=tex.getContext(),img=ctx.createImageData(width,height),data=img.data;
        const bands=new Float32Array(width*height/2),azimuth=new Float32Array(width);
        for(let i=0;i<width;i++){
            const a=tau*i/width;
            azimuth[i]=.382683*Math.cos(a)+.92388*Math.sin(a);
        }
        for(let j=0;j<height/2;j++){
            const p=j*Math.PI/height,r=1.75*Math.cos(p)/(.115+Math.sin(p));
            for(let i=0;i<width;i++){
                const a=tau*i/width;
                bands[j*width+i]=cloud(39+r*Math.cos(a),13+r*Math.sin(a)*1.25);
            }
        }
        return (id,live)=>{
            const warm=id==="golden",grey=id==="cloud",evening=id==="evening";
            const horizon=evening?[248,212,202]:warm?[255,198,138]:grey?[224,232,232]:[222,237,248];
            const top=evening?[135,144,182]:warm?[68,103,156]:grey?[130,150,170]:[48,113,185];
            const white=evening?[182,159,176]:warm?[255,218,172]:grey?[244,246,245]:[255,255,255];
            const elevation=warm?.285:.66;
            // Below the horizon a solid haze color is sufficient.
            const packed=new Uint32Array(data.buffer);
            packed.fill((255<<24)|(horizon[2]<<16)|(horizon[1]<<8)|horizon[0],0,width*height/2);
            for(let j=height/2;j<height;j++){
                const row=j-height/2,h=Math.sin(row*Math.PI/height);
                const blend=clamp(h*1.45)**.7;
                const r=Math.sqrt(1-h*h)*Math.sqrt(1-elevation*elevation);
                for(let i=0;i<width;i++){
                    const index=row*width+i,off=(j*width+i)*4;
                    const dot=Math.max(0,azimuth[i]*r+h*elevation);
                    const haze=live||grey||evening?0:dot**7*(warm?72:39)+dot**180*82+dot**6800*235;
                    const value=bands[index]||0;
                    const coverage=clamp((value-(grey?.29:.485))*4.8)*clamp(h*9)*clamp((1.05-h)*2);
                    const shade=clamp((value-.49)*1.4+(value-(bands[index+width*3]??value))*.72);
                    for(let k=0;k<3;k++){
                        // Warm eastern horizon fading into the cooler twilight dome.
                        const dusk=evening?clamp((h-.22*Math.cos(tau*i/width)-.05*Math.sin(tau*i/width))*1.3):blend;
                        const east=evening?Math.max(0,Math.cos(tau*i/width))**4*(1-dusk):0;
                        const base=lerp(horizon[k],top[k],dusk)+east*(k===0?6:32);
                        const edge=white[k]-shade*(grey?145:80)+east*42;
                        data[off+k]=lerp(base,edge,coverage)+haze*(warm?1-.27*k:1);
                    }
                    data[off+3]=255;
                }
            }
            ctx.putImageData(img,0,0);tex.update(false);
        };
    }
    // Two irregular bands of small silhouettes make the far trees a single draw call.
    function woodland(){
        const w=matchMedia("(pointer: coarse)").matches?2048:4096,h=256,t=new B.DynamicTexture("Woodland",{width:w,height:h},scene,true);
        const ctx=t.getContext(),rng=random(4402);
        for(let layer=0;layer<2;layer++){
            for(let x=0;x<w;x+=6+10*rng()){
                const z=layer*34+42+32*Math.sin(x*.009)+rng()*64;
                const radius=12+22*rng(),tone=Math.floor(rng()*15);
                const rgb=layer?[42,62,39]:[70,91,72];
                for(const offset of [-w,0,w]){
                    ctx.fillStyle="rgb("+rgb.map(n=>n+tone).join(",")+")";
                    ctx.fillRect(x+offset-radius*.6,z+radius,radius*1.2,h-z);
                }
                for(let k=0;k<88;k++){
                    const a=tau*rng(),r=radius*Math.sqrt(rng());
                    const u=x+Math.sin(a)*r,y=z+radius+1.6*Math.cos(a)*r;
                    const size=radius*(.06+.24*rng());
                    ctx.fillStyle="rgb("+rgb.map(n=>Math.round(n+tone+7*rng()+(z+radius-y)*.36)).join(",")+")";
                    for(const offset of [-w,0,w]){
                        if(u+offset+size<0||u+offset-size>w)continue;
                        ctx.beginPath();ctx.arc(u+offset,y,size,0,tau);ctx.fill();
                    }
                }
            }
        }
        // Vary the distant foliage at several scales and soften the dark edge
        // where the trees meet the rolling meadow.
        const foliage=ctx.getImageData(0,0,w,h),d=foliage.data;
        for(let y=0;y<h;y++)for(let x=0;x<w;x++){
            const i=4*(y*w+x);
            if(!d[i+3])continue;
            const amount=clamp((y-80)/125);
            const k=(rng()-.5)*14+32*(noise(x*.21,y*.16)-.5)+40*(noise(x*.061,y*.047)-.5);
            for(let c=0;c<3;c++)d[i+c]=lerp(d[i+c]+k,[81,102,62][c]+k*.6,amount);
        }
        ctx.putImageData(foliage,0,0);
        t.hasAlpha=true;t.wrapV=0;t.update(false);
        const m=new B.Mesh("Woodland edge",scene),p=[],uv=[],tri=[];
        for(let i=0;i<=160;i++){
            const a=tau*i/160,x=Math.cos(a)*53,z=Math.sin(a)*53-2,k=i*2;
            // The east meadow opens up behind the surveyed row of redbuds.
            const clearing=clamp((Math.cos(a)-.72)/.24);
            p.push(x,-2,z,x,14-10.8*clearing,z);uv.push(i/160,1,i/160,0);
            if(i<160)tri.push(k,k+1,k+2,k+1,k+3,k+2);
        }
        m.setVerticesData("position",p);m.setVerticesData("uv",uv);m.setIndices(tri);
        const mat=new B.PBRMaterial("Distant canopy",scene);
        mat.unlit=true;mat.albedoTexture=t;mat.transparencyMode=1;mat.backFaceCulling=false;
        m.material=mat;m.isPickable=false;m.isVisible=false;
        return m;
    }
    // Seeded meadow grass from the public placement schedule.
    // Keep the grass approach and the measured paths clear.
    function border(compact){
        const rng=random(7724),pos=[],normal=[],colors=[],tri=[];
        function vertex(x,y,z,nx,ny,nz,c,k){
            pos.push(x,y,z);normal.push(nx,ny,nz);
            colors.push(c[0]*k,c[1]*k,c[2]*k,1);
        }
        const deep=[.041,.107,.027],sage=[.117,.201,.078],gold=[.32,.26,.098];
        function blade(x,z,a,h,lean,w,c,base=level){
            const u=Math.cos(a),v=Math.sin(a),i=pos.length/3;
            const dx=u*lean,dz=v*lean,y=base-.012;
            const k=.64+.52*rng();
            vertex(x-v*w,y,z+u*w,.8*u,.6,.8*v,c,.21);
            vertex(x+v*w,y,z-u*w,.8*u,.6,.8*v,c,.22);
            vertex(x+dx*.31-v*w,y+h*.73,z+dz*.31+u*w,.6*u,.8,.6*v,c,k*.86);
            vertex(x+dx*.31+v*w,y+h*.73,z+dz*.31-u*w,.6*u,.8,.6*v,c,k);
            vertex(x+dx,y+h,z+dz,0,1,0,c,k*1.35);
            tri.push(i,i+1,i+2,i+1,i+3,i+2,i+2,i+3,i+4);
        }
        // Surveyed meadow clumps, in metres. Leave the south approach
        // open. The fence, garden beds and flowering shrubs are in the GLB.
        const meadow=/* meadow survey */[];
        for(const [x,z,h,r] of meadow){
            for(let j=0;j<(compact?21:58);j++){
                const a=tau*rng(),d=r*Math.sqrt(rng()),u=Math.cos(a),v=Math.sin(a);
                const height=h*(.58+.46*rng())*(1-.49*d/r);
                const c=j%7===0?gold:j%3?sage:deep;
                blade(x+u*d*.54,z+v*d*.54,a,height,d*.56,.003+rng()*.007,c);
                if(!compact&&j%6===0)blade(x+u*d,z+v*d,a,height*1.19,.038,.002,gold);
            }
        }
        const mesh=new B.Mesh("Meadow planting",scene);
        mesh.setVerticesData("position",pos);mesh.setVerticesData("normal",normal);
        mesh.setVerticesData("color",colors,false,4);mesh.setIndices(tri);
        const mat=mesh.material=new B.PBRMaterial("Garden perennials",scene);
        mat.backFaceCulling=false;mat.metallic=0;mat.roughness=.91;
        mesh.receiveShadows=true;mesh.isPickable=false;mesh.isVisible=false;
        return mesh;
    }
    function ground(){
        for(const m of active.meshes){
            const lawn=m.name.includes("Lawn"),brick=m.name.startsWith("Honed brick"),bark=m.name==="Orchard trunks";
            if(!(lawn||brick||bark)||!m.isVerticesDataPresent("color"))continue;
            const p=m.getVerticesData("position"),colors=m.getVerticesData("color",true,true);
            const stride=colors.length/(p.length/3);
            for(let i=0,j=0;i<p.length;i+=3,j+=stride){
                const x=p[i],z=p[i+2],y=p[i+1];
                let k;
                if(lawn){
                    const edge=Math.abs(z-6.25)+Math.max(0,Math.abs(x)-8.45);
                    const garden=x>-9.85&&x<10.37&&z<5.76&&z>-12.22;
                    const variation=noise(x*.41,z*.41)*.42+noise(x*1.1,z*.9)*.18;
                    k=(.71+variation)*(1-.47*Math.exp(-edge*edge*3));
                    colors[j]*=garden?.54:1.08;colors[j+1]*=garden?1.1:1.04;colors[j+2]*=garden?.67:1.22;
                }else if(brick){
                    k=.73+.35*noise(x*7,z*6)+.07*noise(x*46,z*67);
                }else{
                    k=(.56+.68*noise(x*23,z*21))*(.55+.45*clamp(y-level));
                }
                for(let n=0;n<3;n++)colors[j+n]=Math.min(1,colors[j+n]*k);
            }
            m.setVerticesData("color",colors,false,stride);
        }
    }
    function create(sky,terrain){
        const renderSky=atmosphere(sky),ridge=woodland();
        const compact=matchMedia("(pointer: coarse)").matches;
        const planting=border(compact);
        const shade=!compact&&engine.webGLVersion>=2?groundShade():null;
        let previous,owner;
        return {update(visible){
            if(owner!==active){ground();owner=active;}
            if(visible&&shade&&renderTools.studio()&&!navigating)shade();
            ridge.isVisible=visible;
            planting.isVisible=visible&&(!navigating||compact);
            const id=visual.preset(),live=renderTools.liveSun(),key=id+live;
            if(!visible||previous===key)return;
            previous=key;renderSky(id,live);
            const tint=id==="evening"?[.17,.22,.40]:id==="golden"?[.88,.61,.44]:id==="cloud"?[.82,.86,.93]:[1,1,1];
            ridge.material.albedoColor.set(...tint);terrain.albedoColor.set(...tint);
        }};
    }
    return {create,sky:()=>skyMap,shade:()=>shadeMap};
})();
