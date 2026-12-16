"use strict";
/* Babylon cameras are right-handed. A world unit is one metre. */
const dialog=$("devices"), Q=B.Quaternion, stage=$("stage");
const coarse=()=>matchMedia("(pointer: coarse)").matches;
let phone="",eyes=[],rotating=null,move=null,readyXR=false,preparing=null;
let sensorActive=false,orientation=null,calibration=null,orientationTimer,noticeTimer;
let sessionNumber=0, startHeading=0, previousInertia=walk.inertia;
let controlTimer;
function showControls(){
    clearTimeout(controlTimer);
    $("inset").hidden=false;
    if(phone==="split")controlTimer=setTimeout(()=>$("inset").hidden=true,4500);
}
walk.inputs.removeByType("FreeCameraTouchInput");
walk.inputs.attached.mouse.touchEnabled=true;

function hint(message){
    clearTimeout(noticeTimer);
    $("hint").textContent=message;$("hint").hidden=!message;
    if(message)noticeTimer=setTimeout(()=>$("hint").hidden=true,4800);
}
function refreshPad(){
    $("pad").hidden=phone==="split" || scene.activeCamera!==walk || !(phone||coarse());
}
function halt(){move=null;rotating=null;}
window.addEventListener("blur",halt);
document.addEventListener("visibilitychange",()=>{if(document.hidden)halt();});
for(const key of $("pad").querySelectorAll("button")){
    key.oncontextmenu=e=>e.preventDefault();
    key.onpointerdown=e=>{
        if(!e.isPrimary && move)return;
        e.preventDefault();key.setPointerCapture(e.pointerId);
        move={id:e.pointerId,x:Number(key.dataset.dx||0),z:Number(key.dataset.dz||0)};
    };
    key.onpointerup=key.onpointercancel=key.onlostpointercapture=e=>{
        if(move?.id===e.pointerId)move=null;
    };
}
function stand(){
    if($("landing").value.startsWith("view-")){
        presentation.visit(Number($("landing").value.slice(5)));
        startHeading=walk.rotation.y;
        return;
    }
    const index=Number($("landing").value);
    mode(walk);
    if(index>=0 && floors[index]){
        const mesh=floors[index],box=mesh.getBoundingInfo().boundingBox;
        // Intersect the actual surface. The bounds center may be in a courtyard opening.
        const origin=box.centerWorld.clone();origin.y=box.maximumWorld.y+1;
        const point=scene.pickWithRay(new B.Ray(origin,new V(0,-1,0)),m=>m===mesh)?.pickedPoint;
        if(!point)throw Error("The center of this floor is open. Choose another start or use the current walk view.");
        walk.position.copyFrom(point);walk.position.y+=1.65;
        const target=center.clone();target.y=walk.position.y;
        if(V.DistanceSquared(walk.position,target)<.04)target.z=walk.position.z-1;
        walk.setTarget(target);
    }else if(index===-2)reset();
    walk.cameraDirection.setAll(0);walk.cameraRotation.set(0,0);
    startHeading=walk.rotation.y;
}
function questOptions(){
    const profile=$("quality").value;
    return {canvasElement:canvas,canvasOptions:{alpha:true,depth:true,stencil:true,
        antialias:profile!=="fast",framebufferScaleFactor:{fast:.7,balanced:.85,native:1}[profile]}};
}
function prepareXR(){
    if(preparing)return preparing;
    const controller=$("quest"),status=$("xrStatus");
    controller.disabled=true;
    $("quality").disabled=true;
    status.textContent="Checking headset support…";
    const owner=active;
    preparing=(async()=>{
        if(!window.isSecureContext || !await navigator.xr?.isSessionSupported?.("immersive-vr")){
            status.textContent="Immersive VR unavailable here. Open this HTTPS site in Quest Browser.";
            return;
        }
        if(!xr){
            const candidate=await B.WebXRDefaultExperience.CreateAsync(scene,{
                outputCanvasOptions:questOptions(),
                floorMeshes:floors,disableTeleportation:!floors.length,
                disableDefaultUI:true,disableNearInteraction:true,disableHandTracking:true,
                inputOptions:{doNotLoadControllerMeshes:true,disableOnlineControllerRepository:true}
            });
            if(owner!==active){candidate.dispose();return;}
            xr=candidate;
            xr.baseExperience.onStateChangedObservable.add(state=>{
                navigating=state!==B.WebXRState.NOT_IN_XR;
                if(!navigating){engine.resize();refreshPad();}
                lighting();
            });
        }
        readyXR=true;controller.disabled=false;$("quality").disabled=false;
        status.textContent=floors.length?"Use a controller to teleport to marked floors.":"Stationary VR. No Floor or Walkable meshes found.";
    })().catch(e=>{status.textContent="Headset setup failed. "+(e.message||e);})
        .finally(()=>{preparing=null;});
    return preparing;
}
function choose(){
    if(!current || navigating || busy)return;
    $("panel").classList.remove("show");$("more").setAttribute("aria-expanded","false");
    const landing=$("landing");
    landing.replaceChildren();
    if(scene.activeCamera===walk)landing.add(new Option("Current walk position","-1"));
    floors.forEach((m,i)=>landing.add(new Option(m.name,String(i))));
    presentation.addWalkViews(landing);
    landing.add(new Option("Outside the model","-2"));
    const preferred=floors.findIndex(m=>/^walkable[_ -]start/i.test(m.name));
    if(scene.activeCamera!==walk && preferred>=0)landing.value=String(preferred);
    const sensor=window.isSecureContext && !!window.DeviceOrientationEvent;
    $("sensor").disabled=!sensor;
    $("sensor").checked=sensor && coarse();
    $("network").textContent=!window.isSecureContext?"Use HTTPS for headset and motion access. Touch controls still work.":
        ["localhost","127.0.0.1","[::1]"].includes(location.hostname)?"Local preview. Host a website export over HTTPS to open it on another device.":"Choose how to explore this model.";
    $("sessionNote").textContent=sensor?"":"Motion unavailable. Use drag controls.";
    readyXR=false;dialog.showModal();prepareXR();
}
$("vr").onclick=choose;
$("quality").onchange=()=>{
    if(!xr||navigating||preparing)return;
    xr.renderTarget.dispose();
    xr.renderTarget=xr.baseExperience.sessionManager.getWebXRRenderTarget(questOptions());
};
$("dismiss").onclick=()=>dialog.close();
$("quest").onclick=async()=>{
    if(!readyXR || !xr || busy || navigating)return;
    try{
        stand();halt();busy=true;dialog.close();note();
        await xr.baseExperience.enterXRAsync("immersive-vr","local-floor",xr.renderTarget);
    }catch(e){
        navigating=false;lighting();
        const msg="Could not start VR. "+(e.message||e);
        if(dialog.open)$("sessionNote").textContent=msg;
        else hint(msg);
    }finally{busy=false;}
};

// Device orientation angles are Z-X'-Y'' on the handset. Convert to the camera's
// Y-up frame and compensate for portrait/landscape, then align yaw on first sample.
function onOrientation(e){
    if(!sensorActive||![e.alpha,e.beta,e.gamma].every(Number.isFinite))return;
    const rad=Math.PI/180, screenAngle=screen.orientation?.angle??window.orientation??0;
    orientation=Q.RotationYawPitchRoll(e.alpha*rad,e.beta*rad,-e.gamma*rad)
        .multiply(Q.RotationAxis(B.Axis.X,-Math.PI/2))
        .multiply(Q.RotationAxis(B.Axis.Z,-screenAngle*rad)).normalize();
    clearTimeout(orientationTimer);
    if(!calibration){
        onOrientationFromLast();
        hint(phone==="split"?"Motion on · Tap for controls":"Motion on · Hold arrows to move");
    }
    walk.rotationQuaternion=calibration.multiply(orientation);
}
function stopSensor(){
    sensorActive=false;orientation=calibration=null;
    window.removeEventListener("deviceorientation",onOrientation);
    clearTimeout(orientationTimer);
    if(walk.rotationQuaternion){
        walk.rotation.copyFrom(walk.rotationQuaternion.toEulerAngles());
        walk.rotation.z=0;walk.rotationQuaternion=null;
    }
}
async function requestMotion(session){
    try{
        const device=window.DeviceOrientationEvent;
        if(device?.requestPermission && await device.requestPermission()!=="granted")throw Error("Motion permission declined.");
        if(session!==sessionNumber||!phone)return;
        sensorActive=true;
        window.addEventListener("deviceorientation",onOrientation);
        orientationTimer=setTimeout(()=>{
            if(!orientation && session===sessionNumber){
                stopSensor();hint("No motion readings. Drag to look.");
            }
        },3500);
    }catch{
        if(session===sessionNumber)hint("Motion unavailable. Drag to look.");
    }
}
function recenter(){
    calibration=null;
    if(orientation)onOrientationFromLast();
    else walk.rotation.set(0,startHeading,0);
}
function onOrientationFromLast(){
    const dir=new V(0,0,-1);
    dir.rotateByQuaternionToRef(orientation,dir);
    calibration=Q.RotationAxis(B.Axis.Y,startHeading-Math.atan2(-dir.x,-dir.z));
    walk.rotationQuaternion=calibration.multiply(orientation);
}
$("recenter").onclick=recenter;
canvas.addEventListener("pointerdown",e=>{
    if(!phone)return;
    canvas.setPointerCapture(e.pointerId);
    rotating={id:e.pointerId,x:e.clientX,y:e.clientY};
});
canvas.addEventListener("pointermove",e=>{
    if(!phone||orientation||rotating?.id!==e.pointerId)return;
    walk.rotation.y-=(e.clientX-rotating.x)*.005;
    walk.rotation.x=B.Scalar.Clamp(walk.rotation.x-(e.clientY-rotating.y)*.005,-1.5,1.5);
    rotating.x=e.clientX;rotating.y=e.clientY;
});
canvas.addEventListener("pointerup",e=>{
    if(phone==="split")showControls();
    rotating=null;
});
canvas.addEventListener("pointercancel",()=>rotating=null);

function beginPhone(which){
    if(phone || navigating || busy)return;
    if(which==="split" && innerWidth<innerHeight){
        $("sessionNote").textContent="Turn your phone sideways, then select Split view.";
        return;
    }
    try{stand();}catch(e){$("sessionNote").textContent=e.message;return;}
    const wantsMotion=$("sensor").checked;
    dialog.close();halt();walk.detachControl();phone=which;navigating=true;
    previousInertia=walk.inertia;walk.inertia=0;
    document.body.classList.add("phone");
    showControls();refreshPad();lighting();
    if(which==="split"){
        document.body.classList.add("stereo");
        // Parallel eye cameras, 64 mm apart. No lens-specific distortion profile.
        eyes=[0,1].map(i=>{
            const eye=new B.FreeCamera(i?"Right eye":"Left eye",walk.position.clone(),scene);
            eye.viewport=new B.Viewport(i*.5,0,.5,1);
            eye.minZ=.035;eye.maxZ=walk.maxZ;eye.fov=1.35;
            eye.rotationQuaternion=Q.Identity();
            return eye;
        });
        scene.activeCameras=eyes;
    }
    engine.resize();
    hint("Drag to look"+(which==="hand"?" · Hold arrows to move":""));
    const session=++sessionNumber;
    if(wantsMotion)requestMotion(session);
    if(stage.requestFullscreen && !document.fullscreenElement)
        stage.requestFullscreen({navigationUI:"hide"}).catch(()=>{ /* CSS covers the viewport. */ });
}
function exitPhone(){
    if(!phone)return;
    sessionNumber++;stopSensor();halt();hint("");clearTimeout(controlTimer);
    scene.activeCameras=null;scene.activeCamera=walk;
    for(const eye of eyes)eye.dispose();
    eyes=[];phone="";navigating=false;
    walk.inertia=previousInertia;walk.cameraDirection.setAll(0);
    walk.attachControl(canvas,true);$("inset").hidden=true;
    document.body.classList.remove("phone","stereo");
    if(document.fullscreenElement===stage)document.exitFullscreen().catch(()=>{});
    refreshPad();engine.resize();lighting();canvas.focus();
}
$("hand").onclick=()=>beginPhone("hand");
$("split").onclick=()=>beginPhone("split");
$("leave").onclick=exitPhone;
// Some touch browsers omit the synthetic click following a canvas drag.
for(const [id,action] of [["leave",exitPhone],["recenter",recenter]]){
    $(id).onpointerup=e=>{
        if(e.pointerType==="touch" && document.elementFromPoint(e.clientX,e.clientY)===$(id)){
            e.preventDefault();action();
        }
    };
}
document.addEventListener("fullscreenchange",()=>{if(!document.fullscreenElement)exitPhone();});
window.addEventListener("keydown",e=>{if(e.key==="Escape")exitPhone();});
window.addEventListener("resize",()=>{
    if(phone==="split" && innerHeight>innerWidth){exitPhone();hint("Split view needs landscape orientation.");}
});
window.updateImmersive=()=>{
    if(move && scene.activeCamera===walk && phone!=="split"){
        const forward=walk.getForwardRay().direction;
        forward.y=0;forward.normalize();
        const right=new V(-forward.z,0,forward.x);
        const step=1.45*Math.min(.05,engine.getDeltaTime()/1000);
        walk.cameraDirection.addInPlace(forward.scale(move.z*step*(1-walk.inertia)))
            .addInPlace(right.scale(move.x*step*(1-walk.inertia)));
    }
    if(!eyes.length)return;
    const q=walk.rotationQuaternion||Q.RotationYawPitchRoll(walk.rotation.y,walk.rotation.x,0);
    const offset=new V(.032,0,0);offset.rotateByQuaternionToRef(q,offset);
    for(let i=0;i<2;i++){
        eyes[i].rotationQuaternion.copyFrom(q);
        eyes[i].position.copyFrom(walk.position).addInPlace(offset.scale(i?1:-1));
    }
};
