"use strict";
// Supplement the surface lightmaps with light that follows edited furniture.
// The samples in bounce.png store openness, sky visibility and local fixtures.
// All positions are in metres in the reviewed Blueprint coordinate system.
const radiance=(()=>{
    const B=BABYLON;
    if(!B.MaterialPluginBase)return {install(){}};
    let map,pass="off";
    const desktop=!matchMedia("(pointer: coarse)").matches;
    const fragment=`
#ifndef UNLIT
if(mlBounce.x>0.5){
    vec3 p=vPositionW;
    vec3 q=p+normalW*.145;
    vec3 grid=vec3(q.x+6.,q.y,3.-q.z)*4.-.5;
    vec3 cell=clamp(grid,vec3(0.),vec3(47.,23.,67.));
    // Explicit level zero prevents anisotropic taps from crossing slice boundaries.
    float slice=min(22.,floor(cell.y));
    vec2 uv=vec2((cell.x+.5)/48.,(cell.z+.5+slice*68.)/1632.);
    vec4 field=mix(textureLod(mlVolume,uv,0.),textureLod(mlVolume,uv+vec2(0.,1./24.),0.),cell.y-slice);
    float local=1.-smoothstep(0.,2.,length(grid-cell));
    float night=mlBounce.y;
    float sky=field.g;
    float lamp=field.b*field.b*field.b;
    float openSpace=clamp(field.r,0.,1.);
    // Use the stepped footprint of the house to keep the two verandas separate.
    float north=-q.z;
    float wing=mix(4.86,2.52,smoothstep(4.85,5.15,north));
    wing+=.87*smoothstep(.32,1.,north)*(1.-smoothstep(2.35,3.05,north))*(1.-smoothstep(2.7,3.,q.y));
    wing+=1.95*smoothstep(3.8,4.85,north)*(1.-smoothstep(5.7,7.,north))*(1.-smoothstep(2.6,3.,q.y));
    float room=local*smoothstep(-.04,.18,north)*(1.-smoothstep(12.,12.34,north))*
        (1.-smoothstep(wing-.14,wing+.14,q.x))*smoothstep(-5.05,-4.6,q.x);
    float downstairs=1.-smoothstep(2.8,3.15,q.y);
    float lounge=(1.-smoothstep(-1.6,.2,p.x))*downstairs*(1.-smoothstep(4.2,5.15,north));
    float kitchen=smoothstep(.75,2.4,p.x)*downstairs*(1.-smoothstep(5.55,6.9,north));
    float bath=smoothstep(.3,1.6,p.x)*(1.-downstairs)*(1.-smoothstep(7.55,8.6,north));
    float shade=1.-smoothstep(.12,.65,sky);
    vec3 day=mix(vec3(1.01,.82,.65),vec3(.65,.42,.245),lounge);
    day=mix(day,vec3(1.64,1.26,.99),kitchen);
    day=mix(day,vec3(.94,.79,.56),bath);
    day*=.84+.63*sky+.24*max(0.,normalW.y);
    // Dilute the warm bounce as the surface approaches a window.
    day+=sky*vec3(.52,.59,.64);
    day+=bath*vec3(.22,.18,.12);
    day+=smoothstep(7.6,8.5,north)*(1.-downstairs)*vec3(.18,.16,.14);
    // Gathered skylight reaches inward from visible floors and reveals.
    // Favor shaded surfaces and fade out before the evening preset.
    float reflected=max(0.,(field.a*255.-64.)/191.);
    float diffuse=reflected*(1.-.64*sky)*smoothstep(.35,.88,openSpace);
    day+=diffuse*vec3(.86,.64,.40)*(.64+.92*kitchen+.35*(1.-downstairs));
    // Preserve shadow detail under worktops where upper and lower cabinets meet.
    day+=kitchen*vec3(.15,.10,.06);
    day+=kitchen*vec3(.32,.24,.17)*max(0.,-normalW.y);
    vec3 gain=mix(day,vec3(.87,.71,.60)+sky*.35,night);
    gain*=mix(.42,1.,smoothstep(.47,.96,openSpace));
    gain+=lamp*vec3(.86,.61,.35)*mix(1.,1.7,night);
    // The fixed paper pendant scatters light onto the table at dusk.
    vec2 table=p.xz-vec2(4.313,-1.722);
    float pool=exp(-1.8*dot(table,table)-1.2*(p.y-.82)*(p.y-.82));
    gain+=pool*vec3(1.12,.84,.53)*max(0.,normalW.y)*mix(.18,1.,night);
    float porch=local*smoothstep(-2.5,-1.88,north)*(1.-smoothstep(-.12,.18,north))*(1.-smoothstep(2.6,2.88,q.y));
    vec3 outside=mix(vec3(1.),vec3(1.12,1.06,1.17),night);
    outside*=1.-porch*(.19+.40*night)*mix(shade,1.,night);
    outside+=porch*lamp*vec3(.78,.56,.28);
    // Narrow downlight lobes at the two mantels and the porch lanterns.
    vec3 delta=vec3(abs(p.x+4.64),p.y-1.91,min(abs(p.z+1.76),abs(p.z+3.25)));
    if(p.y>3.)delta=vec3(abs(p.z+11.94),p.y-4.96,abs(abs(p.x)-.77));
    if(p.z>0.)delta=vec3(abs(p.z-.26),p.y-1.93,abs(abs(p.x)-.71));
    float spread=max(.095,.116-delta.y*.49);
    float spot=exp(-dot(delta.xz,delta.xz)/(spread*spread)-delta.y*delta.y*11.)*
       (1.-smoothstep(-.04,.12,delta.y));
    // A daylight exposure set for an interior lifts the garden through the glass.
    // Fade the effect as the eye crosses the openings. Avoid tinting the trim.
    float indoors=smoothstep(.02,.6,-vEyePosition.z)*(1.-smoothstep(11.8,12.35,-vEyePosition.z))*
       (1.-smoothstep(4.,4.72,abs(vEyePosition.x)))*(1.-smoothstep(5.48,6.,vEyePosition.y));
    float exterior=1.-local;
    // Open-sky surfaces receive stronger daylight than the sheltered porch.
    // Leave vertical facade highlights alone and favour sun-facing ground.
    float facing=max(0.,dot(normalW,normalize(vec3(-.93,1.,.64))));
    vec3 daylight=mix(vec3(.35,.32,.28)+vec3(.91,.78,.62)*facing,vec3(1.15),indoors);
    outside*=1.+(1.-night)*exterior*daylight;
    outside*=1.-night*exterior*.20;
    // Soft daylight scattered by the panes. Keep exterior views clear.
    if(mlBounce.z>.5){
        float glancing=1.-abs(dot(normalW,normalize(vEyePosition.xyz-p)));
        float haze=indoors*(1.-night);
        finalColor.rgb+=vec3(1.45,1.24,.94)*haze;
        finalColor.a=mix(finalColor.a,.23+.14*glancing,haze);
    }
    finalColor.rgb*=mix(outside,gain,room)+vec3(4.6,3.4,2.2)*spot;

}
#endif`;
    class HouseLight extends B.MaterialPluginBase{
        constructor(m){
            super(m,"Blueprint bounce",260,{},true,true);
            this.doNotSerialize=true;
        }
        getClassName(){return "HouseLight";}
        getUniforms(){
            return {ubo:[{name:"mlBounce",size:3,type:"vec3"}],
                fragment:"#ifndef UNIFORMBUFFERS\nuniform vec3 mlBounce;\n#endif\n"};
        }
        getSamplers(samplers){samplers.push("mlVolume");}
        bindForSubMesh(buffer){
            const on=pass!=="off"&&map?.isReady()&&renderTools.studio()&&!navigating;
            const glass=this._material.name==="Window glass"||this._material.name==="Review glass";
            buffer.updateFloat3("mlBounce",on?1:0,pass==="evening"?1:0,glass?1:0);
            if(map)buffer.setTexture("mlVolume",map);
        }
        getCustomCode(kind){
            return kind==="fragment"?{CUSTOM_FRAGMENT_DEFINITIONS:"uniform sampler2D mlVolume;",
                CUSTOM_FRAGMENT_BEFORE_FOG:fragment}:null;
        }
    }
    const supported=desktop&&!!B.RegisterMaterialPlugin;
    if(supported)B.RegisterMaterialPlugin("Blueprint bounce",m=>{
        if(m instanceof B.PBRMaterial&&m.getScene().getEngine().webGLVersion>=2)new HouseLight(m);
    });
    function install(){
        if(!supported||engine.webGLVersion<2)return;
        map=new B.Texture("bounce.png",scene,true,false,B.Texture.BILINEAR_SAMPLINGMODE);
        map.anisotropicFilteringLevel=1;map.wrapU=map.wrapV=0;map.gammaSpace=false;
        document.addEventListener("bakechange",e=>{pass=e.detail;});
    }
    return {install};
})();
