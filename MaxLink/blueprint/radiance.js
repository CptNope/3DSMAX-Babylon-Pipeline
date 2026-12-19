"use strict";
// Supplement the surface lightmaps with light that follows edited furniture.
// The samples in bounce.png store openness, sky visibility and local fixtures.
// All positions are in metres in the reviewed Blueprint coordinate system.
const radiance=(()=>{
    const B=BABYLON;
    if(!B.MaterialPluginBase)return {install(){}};
    let map,pass="off";
    const desktop=!matchMedia("(pointer: coarse)").matches;
    // Reflect the three dining bay windows as finite rectangles. Width grows
    // with distance and roughness, softening the muntins before the outline.
    // Millimetres per two-thread repeat. The coordinates follow edits,
    // including instances that share a material but have different scales.
    const fabrics=new Map([
        ["Cotton ticking",5],["Natural linen",8],["Ivory canvas",5],["Linen cushions",5],
          ["Linen sofa",5],["Stonewashed flax",4],["Oatmeal wool",6],["Sage coverlet",6],["Terry cotton",4]
    ]);
    const varying="varying vec4 mlLocal;";
    const definitions=`
${varying}
// Babylon stores visibility per light before reducing it to an average.
// Track the sun independently so a spotlight cannot dim a sunlit window.
float mlDirectional=-1.;
uniform sampler2D mlVolume;
uniform sampler2D mlDiffuse;
uniform sampler2D mlBehind;
// Match the transport worker's open links when interpolating at a surface.
// Keep the full trilinear filter in open air, including open doorways.
vec3 mlRoomCoord(vec3 p){
    ivec3 a=ivec3(floor(p)),b=ivec3(floor(p+.5));
    vec3 cut=255.*vec3(
        texelFetch(mlDiffuse,ivec2(144+a.x,68*b.y+b.z),0).r,
        texelFetch(mlDiffuse,ivec2(144+b.x,68*a.y+b.z),0).g,
        texelFetch(mlDiffuse,ivec2(144+b.x,68*b.y+a.z),0).b);
    vec3 endpoint=min(vec3(47.,23.,67.),floor(p)+step(cut,254.*fract(p)));
    return mix(endpoint,p,step(vec3(254.5),cut));
}
// A diagonal cannot be represented by one bilinear lookup. Discard the
// corners across the partition, then renormalize the surviving bilinear
// weights. Two hardware-filtered row samples suffice even at grazing angles.
struct MLFootprint {vec2 first;vec2 second;float blend;};
MLFootprint mlFootprint(vec3 p,vec3 q,int layer){
    ivec2 cell=min(ivec2(floor(p.xz)),ivec2(46,66));
    int row=68*layer;
    vec3 plane=texelFetch(mlDiffuse,ivec2(192+cell.x,row+cell.y),0).rgb*255.;
    vec2 regular=(q.xz+vec2(.5,.5+float(row)))/vec2(240.,1632.);
    if(plane.r<.5)return MLFootprint(regular,regular,0.);
    vec2 n=(plane.xy-128.)/127.;
    float d=(plane.z-128.)/160.+.5*(n.x+n.y);
    vec2 f=p.xz-vec2(cell);
    vec4 side=step(vec4(d),vec4(0.,n.x,n.y,n.x+n.y));
    vec4 same=1.-abs(side-step(d,dot(n,f)));
    vec4 w=same*vec4(1.-f.x,f.x,1.-f.x,f.x)*vec4(1.-f.y,1.-f.y,f.y,f.y);
    float a=w.x+w.y,b=w.z+w.w;
    if(a+b<.00001)return MLFootprint(regular,regular,0.);
    vec2 base=vec2(cell)+vec2(.5,float(row)+.5);
    vec2 size=vec2(240.,1632.);
    return MLFootprint((base+vec2(w.y/max(a,.00001),0.))/size,
                       (base+vec2(w.w/max(b,.00001),1.))/size,b/(a+b));
}
vec3 mlRead(MLFootprint f,float strip){
    vec2 offset=vec2(strip/5.,0.);
    if(f.blend>=1.)return textureLod(mlDiffuse,f.second+offset,0.).rgb;
    vec3 first=textureLod(mlDiffuse,f.first+offset,0.).rgb;
    if(f.blend<=0.)return first;
    return mix(first,textureLod(mlDiffuse,f.second+offset,0.).rgb,f.blend);
}
// Unpolarized dielectric slab, air on both sides. Sum internal returns
// separately for each polarization before averaging.
float mlSheet(float cosine,float eta){
    float c=clamp(cosine,0.,1.);
    float b=sqrt(max(0.,1.-(1.-c*c)/(eta*eta)));
    float s=(c-eta*b)/(c+eta*b),p=(eta*c-b)/(eta*c+b);
    return s*s/(1.+s*s)+p*p/(1.+p*p);
}
float mlHash(vec2 cell){
    vec3 p=fract(cell.xyx*vec3(.1031,.103,.0973));
    p+=dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
}
float mlNoise(vec2 uv){
    vec2 p=floor(uv),f=fract(uv);
    f=f*f*(3.-2.*f);
    return mix(mix(mlHash(p),mlHash(p+vec2(1.,0.)),f.x),
        mix(mlHash(p+vec2(0.,1.)),mlHash(p+1.),f.x),f.y);
}
// Same longitude and latitude as the sky dome in house.js. Borrow the
// transmission sampler on opaque exterior finishes only. Three taps soften
// the cloud edge. Measure the ray footprint before longitude wrapping,
// so the panorama seam does not select the coarsest mip.
vec3 mlSky(vec3 ray,float spread){
    vec2 st=vec2(atan(ray.z,ray.x)*.15915494,.5+asin(clamp(ray.y,0.,1.))*.31830989);
    vec2 offset=vec2(.78,.43)*spread;
    float footprint=max(length(dFdx(ray)),length(dFdy(ray)));
    float lod=max(0.,log2(max(1.,326.*footprint)));
    vec3 color=.5*textureLod(mlBehind,st,lod).rgb+
        .25*(textureLod(mlBehind,st+offset,lod).rgb+textureLod(mlBehind,st-offset,lod).rgb);
    return color*color;
}
float mlWeave(vec3 pos){
    // Triplanar basket weave. Fade each yarn before it crosses the pixel
    // sampling limit so a distant seat does not sparkle as the eye moves.
    vec3 du=dFdx(pos),dv=dFdy(pos);
    vec3 weight=abs(cross(du,dv));
    weight*=weight;
    vec3 thread=cos(pos*6.2831853)*(1.-smoothstep(vec3(.17),vec3(.45),abs(du)+abs(dv)));
    return dot(weight,thread.yzx*thread.zxy)/max(.0000001,weight.x+weight.y+weight.z);
}
float mlPane(vec3 p,vec3 ray,vec2 center,vec2 axis,float blur){
    float facing=dot(ray.xz,axis);
    if(facing<.025)return 0.;
    float t=dot(center-p.xz,axis)/facing;
    if(t<=0.||t>7.)return 0.;
    vec3 hit=p+ray*t;
    vec2 d=abs(vec2(dot(hit.xz-center,vec2(-axis.y,axis.x)),hit.y-1.524));
    float w=.014+t*blur;
    vec2 cover=1.-smoothstep(vec2(.343,.724)-w,vec2(.343,.724)+w,d);
    vec2 bars=1.-smoothstep(vec2(-w),vec2(w),d-.019);
    return cover.x*cover.y*(1.-.6*max(bars.x,bars.y)/(1.+14.*w))/(1.+w*w*4.);
}`;
    const fragment=`
#ifdef UNLIT
// Move the clear-sky disc with the light without repainting the cloud map.
if(mlSun.w>0. && mlPlant>3.5){
    float mu=clamp(dot(normalize(vPositionW-vEyePosition.xyz),mlSun.xyz),0.,1.);
    finalColor.rgb+=vec3(1.,.82,.56)*(.18*pow(mu,9.)+.74*pow(mu,260.)+5.*smoothstep(.99990,.99999,mu));
}
#else
if(mlBounce.x>0.5){
    vec3 p=vPositionW;
    vec3 q=p+normalW*.145;
    vec3 grid=vec3(q.x+6.,q.y,3.-q.z)*4.-.5;
    vec3 cell=clamp(grid,vec3(0.),vec3(47.,23.,67.));
    // Explicit level zero prevents anisotropic taps from crossing slice boundaries.
    float slice=min(22.,floor(cell.y));
    vec2 uv=vec2((cell.x+.5)/96.,(cell.z+.5+slice*68.)/1632.);
    vec4 field=mix(textureLod(mlVolume,uv,0.),textureLod(mlVolume,uv+vec2(0.,1./24.),0.),cell.y-slice);
    vec2 right=uv+vec2(.5,0.);
    vec4 scatter=mix(textureLod(mlVolume,right,0.),textureLod(mlVolume,right+vec2(0.,1./24.),0.),cell.y-slice);
    scatter.a=max(0.,(scatter.a*255.-64.)/191.);
    scatter*=scatter;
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
    // The sink bay faces diagonally. Its sill runs from (126.2,269.8)
    // to (171.8,224.2) in the inch-based plan.
    float bay=downstairs*smoothstep(2.16,2.55,q.x)*smoothstep(4.73,5.1,north)*
        (1.-smoothstep(6.92,7.27,north))*(1.-smoothstep(10.12,10.42,q.x+north));
    room=max(room,bay);
    float kitchen=max(bay,smoothstep(.75,2.4,p.x)*downstairs*(1.-smoothstep(5.55,6.9,north)));
    float bath=smoothstep(.3,1.6,p.x)*(1.-downstairs)*(1.-smoothstep(7.55,8.6,north));
    float shade=1.-smoothstep(.12,.65,sky);
    vec3 day=mix(vec3(1.01,.82,.65),vec3(.69,.46,.28),lounge);
    day=mix(day,vec3(1.79,1.43,1.19),kitchen);
    day=mix(day,vec3(.94,.79,.56),bath);
    day*=.84+.63*sky+.24*max(0.,normalW.y);
    // Dilute the warm bounce as the surface approaches a window.
    day+=sky*vec3(.52,.59,.64);
    day+=bath*vec3(.22,.18,.12);
    day+=smoothstep(7.6,8.5,north)*(1.-downstairs)*vec3(.24,.24,.25);
    // Gathered skylight reaches inward from visible floors and reveals.
    // Favor shaded surfaces and fade out before the evening preset.
    float reflected=max(0.,(field.a*255.-64.)/191.);
    float diffuse=reflected*(1.-.64*sky)*smoothstep(.35,.88,openSpace);
    day+=diffuse*vec3(.86,.64,.40)*(.64+.92*kitchen+.35*(1.-downstairs));
    // Preserve shadow detail under worktops where upper and lower cabinets meet.
    day+=kitchen*vec3(.15,.10,.06);
    day+=kitchen*vec3(.32,.24,.17)*max(0.,-normalW.y);
    // Diffuse return from the oak stair, landing and upper bedroom floor.
    // Weight by sky transfer and openness so corners stay in contact.
    float hall=(1.-smoothstep(.9,1.86,abs(q.x)))*(1.-smoothstep(1.6,2.8,abs(north-3.1)))*downstairs;
    float guest=(1.-downstairs)*(1.-smoothstep(4.35,5.1,north))*(1.-smoothstep(-1.,.1,q.x));
    float warmReturn=(hall+.74*guest)*smoothstep(.27,.78,openSpace)*(.48+diffuse+reflected);
    day+=vec3(1.06,.79,.51)*warmReturn*(.84-.32*normalW.y);
    vec3 gain=mix(day,vec3(.87,.71,.60)+sky*.35,night);
    gain*=mix(.42,1.,smoothstep(.47,.96,openSpace));
    // Preserve the surface tint of indirect daylight. Artificial light uses
    // its own transfer so it can reach around corners after sunset.
    gain+=scatter.rgb*(1.-night)*(1.-sky)*vec3(2.25,2.08,1.95);
    gain+=scatter.a*vec3(.78,.55,.34)*mix(.55,1.15,night);
    // Preserve a little color in deep interior shadows under the filmic curve.
    if(mlSun.w>0.)gain+=vec3(.11,.09,.08)*smoothstep(.48,.88,openSpace);
    gain+=vec3(.51,.35,.19)*warmReturn*(1.-night);
    gain+=lamp*vec3(.86,.61,.35)*mix(1.,1.7,night);
    float recess=max(bay,kitchen*smoothstep(3.9,4.95,north))*(1.-night);
    gain*=mix(vec3(1.),vec3(.89,.73,.54),recess);
    // Warmer floor return and a softer ceiling line in the lounge and den.
    float den=downstairs*(1.-smoothstep(.1,1.25,p.x))*smoothstep(4.82,5.3,north)*(1.-smoothstep(8.42,9.12,north));
    gain*=mix(vec3(1.),vec3(.93,.81,.64),den*(1.-night));
    gain*=mix(vec3(1.),vec3(1.03,.94,.80),lounge*(1.-night));
    float plaster=room*(1.-night)*smoothstep(.41,.79,surfaceAlbedo.g);
    gain+=vec3(.45,.35,.21)*plaster*smoothstep(2.18,2.72,p.y-3.05*(1.-downstairs));
    // The fixed paper pendant scatters light onto the table at dusk.
    vec2 table=p.xz-vec2(4.313,-1.722);
    float pool=exp(-1.8*dot(table,table)-1.2*(p.y-.82)*(p.y-.82));
    gain+=pool*vec3(1.12,.84,.53)*max(0.,normalW.y)*mix(.18,1.,night);
    float porch=local*smoothstep(-2.5,-1.88,north)*(1.-smoothstep(-.12,.18,north))*(1.-smoothstep(2.6,2.88,q.y));
    vec3 outside=mix(vec3(1.),vec3(1.12,1.06,1.17),night);
    outside*=1.-porch*(.19+.40*night)*mix(shade,1.,night);
    outside+=porch*lamp*vec3(.37,.29,.20);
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
    float facing=max(0.,dot(normalW,mlSun.xyz));
    vec3 daylight=mix(vec3(.35,.32,.28)+vec3(.91,.78,.62)*facing,vec3(1.15),indoors);
    outside*=1.+(1.-night)*exterior*daylight*(mlSun.w>0. ? .68 : 1.);
    outside*=1.-night*exterior*.09;
    // A low, warm sky to the east lights the upper gable and balcony.
    float facade=smoothstep(-.5,.35,p.y)*(1.-smoothstep(.26,.78,abs(normalW.y)));
    outside+=night*facade*(.12+.74*max(0.,normalW.x))*vec3(1.,.62,.53);
    // The fixed bake spreads the light beyond the lantern hood. Keep the
    // wall wash near the bulb with a narrow penumbra above the metal cap.
    if(porch>0. && night>.5){
        float distanceToLamp=length(vec2(abs(p.x)-.7112,p.y-1.91));
        float narrow=exp(-19.*distanceToLamp*distanceToLamp);
        float wall=1.-smoothstep(.05,.25,p.z);
        outside*=mix(vec3(1.),vec3(.69,.86,1.08),porch);
        outside*=1.-.51*wall*exp(-3.2*distanceToLamp*distanceToLamp);
        outside+=wall*narrow*vec3(.87,.53,.27)*(1.-smoothstep(2.03,2.21,p.y));
        // Fine grooves on the exposed veranda ceiling, filtered at distance.
        if(normalW.y<-.85 && p.y>2.64){
            float board=p.z/.089;
            float aa=max(.001,fwidth(board));
            float seam=1.-smoothstep(.011-aa,.011+aa,abs(fract(board)-.5));
            outside*=.81-.25*seam*(1.-smoothstep(.14,.67,aa));
        }
    }
    // The PBR shader already computes specular radiance. Use the IOR
    // to change the apparent coverage of our thin alpha-blended panes.
    if(mlBounce.z>.5){
        vec3 eyeDir=normalize(vEyePosition.xyz-p);
        float fresnel=mlSheet(abs(dot(normalW,eyeDir)),mlSlab.w);
        float haze=mlBounce.z<1.5 ? indoors*(1.-night) : 0.;
        if(mlBounce.z<1.5 && bath>.1)haze*=1.+.5*bath;
        // Alpha blending also attenuates the reflected light. Replace the
        // attenuated contribution with the captured radiance weighted by
        // the thin pane's reflectance. Limit the gain near the horizon.
        #ifdef REFLECTION
        if(mlOptics.z>.5){
            float reflectance=fresnel;
            vec3 image=reflectionOut.environmentRadiance.rgb;
            finalColor.rgb=max(vec3(0.),finalColor.rgb-finalRadianceScaled);
            finalColor.rgb+=image*min(1.7,reflectance/max(.09,finalColor.a))*(1.-.45*haze);
        }
        #endif
        // Keep the lower panes clear along the kitchen garden sightline.
        float clearView=bay*(1.-smoothstep(1.42,2.04,p.y));
        haze*=(1.-.74*clearView)*(1.-fresnel);
        finalColor.rgb+=vec3(2.56,2.34,2.07)*haze;
        if(mlIndirect>0.)finalColor.rgb+=vec3(5.2,4.2,3.1)*haze*min(mlIndirect,1.);
        finalColor.a=mix(finalColor.a,.22,haze)*(1.-.42*clearView*indoors*(1.-night));
        finalColor.a+=fresnel*(1.-finalColor.a)*.94;
        // The main bath window lies opposite the shower. The screen
        // reflects its aperture even when the window is off camera.
        if(mlBounce.z>1.5 && bath>.25){
            vec3 ray=reflect(-eyeDir,normalW);
            float pane=mlPane(p-vec3(0.,3.051,0.),ray,vec2(2.425,-6.295),vec2(1.,0.),.038);
            finalColor.rgb+=pane*(1.-night)*vec3(.85,.84,.79);
        }
    }
    finalColor.rgb*=mix(outside,gain,room)+vec3(4.6,3.4,2.2)*spot;
    // Reflected sky at the zinc normal. Preserve the underlying PBR lobe
    // and the folded seams. No additional probes or render targets.
    if(mlFinish<-.5 && mlFinish>-1.5 && normalW.y>.35){
        vec3 eye=normalize(vEyePosition.xyz-p);
        vec3 ray=reflect(-eye,normalW);
        float skyView=smoothstep(-.32,.21,ray.y);
        vec3 dome=mlSky(ray,.052*roughness);
        vec3 skyColor=mix(vec3(.28,.31,.24),dome,skyView);
        skyColor=mix(mix(skyColor,vec3(.86,.80,.76),.52),skyColor*vec3(.53,.38,.42),night);
        float fresnel=pow(1.-clamp(dot(eye,normalW),0.,1.),4.);
        float lobe=pow(max(0.,dot(ray,mlSun.xyz)),13.);
        float seam=smoothstep(.009,.075,surfaceAlbedo.r);
        // Broad sky sheen across the folded sheet and a warm reflected
        // horizon. Keep seam contrast at oblique viewing angles.
        float broad=smoothstep(.18,.82,eye.y);
        float reflection=(mix(.41,.25,night)+.24*fresnel+broad*mix(.75,.30,night))*(.34+.66*seam);
        skyColor*=mix(vec3(1.),vec3(1.14,1.04,.94),broad);
        finalColor.rgb+=skyColor*reflection+vec3(1.,.89,.75)*lobe*.21*mlSun.w;
    }
    if(mlFinish== -3. || mlFinish== -7.){
        // Tinted panes and polished paint reflect the sky above a soft
        // tree line. Rough rubber and the underside get no added sky.
        vec3 incident=normalize(p-vEyePosition.xyz);
        vec3 ray=reflect(incident,normalW);
        float smoothPanel=1.-smoothstep(.32,.58,roughness);
        float shade=mlNoise(ray.xz*9.)*.16;
        float horizon=smoothstep(shade-.07,shade+.08,ray.y);
        vec3 skyTint=mlSky(ray,.022*roughness)*mix(vec3(1.),vec3(.63,.5,.6),night);
        float paint=smoothstep(.007,.048,surfaceAlbedo.b-surfaceAlbedo.r);
        finalColor.rgb+=surfaceAlbedo*paint*vec3(.15,.48,.92)*(.3+.7*horizon);
        float fresnel=pow(1.-clamp(dot(-incident,normalW),0.,1.),3.);
        if(mlFinish== -7.){
            finalColor.rgb*=.57;
            finalColor.a=mix(finalColor.a,1.,fresnel);
            finalColor.rgb+=skyTint*horizon*(.055+.29*fresnel);
        }else finalColor.rgb+=skyTint*horizon*smoothPanel*(.045+.19*fresnel);
    }else if(mlFinish== -2.){
        float wear=mlNoise(p.xz*.74)+.42*mlNoise(p.xz*4.3);
        finalColor.rgb*=.76+.32*wear;
    }
    if(mlPlant==3. || mlFinish==-2. || mlFinish==-4.){
        vec2 groundUV=p.xz/96.+.5;
        finalColor.rgb*=textureLod(mlBehind,groundUV,0.).r;
    }
    if(mlFinish==-5.){
        float low=1.-smoothstep(-.77,-.22,p.y);
        finalColor.rgb*=max(.32,1.-.52*low-.20*abs(normalW.x));
    }
    // The garage is outside the diffuse grid. Evaluate its three downward
    // bell lights analytically on the east elevation, in metres.
    if(night>.5 && north>13.3 && north<19.15 && abs(p.x-3.96)<.19 && normalW.x>.6){
        float down=2.39-p.y;
        float dz=abs(north-16.205);
        dz=min(dz,abs(dz-1.524));
        float spread=.24+.51*max(0.,down);
        float wash=exp(-dz*dz/(spread*spread)-3.12*abs(down))*smoothstep(-.045,.083,down);
        if(mlFinish==-6.)finalColor.rgb*=vec3(1.05,1.,.83);
        finalColor.rgb+=surfaceAlbedo*vec3(1.,.43,.085)*wash*(2.42+4.*mlArea);
    }
    if(mlIndirect>0. && mlBounce.z<.5){
        // Expose for the room. Use the broad sky term to lift white
        // reveals in deep baked shade, while preserving specular highlights.
        float fill=min(1.,mlIndirect)*room*(1.-.83*night);
        float pale=smoothstep(.21,.71,dot(surfaceAlbedo,vec3(.3,.6,.1)));
        vec3 soft=vec3(1.,.78,.55)*(.24+.22*kitchen+.34*sky);
        soft*=mix(vec3(1.),vec3(.70,.45,.26),lounge);
        finalColor.rgb*=1.+fill*vec3(.085,.008,-.065)*lounge;
        finalColor.rgb*=1.+fill*kitchen*vec3(.13,.025,-.045);
        finalColor.rgb+=fill*bath*vec3(.19,.145,.105)*surfaceAlbedo;
        if(mlBounce.w==.25)finalColor.rgb+=fill*surfaceAlbedo*vec3(.26,.20,.14);
        finalColor.rgb+=surfaceAlbedo*soft*fill*pale/(1.+finalColor.rgb*1.6);
        finalColor.rgb+=vec3(.98,.74,.49)*spot*fill;
        finalColor.rgb*=1.+indoors*exterior*min(1.,mlIndirect)*(1.-night)*.58;
    }
    // Only direct light can be occluded by the sun map. Keep the diffuse
    // return in shadow and remove the extra exterior boost under overhangs.
    #if defined(SHADOW0) || defined(SHADOW1)
    if(mlSun.w>0. && mlBounce.z<.5){
        float visible=mlDirectional;
        if(visible<0.){
            #if defined(SHADOW2) || defined(SHADOW3)
                visible=0.;
            #else
                visible=clamp(1.-(1.-aggShadow)*numLights,0.,1.);
            #endif
        }
        float relief=(1.-room)*(1.-visible)*smoothstep(.03,.48,facing);
        finalColor.rgb*=mix(vec3(1.),vec3(.54,.60,.68),relief);
        finalColor.rgb+=surfaceAlbedo*vec3(1.,.86,.66)*visible*facing*room*mlSun.w*.56;
    }
    #endif
    if(mlPlant>.5){
        if(mlPlant<1.5){
            // Light through thin leaves, strongest when looking into the sun.
            float back=max(0.,dot(normalize(p-vEyePosition.xyz),mlSun.xyz));
            float tip=mlNoise(p.xz*3.+p.y);
            float tree=step(2.5,mlFinish);
            float crown=smoothstep(.3,5.1,p.y);
            float dapple=mlNoise(p.xz*.89+vec2(.29,.37)*p.y);
            finalColor.rgb*=mix(vec3(.76,.83,.72),vec3(.24,.29,.21),tree)+vec3(.29,.22,.14)*tip;
            finalColor.rgb*=mix(1.,.46+.45*crown+.31*dapple,tree);
            finalColor.rgb+=surfaceAlbedo*vec3(.96,1.05,.52)*(.22+.40*back*back)*(1.-night);
            finalColor.rgb+=vec3(.016,.022,.009)*tip*(1.-night)*(1.-.68*tree);
        }else if(mlPlant<2.5){
            vec2 bark=vec2(mlLocal.x+mlLocal.z,mlLocal.y)*vec2(62.,3.);
            vec2 groove=bark+mlNoise(bark*.28)*1.9;
            float furrow=mix(mlNoise(groove),.5,smoothstep(.36,1.,length(fwidth(groove))));
            float detail=mix(mlNoise(bark*4.),.5,smoothstep(.09,.25,length(fwidth(bark))));
            finalColor.rgb*=.43+.77*furrow+.19*detail;
            finalColor.rgb*=.58+.42*smoothstep(-.77,-.27,p.y);
        }else{
            float lawnTone=mlNoise(p.xz*.56);
            float tuft=mlNoise(p.xz*5.3);
            float grain=mix(mlNoise(p.xz*78.),.5,smoothstep(.22,.75,length(fwidth(p.xz)*78.)));
            float nearGrass=1.-smoothstep(3.,12.,distance(p,vEyePosition.xyz));
            float grassPatch=mlNoise(p.xz*1.9+1.6*lawnTone)+.42*mlNoise(p.xz*7.1);
            finalColor.rgb*=mix(vec3(.79,.80,.72),vec3(1.13,1.13,1.09),smoothstep(.16,1.28,grassPatch));
            finalColor.rgb*=mix(vec3(.86,.88,.75),vec3(1.09,1.02,.83),lawnTone)*
                (.87+.26*tuft+nearGrass*.46*(grain-.5));
            // Inner turf is irrigated, the outer verge is less saturated.
            vec2 edgeDistance=min(p.xz-vec2(-9.85,-12.22),vec2(10.37,5.76)-p.xz);
            float garden=smoothstep(-.35,.35,min(edgeDistance.x,edgeDistance.y));
            finalColor.rgb*=mix(vec3(.56,.55,.58),vec3(.21,.31,.15),garden);
            finalColor.rgb+=vec3(.017,.029,.014)*(.38+tuft)*(1.-night);
        }
    }
    // Only polished, upward-facing surfaces near the bay. No extra scene
    // capture, screen-space history or contribution outside this room.
    if(mlBounce.w>0. && kitchen>.01 && room>.1 && normalW.y>.65 && p.z>-3.7){
        vec3 view=normalize(vEyePosition.xyz-p);
        vec3 ray=reflect(-view,normalW);
        float blur=.016+roughness*roughness*.84;
        float skyLight=mlPane(p,ray,vec2(5.625,-1.727),vec2(1.,0.),blur)
                      +mlPane(p,ray,vec2(5.269,-.871),vec2(.7071,.7071),blur)
                      +mlPane(p,ray,vec2(5.269,-2.583),vec2(.7071,-.7071),blur);
        float grazing=pow(1.-clamp(dot(view,normalW),0.,1.),5.);
        float fade=smoothstep(-3.7,-2.9,p.z)*smoothstep(.65,.96,normalW.y);
        finalColor.rgb+=vec3(1.,.965,.89)*skyLight*mlBounce.w*fade*kitchen*room*
           (1.+5.*grazing)*(1.-.94*night)*(1.-roughness);
    }

}
// The dynamic field is additive and independent of the baked-light switch.
// Reconstruct an irradiance lobe from RGB energy and its first directional
// moment. A small normal offset keeps samples on the room side of walls.
if((mlIndirect>0. || mlArea>0.) && mlBounce.z<.5 && mlPlant<.5){
    vec3 at=vPositionW+normalW*.14;
    float inner=smoothstep(-.05,.28,-at.z)*(1.-smoothstep(12.,12.4,-at.z))*
        smoothstep(-5.1,-4.65,at.x)*(1.-smoothstep(5.52,5.95,at.x))*
        smoothstep(-.14,.06,at.y)*(1.-smoothstep(5.8,6.,at.y));
    if(inner>0.){
        vec3 coord=clamp(vec3(at.x+6.,at.y,3.-at.z)*4.-.5,vec3(0.),vec3(47.,23.,67.));
        vec3 q=mlRoomCoord(coord);
        float base=min(22.,floor(q.y));
        MLFootprint lo=mlFootprint(coord,q,int(base));
        MLFootprint hi=mlFootprint(coord,q,int(base)+1);
        float blend=q.y-base;
        vec3 flux=mix(mlRead(lo,0.),mlRead(hi,0.),blend);
        vec3 moment=mix(mlRead(lo,1.),mlRead(hi,1.),blend)*2.-1.;
        float oriented=clamp(1.+1.24*dot(normalW,moment),.25,2.1);
        vec3 diffuseGI=2.*flux*flux*oriented;
        // Compress the brightest probes around window reveals. Use a
        // wider diffuse response on textured brick and translucent leaves.
        vec3 energy=diffuseGI*vec3(4.9,4.25,3.65)/(1.+diffuseGI*2.55);
        vec3 albedo=surfaceAlbedo;
        if(mlFinish>1.5){
            albedo=sqrt(max(albedo,vec3(0.)))*vec3(1.02,1.01,.72);
            energy+=vec3(.14,.13,.09)*mix(1.,.28,mlBounce.y);
        }else if(mlFinish>.5){
            albedo=sqrt(max(albedo,vec3(0.)))*vec3(1.42,1.18,1.04);
            energy+=vec3(.078,.063,.047)*(1.-mlBounce.y);
        }
        finalColor.rgb+=albedo*energy*mlIndirect*inner;
        // Third strip stores signed square roots of the incoming area-light
        // vector. Project onto the receiving normal, then apply diffuse BRDF.
        vec3 rays=mix(mlRead(lo,2.),mlRead(hi,2.),blend);
        rays=(255.*rays-128.)/127.;
        vec3 incident=32.*rays*abs(rays);
        float irradiance=max(0.,dot(incident,normalW));
        vec3 lamp=mix(vec3(1.,.68,.44),vec3(1.,.51,.25),mlBounce.y);
        finalColor.rgb+=surfaceAlbedo*lamp*(irradiance/3.141593)*mlArea*inner;
    }
}
#endif`;
    // At the end of the PBR pass the plate and finalColor are both
    // display-referred. Refract into the slab and back out parallel to
    // the incident ray. Only the lateral separation survives the exit.
    const transmission=`
#ifndef UNLIT
if(mlSlab.z<0. && normalW.y>.65 && abs(vPositionW.y-mlSlab.w)<.012){
    // Rough polished surfaces spread the reflected camera over a small
    // lobe. Rotate sample pairs as the stationary view accumulates.
    vec2 uv=gl_FragCoord.xy*mlSlab.xy;
    float floorMask=step(2.5,-mlSlab.z);
    vec3 eyeDir=normalize(vEyePosition.xyz-vPositionW);
    float shallow=1.-clamp(dot(normalW,eyeDir),0.,1.);
    float size=.003+.011*roughness+.007*floorMask;
    float angle=mlSample*2.399963;
    vec2 offset=vec2(cos(angle),sin(angle))*size;
    vec2 other=vec2(-offset.y,offset.x)*.54;
    float lod=1.3+roughness*2.6+floorMask*.44;
    vec3 reflected=(textureLod(mlBehind,uv+offset,lod).rgb+textureLod(mlBehind,uv-offset,lod).rgb+
        textureLod(mlBehind,uv+other,lod).rgb+textureLod(mlBehind,uv-other,lod).rgb)*.25;
    float weight=(.075+.37*pow(shallow,3.))*(1.-.36*floorMask);
    finalColor.rgb=mix(finalColor.rgb,reflected,weight*smoothstep(.65,.94,normalW.y));
}
if(mlSlab.z>0.){
    vec3 incident=normalize(vPositionW-vEyePosition.xyz);
    vec3 n=faceforward(normalW,incident,normalW);
    float cosine=clamp(-dot(incident,n),.001,1.);
    vec3 bent=refract(incident,n,1./mlSlab.w);
    float depth=mlSlab.z/max(.35,-dot(bent,n));
    vec3 shift=(bent-incident*dot(incident,bent))*depth;
    vec4 here=viewProjection*vec4(vPositionW,1.);
    vec4 there=viewProjection*vec4(vPositionW+shift,1.);
    vec2 delta=.5*(there.xy/there.w-here.xy/here.w);
    vec2 uv=gl_FragCoord.xy*mlSlab.xy;
    vec2 edge=min(uv,1.-uv);
    uv+=clamp(delta,vec2(-.014),vec2(.014))*smoothstep(0.,.02,min(edge.x,edge.y));
    vec3 behind=textureLod(mlBehind,uv,0.).rgb;
    // Absorption in a thin sheet is subtle at normal incidence.
    vec3 tint=exp(-vec3(4.2,1.15,1.7)*depth);
    float reflectance=mlSheet(cosine,mlSlab.w);
    float cover=clamp(reflectance+.55*finalColor.a,.04,.96);
    vec3 through=behind*tint;
    if(mlBounce.z<1.5){
        // An indoor exposure places exterior highlights near the shoulder.
        float inside=smoothstep(0.,.55,-vEyePosition.z)*(1.-smoothstep(4.1,5.4,abs(vEyePosition.x)))*
          (1.-smoothstep(11.7,12.4,-vEyePosition.z))*(1.-smoothstep(5.6,6.2,vEyePosition.y));
        float daylight=inside*(1.-mlBounce.y);
        through+=daylight*through*(1.-through)*vec3(.68,.56,.36);
        // Bright sky through the upper storey's light curtains. Preserve
        // the outside view and let the actual voile render in front.
        float upper=smoothstep(3.,3.8,vPositionW.y);
        float topLight=smoothstep(1.4,2.,vPositionW.y)*smoothstep(3.,4.,vPositionW.x);
        through=mix(through,vec3(1.,.95,.83),daylight*(.035+upper*.51+topLight*.23));
    }else{
        // Keep the daylight transmitted through the thin shower panel.
        // The opaque capture omits the bright window facing the glass.
        cover=clamp(reflectance,.04,.86);
        float daylight=(1.-mlBounce.y)*(1.-reflectance);
        through+=daylight*vec3(.39,.32,.23)*max(vec3(0.),1.-through);
    }
    finalColor.rgb=mix(through,finalColor.rgb,cover);
    finalColor.a=.84;
    // The same camera projection is used for the mirror and the main
    // image. Only coplanar pixels may use this reflection.
    if(abs(dot(mlPanePlane.xyz,normalW))>.985&&abs(dot(vec4(vPositionW,1.),mlPanePlane))<.014){
        vec3 reflected=textureLod(mlDiffuse,gl_FragCoord.xy*mlSlab.xy,.45).rgb;
        finalColor.rgb=mix(through,reflected,reflectance);
        finalColor.a=.9+.1*reflectance;
    }
}
#endif
`;
    class HouseLight extends B.MaterialPluginBase{
        constructor(m){
            super(m,"Blueprint bounce",260,{},true,true);
            this.doNotSerialize=true;
        }
        getClassName(){return "HouseLight";}
        getUniforms(){
            return {ubo:[{name:"mlBounce",size:4,type:"vec4"},{name:"mlOptics",size:4,type:"vec4"},
                {name:"mlSun",size:4,type:"vec4"},{name:"mlPlant",size:1,type:"float"},{name:"mlIndirect",size:1,type:"float"},{name:"mlFinish",size:1,type:"float"},{name:"mlPanePlane",size:4,type:"vec4"},{name:"mlSlab",size:4,type:"vec4"},{name:"mlSample",size:1,type:"float"},{name:"mlArea",size:1,type:"float"}],
                fragment:"#ifndef UNIFORMBUFFERS\nuniform vec4 mlBounce;\nuniform vec4 mlOptics;\nuniform vec4 mlSun;\nuniform float mlPlant;\nuniform float mlArea;\nuniform float mlSample;\nuniform vec4 mlPanePlane;\nuniform vec4 mlSlab;\nuniform float mlFinish;\nuniform float mlIndirect;\n#endif\n"};
        }
        getSamplers(samplers){samplers.push("mlVolume","mlDiffuse","mlBehind");}
        bindForSubMesh(buffer){
            const on=pass!=="off"&&map?.isReady()&&renderTools.studio()&&!navigating;
            const name=this._material.name;
            const dir=sun.direction,k=-1/Math.max(.001,dir.length());
            buffer.updateFloat4("mlSun",k*dir.x,k*dir.y,k*dir.z,renderTools.liveSun()?sun.intensity:0);
            const leaves=name==="Foliage"||name==="Orchard leaves"||name==="Garden perennials"||name.startsWith("Border ");
            buffer.updateFloat("mlPlant",leaves?1:name==="Orchard bark"||name==="Bark"?2:name==="Floor • Lawn"?3:name==="Daylight sky"?4:0);
            const glass=name==="Shower screen"?2:name==="Window glass"||name==="Review glass"?1:0;
            const ior=this._material.indexOfRefraction||1.5;
            const captured=["MaxLink room","Blueprint live room"].includes(this._material.reflectionTexture?.name);
            const plate=glass&&optics.plate(),polished=optics.polish(name);
            const pane=plate&&optics.pane(),plane=pane?.mirrorPlane;
            buffer.updateFloat4("mlPanePlane",plane?.normal.x||0,plane?.normal.y||0,plane?.normal.z||0,plane?.d||0);
            buffer.updateFloat("mlSample",polished?.frames||0);
            buffer.updateFloat4("mlSlab",1/engine.getRenderWidth(),1/engine.getRenderHeight(),
                plate?(glass===2 ? .010 : .006):polished?-polished.type:0,
                polished?polished.y:Math.max(1.001,ior));
            const carPane=name==="Cabin glass"||name==="Privacy glass";
            const sky=(name==="Zinc roof"||name==="Azure SUV"||carPane)&&landscape.sky();
            const ground=(name==="Floor • Lawn"||name==="Asphalt"||name==="Broom finish concrete")&&landscape.shade();
            if(map)buffer.setTexture("mlBehind",plate||polished?.mirror||sky||ground||map);
            buffer.updateFloat4("mlOptics",((ior-1)/(ior+1))**2,fabrics.get(name)||0,captured?1:0,
                name==="Sage coverlet"?1:0);
            const polish=name==="Maple boards" ? .155 : name==="wooden_floor_02" ? .25 :
                name==="Warm quartz"||name==="marble_01" ? .32 : 0;
            buffer.updateFloat4("mlBounce",on?1:0,pass==="evening"?1:0,glass,polish);
            buffer.updateFloat("mlIndirect",indirect.level());
            buffer.updateFloat("mlArea",indirect.area()*(visual.preset()==="evening" ? .17 : .068));
            buffer.updateFloat("mlFinish",carPane?-7:name==="Clapboard"?-6:name==="Painted pickets"?-5:name==="Broom finish concrete"?-4:
                name==="Azure SUV"?-3:name==="Zinc roof"?-1:name==="Asphalt"?-2:name==="Orchard leaves"||name==="Foliage"?3:name==="Fiddle leaf fig"?2:
                name==="Hearth brick"||name==="Fireplace clay"||name==="brick_wall_001"?1:0);
            if(map){
                buffer.setTexture("mlVolume",map);
                buffer.setTexture("mlDiffuse",pane||indirect.texture()||map);
            }
        }
        getCustomCode(kind){
            if(kind==="vertex")return {CUSTOM_VERTEX_DEFINITIONS:varying,
                CUSTOM_VERTEX_UPDATE_WORLDPOS:`
                mlLocal=vec4(positionUpdated*vec3(length(finalWorld[0].xyz),length(finalWorld[1].xyz),
                    length(finalWorld[2].xyz)),positionUpdated.z);`};
            return kind==="fragment"?{CUSTOM_FRAGMENT_DEFINITIONS:definitions,
                "!aggShadow\\s*\\+=\\s*shadow\\s*;":`
                #ifdef DIRLIGHT1
                    if(numLights==1.)mlDirectional=shadow;
                #elif defined(DIRLIGHT0)
                    if(numLights==0.)mlDirectional=shadow;
                #endif
                $0`,
                CUSTOM_FRAGMENT_UPDATE_ALBEDO:`
                if(mlBounce.x>.5 && mlBounce.z>.5)surfaceAlbedo*=.095;
                // The monochrome siding map encodes the shadow under each lap.
                // Attenuate that profile on the sheltered porch at grazing angles.
                if(mlBounce.x>.5 && mlFinish==-6. && vPositionW.z>-.04){
                    float cover=1.-smoothstep(2.55,2.91,vPositionW.y);
                    surfaceAlbedo=mix(surfaceAlbedo,vAlbedoColor.rgb*.89,.78*cover);
                }
                if(mlBounce.x>.5 && mlOptics.y>0.){
                    vec3 warp=mlLocal.xyz+.0012*sin(mlLocal.yzx*36.);
                    float weave=mlWeave(warp*(1000./mlOptics.y));
                    if(mlOptics.y>7.)surfaceAlbedo=mix(surfaceAlbedo,vec3(.48,.405,.341),.56);
                    surfaceAlbedo*=1.+weave*(mlOptics.y>7. ? .35 : .23);
                    // Two woven bands track the rolled edges of the bed throw.
                    if(mlOptics.w>.5){
                        float hem=abs(abs(mlLocal.w-.6477)-.267+.004*sin(mlLocal.x*24.));
                        float stitch=abs(hem-.014);
                        float aa=max(.001,fwidth(hem));
                        surfaceAlbedo*=1.+.72*(1.-smoothstep(.006-aa,.006+aa,hem))-
                            .35*(1.-smoothstep(.003-aa,.003+aa,stitch));
                    }
                }`,
                CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR:transmission,
                CUSTOM_FRAGMENT_BEFORE_FOG:fragment}:null;
        }
    }
    const supported=desktop&&!!B.RegisterMaterialPlugin;
    if(supported)B.RegisterMaterialPlugin("Blueprint bounce",m=>{
        if(m instanceof B.PBRMaterial&&m.getScene().getEngine().webGLVersion>=2)new HouseLight(m);
    });
    function install(){
        if(!supported||engine.webGLVersion<2)return;
        indirect.install();optics.install();
        map=new B.Texture("bounce.png?field=2",scene,true,false,B.Texture.BILINEAR_SAMPLINGMODE);
        map.anisotropicFilteringLevel=1;map.wrapU=map.wrapV=0;map.gammaSpace=false;
        document.addEventListener("bakechange",e=>{pass=e.detail;});
    }
    return {install};
})();
