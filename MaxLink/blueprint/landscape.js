"use strict";
// Render-only additions for Blueprint House. None of these enter the authored
// scene container, the lightmap, the collision mesh or teleportation targets.
const landscape=(()=>{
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
        const tex=new B.DynamicTexture("Meadow sky",{width,height},scene,false);
        tex.wrapV=0;mat.albedoTexture=tex;
        const ctx=tex.getContext(),img=ctx.createImageData(width,height),data=img.data;
        const bands=new Float32Array(width*height/2),azimuth=new Float32Array(width);
        for(let i=0;i<width;i++){
            const a=tau*i/width;
            azimuth[i]=-.855*Math.cos(a)+.518*Math.sin(a);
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
            const horizon=evening?[251,220,205]:warm?[255,198,138]:grey?[224,232,232]:[222,237,248];
            const top=evening?[118,117,149]:warm?[68,103,156]:grey?[130,150,170]:[48,113,185];
            const white=evening?[182,159,176]:warm?[255,218,172]:grey?[244,246,245]:[255,255,255];
            const elevation=warm?.285:.66;
            // Below the horizon a solid haze color is sufficient.
            const packed=new Uint32Array(data.buffer);
            packed.fill((255<<24)|(horizon[2]<<16)|(horizon[1]<<8)|horizon[0],0,width*height/2);
            for(let j=height/2;j<height;j++){
                const row=j-height/2,h=Math.sin(row*Math.PI/height);
                const blend=clamp(Math.max(0,h)*1.45)**.7;
                const r=Math.sqrt(1-h*h)*Math.sqrt(1-elevation*elevation);
                for(let i=0;i<width;i++){
                    const index=row*width+i,off=(j*width+i)*4;
                    const dot=Math.max(0,azimuth[i]*r+h*elevation);
                    const haze=live||grey||evening?0:dot**7*(warm?72:39)+dot**180*82+dot**6800*235;
                    const value=bands[index]||0;
                    const coverage=clamp((value-(grey?.29:.485))*4.8)*clamp(h*9)*clamp((1.05-h)*2);
                    const shade=clamp((value-.49)*1.4+(value-(bands[index+width*3]??value))*.72);
                    for(let k=0;k<3;k++){
                        const base=lerp(horizon[k],top[k],blend);
                        const edge=white[k]-shade*(grey?145:80);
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
                const rgb=layer?[61,86,60]:[95,116,96];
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
            p.push(x,-2,z,x,10,z);uv.push(i/160,1,i/160,0);
            if(i<160)tri.push(k,k+1,k+2,k+1,k+3,k+2);
        }
        m.setVerticesData("position",p);m.setVerticesData("uv",uv);m.setIndices(tri);
        const mat=new B.PBRMaterial("Distant canopy",scene);
        mat.unlit=true;mat.albedoTexture=t;mat.transparencyMode=1;mat.backFaceCulling=false;
        m.material=mat;m.isPickable=false;m.isVisible=false;
        return m;
    }
    // Batches of folded grass blades, arching leaves and flower spikes.
    // Keep the grass approach and the measured paths clear.
    function border(compact){
        const rng=random(7724),pos=[],normal=[],colors=[],tri=[];
        function vertex(x,y,z,nx,ny,nz,c,k){
            pos.push(x,y,z);normal.push(nx,ny,nz);
            colors.push(c[0]*k,c[1]*k,c[2]*k,1);
        }
        const deep=[.041,.107,.027],sage=[.117,.201,.078],gold=[.32,.26,.098],violet=[.34,.17,.55];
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
        function flower(x,z,h,bright,base=level){
            const a=tau*rng(),dx=.10*Math.cos(a),dz=.10*Math.sin(a);
            blade(x,z,a,h,Math.hypot(dx,dz),.009,deep,base);
            const y=base+h-.014,white=[.98,.88,.66],c=bright?white:violet;
            for(let s=0;s<(compact?4:7);s++){
                const b=s*2.4+a,u=Math.cos(b),v=Math.sin(b);
                const w=bright?.037:.024,off=bright?0:s*.027;
                const i=pos.length/3;
                vertex(x+dx,y+off,z+dz,0,1,0,c,bright?.72:.52);
                for(const sign of [-1,1])vertex(x+dx+w*(u-sign*v*.76),y+off+.02,
                    z+dz+w*(v+sign*u*.76),u*.6,.8,v*.6,c,.78+.3*rng());
                vertex(x+dx+u*w*1.68,y+off+(bright?.005:.048),z+dz+v*w*1.68,0,1,0,c,1.28);
                tri.push(i,i+1,i+2,i+1,i+2,i+3);
            }
        }
        function tuft(x,z,h,width,kind){
            const c=kind===0?deep:kind===1?sage:gold;
            for(let i=0;i<(compact?9:21);i++){
                const a=tau*rng(),r=width*Math.sqrt(rng());
                blade(x+Math.cos(a)*r*.36,z+Math.sin(a)*r*.36,a,
                    h*(.66+.5*rng())*(1-.34*r/width),r,.004+.009*rng(),c);
            }
        }
        // Drifts follow the outside of the white pickets and turn the corner.
        for(const side of [-1,1]){
            const corner=side<0?7.48:10.35;
            for(let i=0;i<(corner+3.5)*7;i++){
                const d=1.12+i/7,turn=d>corner;
                const offset=.22+.23*rng()+.10*Math.cos(2*d);
                const x=side*(turn?corner+offset:d),z=turn?5.86-(d-corner):5.9+offset;
                const group=Math.sin(d*2.6+side*.8);
                tuft(x,z,.29+.25*rng()+group*.12,.22+.09*rng(),group>.55?1:group<-.6?2:0);
                if(group>-.55)for(let k=0;k<(compact?2:4);k++)
                    flower(x+.3*(rng()-.5),z+.27*(rng()-.5),.31+.37*rng(),group<.26);
                if(!compact&&i%2===0)
                    tuft(x+(turn?side*.21:0),z+(turn?0:.21),.15+.17*rng(),.17,i%3?0:1);
            }
            for(let i=0;i<59;i++){
                const z=6.55+i*.14,fade=1-(z-6.55)/11;
                const x=side*(1.08+.10*rng()+.04*Math.sin(z*2));
                tuft(x,z,(.13+.18*rng())*fade,.14+.05*rng(),i%9<5?1:0);
                if(i%5===0)flower(x,z,.29*fade,true);
            }
            for(let i=0;i<44;i++){
                const z=3.66+rng()*1.6,x=side*(1.3+rng()*(corner-2.1));
                // The front walk runs east from the steps. Leave room for bent blades.
                if(x<-.99||z>4.48)tuft(x,z,.16+.18*rng(),.2,1);
            }
        }
        // Sparse verge growth and taller seed heads under the orchard.
        for(const [x,z] of [[-8,-1],[10.5,2.2],[-17,2],[10,-5],[17,17],[-17,13],[-10,-12]]){
            for(let i=0;i<(compact?12:27);i++){
                const a=rng()*tau,r=.25+1.15*rng();
                const east=x+Math.cos(a)*r,north=z+Math.sin(a)*r;
                if(east>7.72&&(east<9.68||east>11.24||north> -3.98&&north< -1.88))continue;
                tuft(east,north,.24+.56*rng(),.34,i%5===0?2:i%2);
            }
        }
        // Smaller secondary growth softens the gaps between the large
        // perennials. Keep it in the same draw, outside the gate and path.
        if(!compact){
            function seed(x,z,h){
                const a=rng()*tau,u=Math.cos(a),v=Math.sin(a);
                const color=[.32,.32,.105];
                blade(x,z,a,h,.088,.0027,deep);
                for(let j=0;j<9;j++){
                    const t=j/9,b=a+2.4*j,q=Math.cos(b),s=Math.sin(b);
                    const tx=x+.088*u+.038*t*u,tz=z+.088*v+.038*t*v;
                    const y=level+h-.03+t*.114,i=pos.length/3;
                    vertex(tx,y,tz,u,.7,v,color,.78);
                    vertex(tx+.017*q-.005*s,y+.027,tz+.017*s+.005*q,q,.7,s,gold,.94);
                    vertex(tx+.017*q+.005*s,y+.027,tz+.017*s-.005*q,q,.7,s,gold,1.2);
                    vertex(tx+.025*q,y+.047,tz+.025*s,0,1,0,gold,1.33);
                    tri.push(i,i+1,i+2,i+2,i+1,i+3);
                }
            }
            for(const sign of [-1,1]){
                for(let j=0;j<85;j++){
                    const x=sign*(1.22+rng()*(sign<0?6.1:9)),z=6.17+rng()*.53;
                    const h=.36+.18*Math.sin(3*x)+rng()*.19;
                    if(j%3!==0)seed(x,z,h);
                    for(let k=0;k<26;k++){
                        const a=rng()*tau,r=.04+rng()*.18;
                        blade(x+Math.sin(a)*r*.42,z+Math.cos(a)*r*.42,a,
                            h*(.23+.54*rng()),r*.87,.003+.004*rng(),k%4?deep:sage);
                    }
                }
                // A strip of short lawn blades meets the entry walk.
                for(let j=0;j<775;j++){
                    const z=6.7+rng()*6.2,x=sign*(1.04+Math.pow(rng(),1.9)*5);
                    const patch=noise(x*2.3,z*2.3),a=tau*rng();
                    const tint=[.15+.08*patch,.26+.11*patch,.071];
                    for(let i=0;i<4;i++)
                        blade(x,z,a+i*2.4,.032+.036*patch*rng(),.018+rng()*.034,
                            .002+rng()*.003,tint);
                }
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
                    const edge=Math.min(Math.abs(z-6.25)+Math.max(0,Math.abs(x)-8.45),
                        z>3&&z<15?Math.abs(Math.abs(x)-1.1):10);
                    const variation=noise(x*.41,z*.41)*.27+noise(x*1.1,z*.9)*.09;
                    k=(.84+variation)*(1-.47*Math.exp(-edge*edge*3));
                    colors[j]*=.9;colors[j+2]*=1.09;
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
        let previous,owner;
        return {update(visible){
            if(owner!==active){ground();owner=active;}
            ridge.isVisible=visible;
            planting.isVisible=visible&&(!navigating||compact);
            const id=visual.preset(),live=renderTools.liveSun(),key=id+live;
            if(!visible||previous===key)return;
            previous=key;renderSky(id,live);
            const tint=id==="evening"?[.17,.22,.40]:id==="golden"?[.88,.61,.44]:id==="cloud"?[.82,.86,.93]:[1,1,1];
            ridge.material.albedoColor.set(...tint);terrain.albedoColor.set(...tint);
        }};
    }
    return {create};
})();
