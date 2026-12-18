"use strict";
// Public Blueprint House only. Material names and metre coordinates refer to
// the specific reconstruction checked by publish.py.
const interior=(()=>{
    function coverlet(){
        // Small repeating herringbone with a pair of selvedge stripes.
        const size=512,cloth=new B.DynamicTexture("Woven ticking",size,scene,true);
        const ctx=cloth.getContext(),pixels=ctx.createImageData(size,size);
        let seed=1765;
        const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296-.5);
        const warp=Array.from({length:size},()=>noise()*15);
        for(let y=0;y<size;y++){
            const thread=noise()*10;
            for(let x=0;x<size;x++){
                const u=x%64,v=u<32?u:63-u,d=Math.abs(x%256-128);
                const stripe=d<6||d>10&&d<13;
                const yarn=(y+v)%8<4?12:-12;
                const t=(stripe?235:181)+thread+warp[x]+noise()*28+yarn;
                const i=(size*y+x)*4;
                pixels.data[i]=t+(stripe?12:0);
                pixels.data[i+1]=t+12;
                pixels.data[i+2]=t+17;
                pixels.data[i+3]=255;
            }
        }
        cloth.wrapU=cloth.wrapV=1;
        ctx.putImageData(pixels,0,0);cloth.update(false);
        return cloth;
    }
    function textile(m){
        if(m.name==="rough_linen"){
            if(m.albedoColor.r<.4){
                m.name="Indigo coverlet";
                m.albedoTexture=coverlet();
                m.albedoColor.set(.16,.265,.285);
            }else{
                m.name="Flax linen";
                m.albedoColor.set(2.35,1.65,1.04);
            }
        }else if(m.name==="sofa_03"||m.name==="sofa_03_fringe"){
            if(m.name==="sofa_03")m.albedoColor.set(.78,.686,.557);
            else m.albedoColor.set(.375,.267,.16);
        }else return;
        m.roughness=.87;
        m.albedoTexture.anisotropicFilteringLevel=4;
        if(m.bumpTexture){
            // Keep the grain registered with the colour without changing
            // other users of the embedded normal.
            const n=m.bumpTexture=m.bumpTexture.clone();
            n.uScale=m.albedoTexture.uScale;n.vScale=m.albedoTexture.vScale;
            n.level=.46;n.anisotropicFilteringLevel=4;
        }
        if(m.sheen){
            m.sheen.isEnabled=true;m.sheen.intensity=.13;
            m.sheen.color.set(.83,.74,.63);
        }
    }
    // Furniture has no second UV set. Approximate bounce on these pieces
    // once, without attaching extra point lights to the mobile render loop.
    const sources=[
        [[-4.4,1.98,-1.65],[-4.4,1.98,-3.2],[-3,2.35,-2.1],[3.35,2.35,-1.53],
         [4.38,1.43,-3.7],[-.7,1.6,.27],[.7,1.6,.27],[-1,2.35,-9.9],[3,2.35,-8]],
        [[-2.07,4.03,-10.83],[-2.07,4.03,-8.62],[0,5.38,-9.76],[-4.28,4.18,-3.24],
         [-1.81,4.18,-3.24],[1.81,4.18,-2.61],[4.28,4.18,-2.61],[0,5.35,-6]]
    ];
    function bounce(owner){
        const walls=new Set(current.bakedLight.receivers.map(r=>r.name)),pieces=[];
        for(const m of owner.meshes){
            const mat=m.material;
            if(!mat||mat.unlit||mat.alpha<1||m.sourceMesh||m.instances?.length||walls.has(m.name)||
               m.isVerticesDataPresent("color")||!m.getTotalVertices()||
               !/^(Natural linen|Ivory canvas|Linen cushions|Linen sofa|Sage oak|Walnut platform|Oak nightstand|Stoneware|Oatmeal|Stonewashed|Willow|Honey oak|Armchair|Juniper|Paper|Stained|Painted|Joinery|Finish|sofa_|modern_|dining_|potted_|Flax|Indigo|marble_|Millwork|Aged brass|oak_|brick_)/.test(mat.name))continue;
            const world=m.computeWorldMatrix(true),pos=m.getVerticesData("position");
            const rgba=new Float32Array(m.getTotalVertices()*4),p=new V();
            for(let i=0,j=0;i<pos.length;i+=3,j+=4){
                V.TransformCoordinatesFromFloatsToRef(pos[i],pos[i+1],pos[i+2],world,p);
                let f=0;
                for(const [x,y,z] of sources[Number(p.y>3)])
                    f+=1/(.35+(x-p.x)**2+(y-p.y)**2+(z-p.z)**2);
                f=Math.min(4,f);
                rgba[j]=1.28+f;rgba[j+1]=1.1+.41*f;rgba[j+2]=.86+.08*f;rgba[j+3]=1;
            }
            m.setVerticesData("color",rgba,false,4);
            pieces.push(m);
        }
        return pieces;
    }
    // Soft grounding in the outdoor camera and under large furnishings.
    // One batched mesh, no light per object. Project into each source mesh's
    // floor plane so that a moved, scaled or deleted object keeps its shadow.
    // A top-down footprint is too wide for open frames. Cluster the lowest
    // mesh vertices in local space to find actual feet, including splayed legs.
    function feet(source){
        const box=source.getBoundingInfo().boundingBox,points=source.getVerticesData("position");
        const scale=source.scaling;
        const sx=Math.abs(scale.x),sy=Math.abs(scale.y),sz=Math.abs(scale.z);
        const groups=[];
        for(let i=0;i<points.length;i+=3){
            if((points[i+1]-box.minimum.y)*sy>.025)continue;
            const x=points[i],z=points[i+2];
            let g=groups.find(a=>Math.hypot((a.cx-x)*sx,(a.cz-z)*sz)<.092);
            if(!g){
                if(groups.length===8)return [];
                groups.push(g={cx:x,cz:z,x0:x,x1:x,z0:z,z1:z});
            }
            g.x0=Math.min(g.x0,x);g.x1=Math.max(g.x1,x);
            g.z0=Math.min(g.z0,z);g.z1=Math.max(g.z1,z);
            g.cx=(g.x0+g.x1)/2;g.cz=(g.z0+g.z1)/2;
        }
        if(groups.length<2||!sx||!sz)return [];
        return groups.map(g=>({cx:g.cx,cz:g.cz,x:.052/sx+(g.x1-g.x0)*.72,z:.052/sz+(g.z1-g.z0)*.72}));
    }
    function contactPass(owner){
        const props=owner.meshes.filter(m=>m.name==="Prop"&&m.getTotalVertices());
        const footprints=[];
        for(const {label,props:ids} of current.objects){
            if(!ids.length||!/(armchair|Sofa|Table|Dining Bowl|Dining Chair|Rocker|Porch Chair|Living Plant|Snake plant| Bed$|ClawTub|Woodstove|GasStove|Log basket|Blue SUV| Cabinet|^Yard )/.test(label))continue;
            // The maple tabletop and its leg assembly have separate materials.
            const source=props[ids[label==="Dining Table"?1:0]],tree=source?.material?.name==="Orchard bark",car=label==="Yard Blue SUV";
            if(!source||label==="Yard Drive and lane"||label==="Yard Garage apron")continue;
            const box=source.getBoundingInfo().boundingBox;
            const shrub=source.material?.name.startsWith("Border ");
            const lift=car?.009:tree?.004:label.includes("Main Bed")||label.includes("Sofa")?-.04:.003;
            const bowl=label==="Dining Bowl";
            const x=shrub?.78:tree?.96:box.extendSize.x*(bowl?1.2:car?1.65:1.55);
            const z=shrub?.78:tree?.98:box.extendSize.z*(bowl?1.2:car?1.32:1.6);
            const y=tree?0:box.minimum.y;
            const patch={source,cx:box.center.x,cz:box.center.z,x,y,z,lift,tree,shrub,car,label};
            const pads=/(armchair|Sofa|Table|Dining Chair|Porch Chair|ClawTub|Woodstove| Cabinet)/.test(label)?feet(source):[];
            footprints.push({...patch,opacity:pads.length ? .48 : 1});
            // Tire patches use the fitted body's metre coordinates. They
            // rotate with the vehicle and inherit the sloping apron transform.
            if(car)for(const side of [-1,1])for(const axle of [-1,1])
                footprints.push({...patch,cx:side*.861,cz:axle*1.46,x:.26,z:.34,opacity:1.4});
            for(const pad of pads)footprints.push({...patch,...pad,opacity:.9});
        }
        if(!footprints.length)return;
        const shadow=new B.Mesh("Soft floor contact",scene);
        const tex=new B.DynamicTexture("Penumbra",128,scene,true),ctx=tex.getContext();
        const g=ctx.createRadialGradient(64,64,0,64,64,64);
        for(const [t,a] of [[0,.68],[.39,.53],[.62,.23],[.82,.064],[1,0]])g.addColorStop(t,"rgba(0,0,0,"+a+")");
        ctx.fillStyle=g;ctx.fillRect(0,0,128,128);tex.hasAlpha=true;tex.update(false);
        const m=shadow.material=new B.StandardMaterial("Ground contact",scene);
        m.disableLighting=true;m.diffuseTexture=tex;m.useAlphaFromDiffuseTexture=true;
        m.disableDepthWrite=true;m.backFaceCulling=false;m.alpha=.8;
        shadow.isPickable=false;shadow.alwaysSelectAsActiveMesh=true;
        const pos=new Float32Array(footprints.length*12),uv=[],tri=[],colors=[];
        for(let i=0;i<footprints.length*4;i+=4){
            for(let j=0;j<4;j++)colors.push(1,1,1,footprints[i/4].opacity*.84);
            uv.push(0,0,1,0,1,1,0,1);tri.push(i,i+1,i+2,i,i+2,i+3);
        }
        shadow.setVerticesData("color",colors,false,4);shadow.hasVertexAlpha=true;
        shadow.setVerticesData("uv",uv);shadow.setVerticesData("position",pos,true);shadow.setIndices(tri);
        const point=new V();
        scene.onBeforeRenderObservable.add(()=>{
            shadow.isVisible=owner===active&&renderTools.studio()&&!scene.clipPlane;
            if(!shadow.isVisible)return;
            let i=0,dirty=false;
            for(const {source,cx,cz,x,y,z,lift,tree,shrub,car,label} of footprints){
                const on=source.isEnabled()&&source.isVisible;
                const matrix=source.getWorldMatrix();
                for(let k=0;k<4;k++){
                    const u=(k===0||k===3)?-1:1,v=k<2?-1:1;
                    V.TransformCoordinatesFromFloatsToRef(cx+u*x,y,cz+v*z,matrix,point);
                    if(!on)point.set(0,0,0);
                    else if(tree)point.y=-.761;
                    // Mulch is 29.4 inches below the ground-floor datum.
                    else if(shrub)point.y=-.744;
                    else if(label.startsWith('Porch ')&&point.y<0)point.y=-.022;
                    else if(!car&&point.y<.20)point.y=label.includes("Living Table")?.025:.006;
                    else if(!car&&point.y>3&&point.y<3.23)point.y=3.062;
                    else point.y+=lift;
                    for(const value of [point.x,point.y,point.z]){
                        if(pos[i]!==Math.fround(value))dirty=true;
                        pos[i++]=value;
                    }
                }
            }
            if(dirty)shadow.updateVerticesData("position",pos);
        });
    }
    // Only render the nearest visible vanity in desktop Studio. One shared
    // reflection target, never rendered recursively or during an XR session.
    function vanityMirrors(owner){
        if(!B.MirrorTexture||engine.webGLVersion<2||matchMedia("(pointer: coarse)").matches)return;
        const backing=owner.meshes.find(m=>m.name==="Joinery metal");
        const mirrors=[
            [43.25,306.5,187.22,33.7,0,1],
            [106.2,131.7,185.22,33.7,0,-1],
            [90.3,394.5,62.75,39.2,-1,0]
        ].map(([x,n,h,height,nx,nz])=>{
            const plane=B.CreatePlane("Vanity reflection",{width:20.65*.0254,height:(height-.05)*.0254},scene);
            const normal=new V(nx,0,nz);
            plane.position.set(x*.0254,h*.0254,-n*.0254).addInPlace(normal.scale(.001));
            plane.rotation.y=nx?Math.PI/2:0;
            plane.isPickable=false;plane.isVisible=false;
            plane.computeWorldMatrix(true);
            return {plane,normal};
        });
        let mirror,material;
        const observer=scene.onBeforeRenderObservable.add(()=>{
            const camera=scene.activeCamera;
            const on=owner===active&&backing?.isVisible&&backing.isEnabled()&&
                (camera===walk||camera===orbit)&&renderTools.studio()&&
                !scene.clipPlane&&!navigating&&!study.visible()&&!audit.running()&&
                $("look").value==="hdr"&&$("toolOptions").hidden;
            let nearest,limit=2.8;
            for(const m of mirrors){
                m.plane.isVisible=false;
                if(!on)continue;
                const eye=camera.globalPosition.subtract(m.plane.position);
                if(eye.length()>=limit||V.Dot(eye,m.normal)<.06||!camera.isInFrustum(m.plane))continue;
                nearest=m;limit=eye.length();
            }
            if(!nearest)return;
            if(!mirror){
                mirror=new B.MirrorTexture("Vanity glass",512,scene,true);
                mirror.level=.89;
                mirror.renderListPredicate=m=>!mirrors.some(v=>m===v.plane)&&m.isVisible&&m.isEnabled()&&m.getTotalVertices()>0;
                material=new B.StandardMaterial("Vanity silver",scene);
                material.disableLighting=true;material.backFaceCulling=false;
                material.diffuseColor=B.Color3.Black();material.reflectionTexture=mirror;
            }
            const {plane,normal}=nearest;
            mirror.mirrorPlane=B.Plane.FromPositionAndNormal(plane.position,normal.scale(-1));
            plane.material=material;plane.isVisible=true;
        });
        backing?.onDisposeObservable.addOnce(()=>{
            scene.onBeforeRenderObservable.remove(observer);
            for(const m of mirrors)m.plane.dispose();
            material?.dispose();mirror?.dispose();
        });
    }
    function install(owner){
        vanityMirrors(owner);
        radiance.install();
        contactPass(owner);
        for(const mat of owner.materials){
            textile(mat);
            if(mat.name==="Ivory canvas")mat.albedoColor.set(2.53,1.53,.83);
            if(mat.name==="Linen cushions")mat.albedoColor.set(1.59,1.17,.85);

            if(mat.name==="Earth")mat.albedoColor.scaleInPlace(.33);
            if(mat.name==="Juniper")mat.albedoColor.set(.18,.091,.051);
            if(mat.name==="Bound woven rug"){
                mat.albedoColor.set(.36,.25,.18);
                mat.roughness=.96;
                mat.environmentIntensity=.65;
            }
            if(mat.name==="Zinc roof"){
                mat.environmentIntensity=.84;
                mat.specularIntensity=.93;
                mat.albedoTexture.anisotropicFilteringLevel=4;
                mat.bumpTexture.anisotropicFilteringLevel=4;
            }
            if(mat.name==="Hearth brick")mat.albedoColor.set(.66,.53,.42);
            if(mat.name==="Fireplace clay")mat.albedoColor.multiplyInPlace(new B.Color3(.67,.69,.56));
            if(mat.name==="Stained fir")mat.albedoColor.multiplyInPlace(new B.Color3(1.47,1.89,1.75));
            if(mat.name==="Ivory voile"){
                // Folded translucent panels share one mesh. Draw the nearest fold
                // into depth first so triangle order cannot show through as stripes.
                mat.needDepthPrePass=true;
                mat.albedoColor.set(2.25,1.89,1.43);
                mat.bumpTexture=mat.bumpTexture?.clone()||null;
                if(mat.bumpTexture)mat.bumpTexture.level=.16;
                mat.twoSidedLighting=true;
                mat.emissiveColor.set(.14,.115,.095);
            }
            if(mat.name==="Terry cotton")mat.albedoColor.set(1.95,1.37,.83);
            if(mat.name==="Hand towel rail")mat.albedoColor.set(.87,.79,.67);
            if(["Rain shower set","Nickel paper holder"].includes(mat.name)){
                mat.environmentIntensity=1.72;
                mat.roughness=.76;
            }
            if(mat.name==="Polished nickel")mat.metallic=.78;
            if(mat.name==="Stonewashed flax")mat.environmentIntensity=.7;
            if(mat.name==="Sage coverlet"){
                mat.albedoColor.set(.48,.32,.21);mat.environmentIntensity=.68;mat.roughness=.94;
            }
            if(mat.name==="Glass bedside lamp"||mat.name==="Bronze floor lamp"){
                mat.emissiveTexture=mat.albedoTexture;
                mat.emissiveColor.set(.38,.26,.12);
            }
            if(["Stainless","Polished nickel","Steel gas range","Brushed steel refrigerator"].includes(mat.name))mat.environmentIntensity=1.85;
            if(mat.name==="Dark walnut")mat.environmentIntensity=.6;
            if(["Natural linen","Ivory canvas","Linen cushions","Linen sofa","Stonewashed flax","Oatmeal wool"].includes(mat.name)){
                mat.roughness=.91;
                const wool=mat.name==="Oatmeal wool",linen=mat.name==="Natural linen";
                mat.sheen.isEnabled=true;
                mat.sheen.intensity=wool ? .19 : linen ? .16 : .105;
                mat.sheen.roughness=wool ? .78 : .58;
                mat.sheen.color.set(.91,.79,.66);
            }
            if(mat.name==="Cotton ticking"){
                mat.albedoColor.set(2.06,1.51,.93);
                mat.roughness=.96;
                mat.environmentIntensity=.48;
            }
            if(mat.name==="Stonewashed flax")mat.albedoColor.set(.86,.57,.35);
            if(mat.name==="Oatmeal wool")mat.albedoColor.set(.89,.62,.41);
            if(mat.name==="Natural linen"){
                mat.albedoColor.set(.83,.87,.89);
                if(mat.bumpTexture)mat.bumpTexture.level=.16;
                mat.albedoTexture.anisotropicFilteringLevel=4;
            }
            if(mat.name==="Citrus centerpiece")mat.albedoColor.set(.86,.78,.69);
            if(mat.name==="Oak dresser")mat.albedoColor.set(1.08,.94,.81);
            if(mat.name==="Oak drawer fronts")mat.albedoColor.multiplyInPlace(new B.Color3(1.48,1.28,1.18));
            if(["Carriage lantern","Bell sconce","Front load washer"].includes(mat.name)){
                mat.environmentIntensity=1.36;
                mat.roughness=.82;
            }
            if(mat.name==="Cast iron stove"){mat.environmentIntensity=.46;mat.roughness=.86;}
            if(mat.name==="Linen sofa")mat.albedoColor.set(.94,.92,.88);
            if(mat.name==="Wicker porch chair")mat.albedoColor.set(1.47,1.31,1.13);
            if(mat.name==="Stoneware trio")mat.albedoColor.set(.75,.72,.75);
            if(mat.name==="Privacy glass"||mat.name==="Cabin glass")mat.environmentIntensity=.58;
            if(mat.name==="Fiddle leaf fig")mat.albedoColor.set(.68,.73,.54);
            if(mat.name==="Azure SUV")mat.environmentIntensity=.92;
        }
        const fire=owner.materials.find(m=>m.name==="Cast iron stove").emissiveColor;
        const shades=owner.materials.filter(m=>["Schoolhouse opal","Bronze sconce"].includes(m.name));
        const cladding=owner.materials.find(m=>m.name==="Clapboard");
        // Preserve highlight detail on white siding lit by the exterior atlas.
        const siding=cladding.albedoColor.scale(.72);
        const zinc=owner.materials.find(m=>m.name==="Zinc roof");
        const patina=zinc.albedoColor.clone();
        const exterior=owner.materials.filter(m=>["Carriage lantern","Bell sconce"].includes(m.name));
        const fixtures=owner.materials.filter(m=>["Walnut ceiling fan","Reading opal","Recessed downlight"].includes(m.name));
        const pendant=owner.materials.find(m=>m.name==="Pleated pendant");
        const coal=fire.clone();
        let pieces;
        document.addEventListener("bakechange",e=>{
            const lit=e.detail==="evening";
            cladding.albedoColor.copyFrom(siding);
            zinc.albedoColor.copyFrom(patina);
            if(lit)zinc.albedoColor.multiplyInPlace(new B.Color3(1.2,1.14,1.18));
            if(lit)cladding.albedoColor.multiplyInPlace(new B.Color3(1.51,1.08,.84));
            for(const fixture of exterior)fixture.emissiveColor.set(...(lit?[5.3,2.8,1.1]:[.32,.23,.13]));
            for(const fixture of fixtures)fixture.emissiveColor.set(...(lit?[3.4,2.12,1.08]:[.87,.69,.44]));
            pendant.emissiveColor.set(...(lit?[1.46,.87,.36]:[.28,.19,.105]));
            for(const shade of shades)shade.emissiveColor.set(...(lit?[3.6,2.1,1.12]:[1.65,1.22,.85]));
            if(lit){
                fire.set(.014,.006,.002);
                pieces??=bounce(owner);
            }else{
                fire.copyFrom(coal);
            }
            for(const mesh of pieces||[])mesh.useVertexColors=lit;
        });
    }
    return {install};
})();
