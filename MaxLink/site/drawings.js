"use strict";
// Orthographic working sheets. All geometry is read from the current scene.
// (u,v) are world metres, right and up on the sheet. Depth increases toward the eye.
const drawings=(()=>{
    const dialog=$("drawingDesk");
    dialog.innerHTML=`
    <div class="sheetBar"><h2>Drawings</h2><select id="drawingView" aria-label="Projection">
    <option value="plan">Floor plan</option><option value="front">Front elevation</option>
    <option value="back">Rear elevation</option><option value="left">Left elevation</option><option value="right">Right elevation</option>
    </select><div class="sheetActions"><button id="sheetSVG">Save SVG</button><button id="sheetPrint">Print / PDF</button><button id="sheetSet">Print set</button><button id="sheetDone">Done</button></div></div>
    <div id="setOptions" hidden>
     <h3>Choose sheets</h3><div id="setViews"></div>
     <label><input id="setDimensions" type="checkbox" checked> Include overall dimensions</label>
     <div class="sheetActions"><button id="setGo">Print selected</button><button id="setCancel">Cancel</button></div>
     <p id="setStatus" role="status"></p>
    </div>
    <div id="drawingBody">
    <div class="sheetPanel">
      <h3>Sheet setup</h3>
      <div id="planSetup"><label>Floor<select id="drawingFloor"></select></label>
      <label>Cut above floor (m)<input id="drawingCut" type="number" min=".01" max="5" step=".05" value="1.20"></label></div>
      <label>Paper<select id="drawingPaper"><option>A3</option><option>A4</option><option>Letter</option><option>Tabloid</option></select></label>
      <label>Orientation<select id="drawingOrientation"><option value="auto">Auto</option><option value="wide">Landscape</option><option value="tall">Portrait</option></select></label>
      <label>Scale<select id="drawingScale"><option value="0">Fit to sheet</option><option value="25">1:25</option><option value="50">1:50</option>
      <option value="75">1:75</option><option value="100">1:100</option><option value="150">1:150</option><option value="200">1:200</option><option value="48">¼″ = 1′</option><option value="96">⅛″ = 1′</option></select></label>
      <label>Units<select id="drawingUnit"><option value="mm">Millimeters</option><option value="m">Meters</option><option value="ft">Feet &amp; inches</option></select></label>
      <label class="sheetCheck"><input type="checkbox" id="drawingFurnish"> Include furnishings</label>
      <label class="sheetCheck"><input type="checkbox" id="drawingSite"> Include site</label>
      <label>Title<input id="drawingTitle" maxlength="42"></label>
      <h3>Dimension chains</h3>
      <label>Direction<select id="chainAxis"><option value="0">Horizontal</option><option value="1">Vertical</option></select></label>
      <label>Snap<select id="chainSnap"><option value="edge">Linework</option><option value="end">Cut endpoint</option><option value="mid">Cut midpoint</option><option value="fine">1 cm grid</option><option value="grid">10 cm grid</option><option value="free">Free</option></select></label>
      <div class="sheetActions"><button id="startChain">New chain</button><button id="chainOffset" disabled>Place line</button></div>
      <button id="wholeDimensions" title="Dimension the outermost projected geometry">Overall dimensions</button>
      <div class="sheetActions"><button id="chainUndo">Undo</button><button id="chainRedo">Redo</button></div>
      <div id="chainList"></div>
      <div id="chainEditor" hidden>
       <label>Reference<select id="chainPoint"></select></label>
       <label>Across (m)<input type="number" step="any" required id="chainU"></label>
       <label>Up (m)<input type="number" step="any" required id="chainV"></label>
       <label>Line (m)<input type="number" step="any" required id="chainLine"></label>
       <button id="chainRepick">Pick on drawing</button>
       <div class="sheetActions"><button id="chainSave">Apply</button><button id="chainCancel">Cancel</button></div>
       <p id="chainPreview" role="status"></p>
      </div>
      <p>Print at 100% on the selected paper with margins and headers off. Check the scale bar against a ruler.</p>
    </div>
    <div class="sheetCanvas"><div id="sheetScroll"><div id="sheetMount"></div></div>
     <div class="sheetBottom"><span id="sheetHint" role="status"></span><div class="sheetActions">
       <button id="drawingMinus" aria-label="Zoom drawing out">−</button><button id="drawingFit">Fit</button><button id="drawingPlus" aria-label="Zoom drawing in">+</button>
     </div></div>
    </div></div>`;
    const papers={A3:[420,297],A4:[297,210],Letter:[279.4,215.9],Tabloid:[431.8,279.4]};
    const views={plan:[1,-3,2],front:[1,2,3],back:[-1,2,-3],left:[3,2,-1],right:[-3,2,1]};
    const names=["plan","front","back","left","right"];
    const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
    const view=()=>$("drawingView").value,top=()=>view()==="plan";
    const floor=()=>+$("drawingFloor").value,cut=()=>floor()+ +$("drawingCut").value;
    const key=()=>top()?"plan/"+floor().toFixed(3):view();
    const title=()=>$("drawingTitle").value.trim()||current.title;
    const hint=t=>$("sheetHint").textContent=t;
    const ns="http://www.w3.org/2000/svg",ink="#1a3035",dim="#005965";
    let data=[],activeChain=null,offsetting=false,undo=[],redo=[],zoom=1,art,box,svg,marks,renderId=0,dirty=false;
    function tag(parent,name,attrs={},text){
        const el=document.createElementNS(ns,name);
        for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
        if(text!==undefined)el.textContent=text;
        parent?.append(el);return el;
    }
    const line=(parent,x1,y1,x2,y2,weight=.2,color=ink)=>tag(parent,"line",{x1,y1,x2,y2,stroke:color,"stroke-width":weight});
    const text=(parent,x,y,t,size=3,anchor="start",fill=ink)=>tag(parent,"text",{x,y,fill,"font-size":size,"text-anchor":anchor},t);
    function geometry(){
        const layers=audit.layerMap(),list=[],site=$("drawingSite").checked,furniture=$("drawingFurnish").checked;
        const gates=new Set((current.doors||[]).filter(d=>d.gate).map(d=>d.id));
        const placed=furniture?library.placements().flatMap(r=>r.pieces.map(p=>p.source)):[];
        const projection=views[view()];
        const project=(x,y,z)=>projection.map(n=>Math.sign(n)*[x,y,z][Math.abs(n)-1]);
        let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity,skipped=0;
        const bottom=top()?floor()-.08:-Infinity,limit=top()?cut():Infinity;
        for(const m of new Set([...active.meshes,...sceneObjects.extras(),...placed])){
            if(!m.isEnabled()||!m.isVisible||!m.getTotalVertices()||m.isDisposed())continue;
            const layer=layers.get(m);
            if(!site&&["Landscape","Fence"].includes(layer)||!furniture&&layer==="Furniture and decor")continue;
            if(m.hasThinInstances||m.skeleton){skipped++;continue;}
            const matrix=m.computeWorldMatrix(true).m,b=m.getBoundingInfo().boundingBox,lo=b.minimumWorld,hi=b.maximumWorld;
            if(hi.y<bottom||lo.y>limit)continue;
            if(top()&&layer==="Roof")continue;
            if(!site&&m.name.startsWith("Swing ")&&gates.has(m.name.split(" ")[1]))continue;
            if(!site&&current.showcase==="blueprint"&&/^Floor • Veranda (stone|brick)$/.test(m.name))continue;
            const verts=m.getVerticesData("position"),indices=m.getIndices();
            if(!verts||indices?.length===0)continue;
            const p=project(lo.x,lo.y,lo.z),q=project(hi.x,hi.y,hi.z);
            x0=Math.min(x0,p[0],q[0]);x1=Math.max(x1,p[0],q[0]);
            y0=Math.min(y0,p[1],q[1]);y1=Math.max(y1,p[1],q[1]);
            list.push({verts,indices,matrix,siteTrim:!site&&current.showcase==="blueprint"&&m.name==="Joinery stone"});
        }
        if(!list.length||!(x1>x0&&y1>y0))throw Error("No visible geometry in this view. Check the floor and layers.");
        return {list,x0,x1,y0,y1,bottom,limit,projection,skipped};
    }

    // A depth buffer removes hidden lines in elevation and clips plans to
    // the selected storey. Creases, material boundaries and silhouettes are
    // rasterised at sheet resolution. Actual cut edges stay as vector paths.
    function raster(g){
        const {list,x0,x1,y0,y1,projection,limit,bottom}=g;
        const step=2500/Math.max(x1-x0,y1-y0);
        const w=Math.ceil((x1-x0)*step)+3,h=Math.ceil((y1-y0)*step)+3;
        const depth=new Float32Array(w*h).fill(-Infinity),ids=new Uint32Array(w*h);
        const normals=new Int16Array(w*h*3),cuts=[],verts3=new Float64Array(3);
        function triangle(ax,ay,az,bx,by,bz,cx,cy,cz,id){
            if(Math.min(az,bz,cz)>limit||Math.max(az,bz,cz)<bottom)return;
            if(az>limit||bz>limit||cz>limit){
                const seg=[];
                function cross(px,py,pz,qx,qy,qz){
                    if((pz>limit)===(qz>limit))return;
                    const t=(limit-pz)/(qz-pz);
                    seg.push(px+t*(qx-px),py+t*(qy-py));
                }
                cross(ax,ay,az,bx,by,bz);cross(bx,by,bz,cx,cy,cz);cross(cx,cy,cz,ax,ay,az);
                if(seg.length===4)cuts.push(seg);
            }
            const x=bx-ax,y=by-ay,z=(bz-az)*step,u=cx-ax,v=cy-ay,r=(cz-az)*step;
            const nz=x*v-y*u;
            if(Math.abs(nz)<.0001)return;
            const nx=y*r-z*v,ny=z*u-x*r;
            const scale=1000*Math.sign(nz)/Math.hypot(nx,ny,nz);
            const left=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),right=Math.min(w-1,Math.floor(Math.max(ax,bx,cx)));
            const start=Math.max(0,Math.ceil(Math.min(ay,by,cy))),end=Math.min(h-1,Math.floor(Math.max(ay,by,cy)));
            for(let j=start;j<=end;j++){
                const dy=j-ay;
                for(let i=left;i<=right;i++){
                    const dx=i-ax,b=(dx*v-dy*u)/nz,c=(dy*x-dx*y)/nz;
                    if(b< -1e-7||c< -1e-7||b+c>1.0000001)continue;
                    const d=az+(b*z+c*r)/step,k=j*w+i;
                    if(d<=depth[k]||d>limit||d<bottom)continue;
                    depth[k]=d;ids[k]=id;
                    normals[k*3]=nx*scale;normals[k*3+1]=ny*scale;normals[k*3+2]=nz*scale;
                }
            }
        }
        let id=0;
        const extents=[[Infinity,0],[-Infinity,0],[0,Infinity],[0,-Infinity]];
        function include(u,v){
            if(u<extents[0][0]||u===extents[0][0]&&v>extents[0][1])extents[0]=[u,v];
            if(u>extents[1][0]||u===extents[1][0]&&v>extents[1][1])extents[1]=[u,v];
            if(v<extents[2][1]||v===extents[2][1]&&u<extents[2][0])extents[2]=[u,v];
            if(v>extents[3][1]||v===extents[3][1]&&u<extents[3][0])extents[3]=[u,v];
        }
        const [a,b,c]=projection,ix=Math.abs(a)-1,iy=Math.abs(b)-1,iz=Math.abs(c)-1;
        for(const {verts,indices,matrix:m,siteTrim} of list){
            const pos=new Float32Array(verts.length);
            for(let i=0;i<verts.length;i+=3){
                const x=verts[i],y=verts[i+1],z=verts[i+2];
                for(let k=0;k<3;k++)verts3[k]=m[k]*x+m[4+k]*y+m[8+k]*z+m[12+k];
                if(siteTrim&&verts3[0]>8){pos[i]=NaN;continue;}
                pos[i]=1+(Math.sign(a)*verts3[ix]-x0)*step;
                pos[i+1]=1+(y1-Math.sign(b)*verts3[iy])*step;
                pos[i+2]=Math.sign(c)*verts3[iz];
            }
            id++;
            const len=indices?.length??verts.length/3;
            for(let i=0;i+2<len;i+=3){
                const A=3*(indices?.[i]??i),B=3*(indices?.[i+1]??i+1),C=3*(indices?.[i+2]??i+2);
                if(siteTrim&&!Number.isFinite(pos[A]+pos[B]+pos[C]))continue;
                if(Math.min(pos[A+2],pos[B+2],pos[C+2])<bottom&&Math.max(pos[A+2],pos[B+2],pos[C+2])>=bottom){
                    for(const [a,b] of [[A,B],[B,C],[C,A]]){
                        if((pos[a+2]<bottom)===(pos[b+2]<bottom))continue;
                        const t=(bottom-pos[a+2])/(pos[b+2]-pos[a+2]);
                        include(pos[a]+t*(pos[b]-pos[a]),pos[a+1]+t*(pos[b+1]-pos[a+1]));
                    }
                }
                if(Math.min(pos[A+2],pos[B+2],pos[C+2])<=limit&&Math.max(pos[A+2],pos[B+2],pos[C+2])>=bottom){
                    for(const j of [A,B,C])if(pos[j+2]>=bottom&&pos[j+2]<=limit)include(pos[j],pos[j+1]);
                }
                triangle(pos[A],pos[A+1],pos[A+2],pos[B],pos[B+1],pos[B+2],pos[C],pos[C+1],pos[C+2],id);
            }
        }
        const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
        const pen=canvas.getContext("2d"),pixels=pen.createImageData(w,h),edges=new Uint8Array(w*h);
        function edge(i,j){
            if(ids[i]!==ids[j]||Math.abs(depth[i]-depth[j])*step>4)return true;
            return normals[3*i]*normals[3*j]+normals[3*i+1]*normals[3*j+1]+normals[3*i+2]*normals[3*j+2]<825000;
        }
        for(let i=0;i<depth.length;i++){
            if(!ids[i])continue;
            const boundary=edge(i,i-1)||edge(i,i+1)||edge(i,i-w)||edge(i,i+w);
            if(boundary)edges[i]=1;
            const grey=boundary?36:Math.round(227+26*normals[3*i+2]/1000);
            pixels.data.fill(grey,4*i,4*i+3);pixels.data[4*i+3]=255;
        }
        for(const [x,y,s,t] of cuts){include(x,y);include(s,t);}
        if(!Number.isFinite(extents[0][0]))throw Error("This cut misses the model. Try another floor.");
        pen.putImageData(pixels,0,0);
        const span=[extents[1][0]-extents[0][0],extents[3][1]-extents[2][1]];
        return {w,h,x0:x0-1/step,y1:y1+1/step,step,edges,cuts,extents,span,image:canvas.toDataURL(),skipped:g.skipped};
    }


    const project=([u,v])=>[box.x+(u-art.x0)*box.k,box.y+(art.y1-v)*box.k];
    const world=([x,y])=>[art.x0+(x-box.x)/box.k,art.y1-(y-box.y)/box.k];
    function length(m){
        if($("drawingUnit").value==="m")return m.toFixed(3)+" m";
        if($("drawingUnit").value==="mm")return String(Math.round(m*1000));
        const eighths=Math.round(m/.0254*8),feet=Math.floor(eighths/96),inch=Math.floor(eighths%96/8);
        return feet+"′ "+inch+["","⅛","¼","⅜","½","⅝","¾","⅞"][eighths%8]+"″";
    }
    function chain(g,d,preview=false){
        const axis=d.axis,other=1-axis;
        const pts=d.points.map(project).sort((p,q)=>p[axis]-q[axis]);
        const at=axis?project([d.offset,0])[0]:project([0,d.offset])[1];
        const out=at<pts.reduce((n,p)=>n+p[other],0)/pts.length?-1:1;
        const group=tag(g,"g",{"data-chain":true});
        const color=preview?"#ce4f18":dim;
        const draw=(a,b,c,e,weight=.19)=>axis?line(group,b,a,e,c,weight,color):line(group,a,b,c,e,weight,color);
        function span(first,last,y){
            const x1=first[axis],x2=last[axis],mid=(x1+x2)/2;
            const t=length((x2-x1)/box.k),size=2.9;
            draw(x1-1,y,x2+1,y);
            draw(x1-1.15,y+1.15,x1+1.15,y-1.15,.4);draw(x2-1.15,y+1.15,x2+1.15,y-1.15,.4);
            const l=axis?text(group,y-1,mid,t,size,"middle",color):text(group,mid,y-1,t,size,"middle",color);
            if(axis)l.setAttribute("transform","rotate(-90 "+(y-1)+" "+mid+")");
            l.setAttribute("paint-order","stroke");l.setAttribute("stroke","white");l.setAttribute("stroke-width",.9);
            if(x2-x1<t.length*1.65+1)l.setAttribute("font-size",2.3);
        }
        const overall=pts.length>2?at+out*8:at;
        for(const [i,p] of pts.entries()){
            const end=i===0||i===pts.length-1?overall:at;
            const sign=Math.sign(end-p[other])||out;
            draw(p[axis],p[other]+sign*.9,p[axis],end+sign*1.8,.13);
            if(i)span(pts[i-1],p,at);
            if(preview)tag(group,"circle",{cx:p[0],cy:p[1],r:1.2,fill:color});
        }
        if(pts.length>2)span(pts[0],pts.at(-1),overall);
    }
    let editing=null,repick=false;
    function clearPreview(){
        marks?.querySelector("[data-preview]")?.remove();
        marks?.querySelector("[data-editing]")?.removeAttribute("visibility");
        marks?.querySelector("[data-editing]")?.removeAttribute("data-editing");
    }
    function stopEdit(){
        clearPreview();
        editing=null;repick=false;$("chainEditor").hidden=true;
        $("sheetMount").classList.toggle("chaining",!!activeChain);
    }
    function edit(d){
        stopEdit();
        const original=marks.querySelectorAll("[data-chain]")[data.filter(item=>item.view===key()).indexOf(d)];
        const copy=structuredClone(d),points=copy.points,select=$("chainPoint"),fields=[$("chainU"),$("chainV"),$("chainLine")];
        editing=copy;
        $("chainEditor").hidden=false;
        select.replaceChildren(...points.map((_,i)=>new Option("Point "+(i+1),i)));
        const preview=$("chainPreview");
        function check(){
            clearPreview();
            if(fields.some(f=>!f.checkValidity()||Math.abs(f.valueAsNumber)>=1e6)){
                preview.textContent="Enter valid drawing coordinates.";return false;
            }
            const a=points.map(p=>p[d.axis]).sort((a,b)=>a-b);
            if(a.some((v,i)=>i&&v-a[i-1]<.001)){
                preview.textContent="Separate references by at least 1 mm.";return false;
            }
            const layer=tag(marks,"g",{"data-preview":true});
            original.setAttribute("data-editing","");original.setAttribute("visibility","hidden");
            chain(layer,copy,true);
            const [cx,cy]=project(points[select.selectedIndex]);
            tag(layer,"circle",{cx,cy,r:2.3,fill:"none",stroke:"#ce4f18","stroke-width":.55});
            preview.textContent="Total "+length(a.at(-1)-a[0])+(d.overall?" · Apply converts to a manual chain.":"");
            return true;
        }
        function show(){
            repick=false;$("sheetMount").classList.remove("chaining");
            fields.forEach((f,i)=>f.value=+([...points[select.selectedIndex],copy.offset][i].toFixed(6)));
            check();
        }
        copy.pick=p=>{points[select.selectedIndex]=p;show();};
        fields.forEach((f,i)=>f.oninput=()=>{
            if(i===2)copy.offset=f.valueAsNumber;
            else points[select.selectedIndex][i]=f.valueAsNumber;
            check();
        });
        let previous=0;
        select.onchange=()=>{
            if(!check()){select.selectedIndex=previous;return;}
            previous=select.selectedIndex;show();
        };
        $("chainRepick").onclick=()=>{
            repick=true;$("sheetMount").classList.add("chaining");
            preview.textContent="Pick a new reference using the selected snap.";
        };
        $("chainSave").onclick=()=>{
            if(!check())return;
            storeChange();delete copy.pick;delete copy.overall;
            data[data.indexOf(d)]=copy;paint();
        };
        $("chainCancel").onclick=()=>{stopEdit();update();};
        show();update();select.focus();
    }
    function paint(){
        stopEdit();
        if(!marks)return;
        marks.replaceChildren();
        const list=$("chainList");list.replaceChildren();
        for(const d of data.filter(d=>d.view===key())){
            if(d.overall)overall(d);
            chain(marks,d);
            const row=document.createElement("div"),del=document.createElement("button");
            const a=d.points.map(p=>p[d.axis]);
            row.textContent=(d.axis?"Vertical":"Horizontal")+" · "+length(Math.max(...a)-Math.min(...a));
            del.textContent="Remove";del.onclick=()=>{storeChange();data.splice(data.indexOf(d),1);paint();};
            const change=document.createElement("button");change.textContent="Edit";
            change.disabled=del.disabled=!!activeChain;change.onclick=()=>edit(d);
            row.append(change,del);list.append(row);
        }
        if(activeChain?.points.length)chain(marks,activeChain,true);
        update();
    }
    function fit(){
        if(!svg)return;
        const holder=$("sheetScroll");
        svg.style.width=Math.max(1,Math.min(holder.clientWidth-34,(holder.clientHeight-34)*box.W/box.H))*zoom+"px";
    }
    function layout(){
        if(!art)return;
        const [a,b]=papers[$("drawingPaper").value];
        const wide=$("drawingOrientation").value==="auto"?art.span[0]>=art.span[1]:$("drawingOrientation").value==="wide";
        const W=wide?a:b,H=wide?b:a;
        const w=art.span[0]/art.step,h=art.span[1]/art.step;
        const required=1000*Math.max(w/(W-64),h/(H-76));
        const manual=+$("drawingScale").value;
        const ratio=manual||[10,20,25,40,50,75,100,125,150,200,250,300,400,500].find(n=>n>=required)||Math.ceil(required/100)*100;
        const k=1000/ratio,scale=k/art.step;
        const x=(W-w*k)/2-art.extents[0][0]*scale,y=(H-22-h*k)/2-art.extents[2][1]*scale;
        box={W,H,k,x,y,scale,ratio,overflow:w*k>W-22||h*k>H-44};
        svg=tag(null,"svg",{viewBox:"0 0 "+W+" "+H,width:W+"mm",height:H+"mm",
            "font-family":"Arial, sans-serif","aria-label":"Drawing preview"});
        tag(svg,"rect",{width:W,height:H,fill:"white"});
        const clip=tag(tag(svg,"defs"),"clipPath",{id:"drawingClip"});
        tag(clip,"rect",{x:10,y:10,width:W-20,height:H-42});
        const content=tag(svg,"g",{"clip-path":"url(#drawingClip)"});
        tag(content,"image",{href:art.image,x,y,width:art.w*scale,height:art.h*scale});
        if(art.cuts.length){
            const f=n=>n.toFixed(3);
            const path=art.cuts.map(([u,v,r,t])=>"M"+f(x+u*scale)+" "+f(y+v*scale)+"L"+f(x+r*scale)+" "+f(y+t*scale)).join("");
            tag(content,"path",{d:path,fill:"none",stroke:"#19282b","stroke-linecap":"round","stroke-width":.54});
        }
        marks=tag(content,"g");
        tag(svg,"rect",{x:9,y:9,width:W-18,height:H-18,fill:"none",stroke:ink,"stroke-width":.32});
        line(svg,9,H-31,W-9,H-31,.32);
        const div=W*.48;line(svg,div,H-31,div,H-9);
        const type=$("drawingView").selectedOptions[0].textContent;
        const floorText=$("drawingFloor").selectedOptions[0].textContent;
        const label=top()?floorText+"   /   Cut +"+(+$("drawingCut").value).toFixed(2)+" m":type;
        const levels={"Garden":"A001","Garage":"A100","Ground floor":"A101","Second floor":"A102"};
        const number=top()?(levels[floorText]||"A1"+String($("drawingFloor").selectedIndex+1).padStart(2,"0")):"A20"+names.indexOf(view());
        const name=title().slice(0,42);
        const heading=text(svg,13,H-22,name,Math.min(5.1,(div-19)/(.64*name.length)));
        heading.setAttribute("font-weight","bold");
        text(svg,13,H-14,label,3.15);
        text(svg,div+4,H-24,number+"    /    1:"+ratio+"    /    "+$("drawingPaper").value,3.1);
        text(svg,div+4,H-18,"Dimensions in "+$("drawingUnit").value+"   ·   "+new Date().toISOString().slice(0,10),2.65);
        text(svg,div+4,H-12.5,"Design review only   ·   Verify on site",2.55);
        const bar=[.01,.02,.05,.1,.2,.5,1,2,5,10,20,50,100,200,500].filter(n=>n*k<W*.18).at(-1)||.001;
        const bx=W-14-bar*k;
        for(let i=0;i<4;i++)tag(svg,"rect",{x:bx+i*bar*k/4,y:H-19,width:bar*k/4,height:2.6,fill:i%2?"white":ink,stroke:ink,"stroke-width":.2});
        text(svg,bx,H-21,"0",2.65);text(svg,W-14,H-21,bar+" m",2.65,"end");
        text(svg,W-14,H-12.5,"MaxLink   /   "+current.hash.slice(0,8),2.45,"end");
        $("sheetMount").replaceChildren(svg);fit();paint();
    }
    function update(){
        const n=activeChain?.points.length||0;
        $("startChain").textContent=activeChain?"Cancel":"New chain";
        $("chainOffset").disabled=n<2||offsetting;
        $("chainUndo").disabled=activeChain?!n:!undo.length;
        $("chainRedo").disabled=!!activeChain||!redo.length;
        $("chainAxis").disabled=!!activeChain;
        $("wholeDimensions").disabled=!!activeChain||box.overflow||data.filter(d=>d.view===key()&&d.overall).length===2;
        $("sheetSet").disabled=!!editing||!!activeChain||dirty;
        const hidden=data.filter(d=>d.view===key()).some(d=>{
            const pts=d.points.map(project),dir=d.axis,side=1-dir;
            const v=dir?project([d.offset,0])[0]:project([0,d.offset])[1];
            const margin=d.points.length>2?12:4;
            return v<10+margin||v>(dir?box.W-10:box.H-32)-margin||
                pts.some(([x,y])=>x<10||x>box.W-10||y<10||y>box.H-32);
        });
        $("sheetPrint").disabled=$("sheetSVG").disabled=dirty||!!editing||!!activeChain||box.overflow||hidden;
        hint(editing?"Orange marks show your preview. Apply or cancel before printing.":box.overflow?"Drawing exceeds the paper. Select Fit to sheet or a larger scale denominator.":hidden?
            "Dimensions extend beyond the sheet. Adjust the scale or remove the chain.":offsetting?
            "Tap beside the drawing to place the dimension line.":activeChain?n+" points · Pick reference points, then Place line.":
            "1:"+box.ratio+" · "+(art.skipped?art.skipped+" unsupported meshes omitted. ":"")+"Scroll to zoom. Drag to pan.");
    }


    function resetDraft(){
        activeChain=null;offsetting=false;
        $("sheetMount").classList.remove("chaining");
    }
    function storeChange(){
        const prior=structuredClone(data);
        undo.push(prior);if(undo.length>50)undo.shift();redo=[];
    }
    function step(back){
        if(activeChain){
            if(back){offsetting=false;activeChain.points.pop();}
        }else{
            const src=back?undo:redo;
            if(!src.length)return;
            (back?redo:undo).push(data);data=src.pop();
        }
        paint();
    }
    function coordinate(e){
        const rect=svg.getBoundingClientRect();
        return [(e.clientX-rect.left)*box.W/rect.width,(e.clientY-rect.top)*box.H/rect.height];
    }
    function snap(p){
        const raw=world(p);
        const choice=$("chainSnap").value;
        if(choice==="grid"||choice==="fine"){
            const k=choice==="fine"?100:10;
            return raw.map(n=>Math.round(n*k)/k);
        }
        if(choice==="free")return raw;
        const x=(p[0]-box.x)/box.scale,y=(p[1]-box.y)/box.scale;
        const reach=Math.min(60,(matchMedia("(pointer: coarse)").matches?16:10)*box.W/svg.getBoundingClientRect().width/box.scale);
        let nearest=null,best=reach**2;
        for(const seg of art.cuts){
            const [a,b,c,d]=seg,dx=c-a,dy=d-b;
            const along=clamp(((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1),0,1);
            const t=choice==="end"?Math.round(along):choice==="mid"?.5:along;
            const u=a+t*dx,v=b+t*dy,dist=(u-x)**2+(v-y)**2;
            if(dist<best){best=dist;nearest=[u,v];}
        }
        if(!nearest&&choice==="edge")for(let j=Math.max(0,Math.floor(y-reach));j<=Math.min(art.h-1,y+reach);j++)
            for(let i=Math.max(0,Math.floor(x-reach));i<=Math.min(art.w-1,x+reach);i++){
                if(!art.edges[j*art.w+i])continue;
                const d=(x-i)**2+(y-j)**2;
                if(d<best){best=d;nearest=[i,j];}
            }
        if(!nearest)return null;
        return [art.x0+nearest[0]/art.step,art.y1-nearest[1]/art.step];
    }
    function pick(e){
        if(dirty||!svg)return;
        if(repick&&editing){
            const pt=snap(coordinate(e));
            if(pt)editing.pick(pt);else hint("Move closer to a reference or change Snap.");
            return;
        }
        if(!activeChain)return;
        const p=coordinate(e),d=activeChain,axis=d.axis;
        if(offsetting){
            const y=p[1-axis],max=axis?box.W-10:box.H-32;
            const margin=d.points.length>2?12:4;
            if(y<10+margin||y>max-margin)return hint("Place the line farther inside the sheet border.");
            d.offset=world(p)[1-axis];storeChange();data.push(d);resetDraft();paint();return;
        }
        if(d.points.length>=40)return hint("Place the line before starting another chain.");
        const pt=snap(p);
        if(!pt)return hint("Move closer to a drawn edge or select Free snap.");
        if(d.points.some(q=>Math.abs(q[axis]-pt[axis])<.001))return hint("Pick a different position along the chain.");
        d.points.push(pt);
        d.offset=world(axis?[box.x+art.extents[0][0]*box.scale-7,0]:[0,box.y+art.extents[2][1]*box.scale-7])[1-axis];
        paint();
    }
    function refresh(){
        const id=++renderId;
        stopEdit();resetDraft();dirty=true;art=null;svg=null;marks=null;
        $("planSetup").hidden=!top();
        $("sheetMount").replaceChildren();$("chainList").replaceChildren();
        for(const k of ["sheetPrint","sheetSVG","sheetSet","startChain","chainUndo","chainRedo","chainOffset","wholeDimensions"])$(k).disabled=true;
        hint("Drawing visible geometry…");
        requestAnimationFrame(()=>requestAnimationFrame(()=>{
            if(id!==renderId||!dialog.open)return;
            try{
                art=raster(geometry());zoom=1;dirty=false;layout();$("startChain").disabled=false;
            }catch(err){hint(err.message);console.error(err);}
        }));
    }
    function zoomBy(factor,e){
        if(!svg)return;
        const pane=$("sheetScroll"),r=pane.getBoundingClientRect();
        const cx=e?.clientX??r.left+pane.clientWidth/2,cy=e?.clientY??r.top+pane.clientHeight/2;
        const rect=svg.getBoundingClientRect();
        zoom=factor?clamp(zoom*factor,1,10):1;fit();
        const next=svg.getBoundingClientRect(),k=next.width/rect.width;
        pane.scrollBy(next.left+(cx-rect.left)*k-cx,next.top+(cy-rect.top)*k-cy);
    }
    function exportSVG(){
        const page=svg.cloneNode(true);page.removeAttribute("style");
        return page;
    }
    // A separate page wrapper per sheet lets Chromium preserve mixed page
    // orientations when printing a set or using Save as PDF.
    function printSheets(sheets){
        const host=document.createElement("div"),rule=document.createElement("style");
        host.id="drawingPrintPage";
        for(const [i,sheet] of sheets.entries()){
            const name="sheet"+i,page=document.createElement("div");
            const clip=sheet.querySelector("clipPath");clip.id=name+"Clip";
            sheet.querySelector("[clip-path]").setAttribute("clip-path","url(#"+clip.id+")");
            rule.textContent+="@page "+name+"{size:"+sheet.getAttribute("width")+" "+sheet.getAttribute("height")+";margin:0}";
            page.style.page=name;page.append(sheet);host.append(page);
        }
        document.head.append(rule);document.body.append(host);
        const clean=()=>{host.remove();rule.remove();};
        window.addEventListener("afterprint",clean,{once:true});
        window.print();
    }
    let batching=false;
    function chooseSet(){
        const list=$("setViews");list.replaceChildren();
        const add=(view,floor,name,on)=>{
            const box=document.createElement("input"),label=document.createElement("label");
            box.type="checkbox";box.checked=on;box.value=view;box.dataset.level=floor;
            label.append(box,document.createTextNode(name));list.append(label);
        };
        for(const option of $("drawingFloor").options){
            const initial=current.showcase==="blueprint"?["Ground floor","Second floor"].includes(option.text):option.selected;
            add("plan",option.value,option.text,initial);
        }
        for(const v of [...$("drawingView").options].slice(1))add(v.value,"",v.text,true);
        $("setOptions").hidden=false;$("drawingBody").inert=true;dialog.querySelector(".sheetBar").inert=true;$("setStatus").textContent="";
    }
    function closeSet(){
        $("setOptions").hidden=true;$("drawingBody").inert=false;dialog.querySelector(".sheetBar").inert=false;
    }
    async function batch(){
        const chosen=[...$("setViews").querySelectorAll("input:checked")];
        const status=$("setStatus");
        if(!chosen.length||chosen.length>12){status.textContent="Choose 1 to 12 sheets.";return;}
        const old={view:view(),floor:floor(),art,zoom,data},pages=[];
        batching=true;$("setOptions").inert=true;
        try{
            for(const [i,item] of chosen.entries()){
                status.textContent="Preparing "+(i+1)+" of "+chosen.length+" · "+item.parentNode.textContent;
                await new Promise(done=>setTimeout(done,35));
                $("drawingView").value=item.value;
                if(top())$("drawingFloor").value=item.dataset.level;
                data=structuredClone(old.data);art=raster(geometry());layout();
                if($("setDimensions").checked)addOverall();
                if($("sheetPrint").disabled)throw Error(item.parentNode.textContent+" does not fit. Try Fit to sheet or larger paper.");
                pages.push(exportSVG());
            }
            closeSet();printSheets(pages);
        }catch(e){status.textContent=e.message;}
        finally{
            $("drawingView").value=old.view;$("drawingFloor").value=String(old.floor);
            data=old.data;art=old.art;zoom=old.zoom;layout();
            batching=false;$("setOptions").inert=false;
        }
    }
    function saveSVG(){
        const uri=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(exportSVG())],{type:"image/svg+xml"}));
        const link=document.createElement("a");link.href=uri;
        link.download="MaxLink-"+key().replace("/","-")+".svg";link.click();
        setTimeout(()=>URL.revokeObjectURL(uri),30000);
    }
    const fields=["drawingView","drawingPaper","drawingOrientation","drawingScale","drawingUnit","drawingTitle","drawingCut","drawingFloor","drawingFurnish","drawingSite"];
    function settings(){
        return Object.fromEntries(fields.map(id=>[id,$(id).type==="checkbox"?$(id).checked:$(id).value]));
    }
    const snapshot=()=>data.length||changed?{dimensions:structuredClone(data),settings:settings()}:undefined;
    function validate(s){
        if(s===undefined)return;
        const number=n=>Number.isFinite(n)&&Math.abs(n)<1e6;
        const bad=()=>{throw Error("Invalid drawing sheet or dimension chain.");};
        if(!s?.settings||!Array.isArray(s.dimensions)||s.dimensions.length>200||
            !s.dimensions.every(d=>d&&typeof d.view==="string"&&(names.slice(1).includes(d.view)||/^plan\/-?\d{1,7}\.\d{3}$/.test(d.view))&&
                [0,1].includes(d.axis)&&number(d.offset)&&Array.isArray(d.points)&&d.points.length>=2&&d.points.length<=40&&
                d.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(number))))bad();
        for(const id of fields){
            const value=s.settings[id],el=$(id);
            if(el.type==="checkbox"){if(typeof value!=="boolean")bad();continue;}
            if(typeof value!=="string"||value.length>42)bad();
            if(id==="drawingFloor"){if(!number(+value))bad();}
            else if(el.options&&![...el.options].some(o=>o.value===value))bad();
            else if(id==="drawingCut"&&!(+value>=.01&&+value<=5))bad();
        }
    }
    let changed=false,selectedLevel=null;
    function setFloors(){
        const floorList=inspection.levels(),sel=$("drawingFloor");
        sel.replaceChildren(...floorList.map((row,i)=>new Option($("floors").options[i]?.text||"Floor "+(i+1),String(row.y))));
        const target=selectedLevel??(current?.showcase==="blueprint"?0:floorList.reduce((a,b)=>a.area>b.area?a:b).y);
        sel.selectedIndex=floorList.reduce((b,r,i)=>Math.abs(r.y-target)<Math.abs(floorList[b].y-target)?i:b,0);
    }
    function restore(s){
        data=structuredClone(s?.dimensions||[]);undo=[];redo=[];changed=!!s;selectedLevel=s?+s.settings.drawingFloor:null;
        if(inspection.levels().length)setFloors();
        for(const id of fields){
            if(id==="drawingFloor")continue;
            const el=$(id);
            if(el.type==="checkbox")el.checked=s?.settings[id]??false;
            else if(el.options)el.value=s?.settings[id]??el.options[0].value;
            else el.value=s?.settings[id]??(id==="drawingTitle"?current.title.slice(0,42):"1.20");
        }
    }
    function open(){
        if(!current||busy||navigating||film.running()||renderTools.saving()||editor.active()||dialog.open)return;
        if(inspection.context()==="plan"){
            selectedLevel=inspection.levels()[$("floors").selectedIndex]?.y;
            $("drawingView").value="plan";$("drawingCut").value=$("distanceValue").value;changed=true;
        }
        if(document.pointerLockElement)document.exitPointerLock();
        window.resetWalkInput?.();
        presentation.stop();inspection.close();reviewTools.close();reviewTools.endZone();audit.close();
        study.close();study.collapse();pins.cancel();library.close();
        setFloors();dialog.showModal();refresh();
    }
    $("drawingTool").onclick=open;
    $("sheetDone").onclick=()=>dialog.close();
    dialog.onclose=()=>{closeSet();renderId++;stopEdit();resetDraft();art=null;svg=null;marks=null;$("sheetMount").replaceChildren();};
    for(const id of fields)$(id).onchange=()=>{
        changed=true;
        const field=$("drawingCut");
        field.value=String(clamp(field.valueAsNumber||1.2,.01,5));
        selectedLevel=floor();
        if(["drawingPaper","drawingOrientation","drawingScale","drawingTitle","drawingUnit"].includes(id))layout();else refresh();
    };
    function overall(d){
        const refs=art.extents.map(([x,y])=>[art.x0+x/art.step,art.y1-y/art.step]);
        d.points=d.axis?refs.slice(2):refs.slice(0,2);
        d.offset=(d.axis?refs[0][0]:refs[3][1])-9/box.k;
        return d;
    }
    function addOverall(){
        for(const axis of [0,1]){
            if(!data.some(d=>d.overall&&d.axis===axis&&d.view===key()))
                data.push(overall({view:key(),axis,overall:true}));
        }
        paint();
    }
    $("wholeDimensions").onclick=()=>{
        if(!art||data.length>198)return hint("Remove a chain before adding two more.");
        storeChange();addOverall();
    };
    $("startChain").onclick=()=>{
        if(activeChain)resetDraft();
        else{
            if(data.length>=200)return hint("Remove a chain before adding another.");
            activeChain={view:key(),axis:+$("chainAxis").value,points:[],offset:0};
            $("sheetMount").classList.add("chaining");
        }
        paint();
    };
    $("chainOffset").onclick=()=>{offsetting=true;update();};
    $("chainUndo").onclick=()=>step(true);$("chainRedo").onclick=()=>step(false);
    $("drawingFit").onclick=()=>zoomBy(0);$("drawingPlus").onclick=()=>zoomBy(1.35);$("drawingMinus").onclick=()=>zoomBy(1/1.35);
    $("sheetPrint").onclick=()=>printSheets([exportSVG()]);
    $("sheetSet").onclick=chooseSet;$("setGo").onclick=batch;$("setCancel").onclick=closeSet;
    dialog.oncancel=e=>{if(batching||!$("setOptions").hidden){e.preventDefault();if(!batching)closeSet();}};
    $("sheetSVG").onclick=saveSVG;
    const pane=$("sheetScroll");
    new ResizeObserver(fit).observe(pane);
    pane.addEventListener("wheel",e=>{e.preventDefault();zoomBy(e.deltaY<0?1.18:1/1.18,e);},{passive:false});
    let drag;
    pane.onpointerdown=e=>{
        if(!e.isPrimary||!svg)return;
        drag={x:e.clientX,y:e.clientY,left:pane.scrollLeft,top:pane.scrollTop,started:svg.contains(e.target)};
        pane.setPointerCapture(e.pointerId);
    };
    pane.onpointermove=e=>{
        if(!drag||!e.isPrimary)return;
        const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
        if(!drag.moved&&Math.hypot(dx,dy)<5)return;
        drag.moved=true;pane.scrollLeft=drag.left-dx;pane.scrollTop=drag.top-dy;
    };
    pane.onpointerup=e=>{if(e.isPrimary&&drag?.started&&!drag.moved)pick(e);drag=null;};
    pane.onpointercancel=()=>drag=null;
    dialog.addEventListener("keydown",e=>{
        if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="p"){
            e.preventDefault();if(!batching&&$("setOptions").hidden&&!$("sheetPrint").disabled)$("sheetPrint").click();
        }
        if(e.key==="Escape"&&editing){e.preventDefault();stopEdit();update();}
        if(e.key==="Escape"&&activeChain){e.preventDefault();resetDraft();paint();}
        if(!e.target.closest("input,select")&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z"){
            e.preventDefault();if(marks)step(!e.shiftKey);
        }
        e.stopPropagation();
    });
    return {open,restore,snapshot,validate,printing:()=>batching};
})();
