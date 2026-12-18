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
// Own movement once. Babylon still handles drag, pointer lock and wall collisions.
walk.inputs.removeByType("FreeCameraKeyboardMoveInput");
walk.inputs.removeByType("FreeCameraGamepadInput");
const held=new Set(),lockButton=$("mouseLook");
let padTurn=false,xrWalk=false,stickId=null,controllerSeen=false;
function walking(){
    return scene.activeCamera===walk && !busy && !document.hidden && !dialog.open &&
        !document.querySelector("dialog[open]:not(.dockedTimeline)") &&
        !($("timeline").open&&film.running()) && !document.body.matches(".filming,.playing,.placing");
}
function canType(target){
    return target?.matches?.("input,select,textarea,[contenteditable=true]");
}
function releaseInput(){
    held.clear();move=null;rotating=null;stickId=null;padTurn=false;
    $("pad").style.removeProperty("--sx");$("pad").style.removeProperty("--sy");
    walk.cameraDirection.setAll(0);walk.cameraRotation.setAll(0);
}
function toggleLock(){
    if(document.pointerLockElement===canvas){document.exitPointerLock();return;}
    if(!walking()||phone||!canvas.requestPointerLock)return;
    canvas.focus();
    try{canvas.requestPointerLock()?.catch(()=>hint("Mouse capture unavailable. Drag to look."));}
    catch{hint("Drag to look.");}
}
lockButton.onclick=toggleLock;
document.addEventListener("pointerlockchange",()=>{
    releaseInput();
    lockButton.textContent=document.pointerLockElement===canvas?"Esc to release":"Lock mouse · F";
});
window.addEventListener("keydown",e=>{
    if(!walking()||canType(e.target)||e.altKey||e.ctrlKey||e.metaKey||phone==="split")return;
    if(e.code==="KeyF"&&!e.repeat){toggleLock();return;}
    if(!/^(Key[WASD]|Arrow(Left|Right|Up|Down)|Shift(Left|Right))$/.test(e.code))return;
    e.preventDefault();held.add(e.code);
});
window.addEventListener("keyup",e=>held.delete(e.code));
document.addEventListener("focusin",e=>{if(canType(e.target))releaseInput();});
function stick(x,y,zone=.16){
    const length=Math.hypot(x,y);
    if(!Number.isFinite(length)||length<=zone)return [0,0];
    const k=Math.min(1,(length-zone)/(1-zone))/length;
    return [x*k,y*k];
}
const pad=$("pad");
function readStick(e){
    if(e.pointerId!==stickId)return;
    const r=pad.getBoundingClientRect();
    const [x,y]=stick((e.clientX-r.left-r.width/2)/(r.width*.34),(e.clientY-r.top-r.height/2)/(r.height*.34),.09);
    move={x,z:-y};
    pad.style.setProperty("--sx",x*33+"px");pad.style.setProperty("--sy",y*33+"px");
}
pad.oncontextmenu=e=>e.preventDefault();
pad.onpointerdown=e=>{
    if(stickId!==null||!walking())return;
    e.preventDefault();stickId=e.pointerId;pad.setPointerCapture(e.pointerId);readStick(e);
};
pad.onpointermove=readStick;
pad.onpointercancel=pad.onpointerup=pad.onlostpointercapture=e=>{
    if(e.pointerId!==stickId)return;
    stickId=null;move=null;pad.style.removeProperty("--sx");pad.style.removeProperty("--sy");
};
for(const button of pad.querySelectorAll("button")){
    button.onkeydown=e=>{
        if(e.code==="Space"||e.code==="Enter"){
            e.preventDefault();move={x:Number(button.dataset.dx||0),z:Number(button.dataset.dz||0)};
        }
    };
    button.onkeyup=button.onblur=()=>{if(stickId===null)move=null;};
}
function step(cam,x,z,speed,dt){
    const length=Math.hypot(x,z);
    if(!length)return;
    const front=cam.getForwardRay().direction;front.y=0;front.normalize();
    const delta=new V(front.x*z-front.z*x,0,front.z*z+front.x*x).scaleInPlace(speed*dt/Math.max(1,length));
    if(cam===walk){
        walk.cameraDirection.addInPlace(delta.scaleInPlace(1-walk.inertia));
    }else{
        // Move the XR reference space, leaving the tracked head pose alone.
        const coordinator=scene.collisionCoordinator,collider=coordinator.createCollider();
        collider._radius=new V(.19,.53,.19);
        const origin=cam.position.subtract(new V(0,.69,0));
        coordinator.getNewPosition(origin,delta,collider,3,null,(_,p)=>{
            cam.position.addInPlace(p.subtract(origin));
        },cam.uniqueId);
    }
}
function updateTravel(){
    const dt=Math.min(.05,engine.getDeltaTime()/1000);
    lockButton.hidden=!walking()||!!phone||coarse()||!canvas.requestPointerLock||document.body.classList.contains("playing");
    if(xrWalk&&xr?.baseExperience.state===B.WebXRState.IN_XR){
        const session=xr.baseExperience.sessionManager.session,cam=xr.baseExperience.camera;
        if(!session||session.visibilityState==="hidden"||document.hidden)return;
        let turn=0;
        for(const source of session.inputSources){
            const axes=source.gamepad?.axes;
            if(!axes||axes.length<4)continue;
            if(source.handedness==="left"){
                const [x,y]=stick(axes[2],axes[3],.2);
                step(cam,x,-y,1.35,dt);
            }else if(source.handedness==="right")turn=axes[2];
        }
        if(Math.abs(turn)<.35)padTurn=false;
        if(!padTurn&&Math.abs(turn)>.7){
            const yaw=Q.RotationAxis(B.Axis.Y,-Math.sign(turn)*Math.PI/6);
            cam.rotationQuaternion.copyFrom(yaw.multiply(cam.rotationQuaternion));padTurn=true;
        }
        return;
    }
    if(!walking()||phone==="split"){
        if(held.size||move)releaseInput();
        if(document.pointerLockElement===canvas)document.exitPointerLock();
        return;
    }
    const down=(a,b)=>Number(held.has(a)||held.has(b));
    let x=down("KeyD","ArrowRight")-down("KeyA","ArrowLeft")+(move?.x||0);
    let z=down("KeyW","ArrowUp")-down("KeyS","ArrowDown")+(move?.z||0);
    let run=held.has("ShiftLeft")||held.has("ShiftRight");
    if(!document.hidden&&document.hasFocus()&&!canType(document.activeElement)){
        let gp;
        try{gp=Array.from(navigator.getGamepads?.()||[]).find(g=>g?.connected&&g.mapping==="standard"&&g.axes.length>=4);}catch{}
        if(gp){
            if(!controllerSeen){hint("Left stick to walk · Right stick to look · Hold A to run");controllerSeen=true;}
            const [dx,dy]=stick(gp.axes[0],gp.axes[1]),[rx,ry]=stick(gp.axes[2],gp.axes[3]);
            x+=dx;z-=dy;run||=gp.buttons[0]?.pressed||gp.buttons[10]?.pressed;
            if(!orientation){
                walk.rotation.y-=rx*dt*2.25;
                walk.rotation.x=B.Scalar.Clamp(walk.rotation.x-ry*dt*1.65,-1.48,1.48);
            }
        }else controllerSeen=false;
    }
    step(walk,x,z,run?3.25:1.55,dt);
}

function halt(){releaseInput();}
window.addEventListener("blur",halt);
document.addEventListener("visibilitychange",()=>{if(document.hidden)halt();});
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
                if(!navigating){xrWalk=false;halt();engine.resize();refreshPad();}
                lighting();
            });
        }
        readyXR=true;controller.disabled=false;
        $("travel").options[0].disabled=!floors.length;
        if(!floors.length)$("travel").value="walk";
        $("quality").disabled=false;
        describeTravel();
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
function describeTravel(){
    if(!readyXR)return;
    $("xrStatus").textContent=$("travel").value==="walk"
        ?"Left stick to move. Right stick turns in 30° steps."
        :"Use a controller to teleport to marked floors.";
}
$("travel").onchange=describeTravel;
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
        xrWalk=$("travel").value==="walk";
        if(xr.teleportation){
            if(xrWalk&&xr.teleportation.attached)xr.teleportation.detach();
            // The features manager attaches enabled features at session start.
            xr.teleportation.disableAutoAttach=xrWalk;
        }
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
        hint(phone==="split"?"Motion on · Tap for controls":"Motion on · Move with the stick");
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
    if(!phone||rotating)return;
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
    if(rotating?.id!==e.pointerId)return;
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
    hint("Drag to look"+(which==="hand"?" · Move with the stick":""));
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
    updateTravel();
    if(!eyes.length)return;
    const q=walk.rotationQuaternion||Q.RotationYawPitchRoll(walk.rotation.y,walk.rotation.x,0);
    const offset=new V(.032,0,0);offset.rotateByQuaternionToRef(q,offset);
    for(let i=0;i<2;i++){
        eyes[i].rotationQuaternion.copyFrom(q);
        eyes[i].position.copyFrom(walk.position).addInPlace(offset.scale(i?1:-1));
    }
};

window.resetWalkInput=releaseInput;
