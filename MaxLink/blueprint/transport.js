"use strict";
// Cinematic diffuse transport, in a dedicated worker. Metres, Y up, north -Z.
// The grid matches the reference atlas. Surfaces live on links between probes,
// so thin partitions cut visibility without consuming an entire voxel.
const size=[48,24,68],step=[1,48*68,48],lower=[-6,0,-14];
const count=size[0]*size[1]*size[2],rays=32,resolution=512;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=v=>{const d=Math.hypot(...v)||1;return v.map(x=>x/d);};
const dirs=Array.from({length:rays},(_,i)=>{
 const h=2*(i+.5)/rays-1,r=Math.sqrt(1-h*h);
 return [Math.cos(i*2.399963)*r,h,Math.sin(i*2.399963)*r];
});

// Orthographic rasterizer. At grid crossings the two image coordinates
// are probe centres, and depth is fractional distance along the third axis.
function raster(ax,ay,az,bx,by,bz,cx,cy,cz,w,h,write){
 const l=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),r=Math.min(w-1,Math.floor(Math.max(ax,bx,cx)));
 const t=Math.max(0,Math.ceil(Math.min(ay,by,cy))),b=Math.min(h-1,Math.floor(Math.max(ay,by,cy)));
 const x1=bx-ax,y1=by-ay,x2=cx-ax,y2=cy-ay,det=x1*y2-y1*x2;
 if(Math.abs(det)<1e-8||r<l||b<t)return;
 for(let y=t;y<=b;y++)for(let x=l;x<=r;x++){
  const u=((x-ax)*y2-(y-ay)*x2)/det,v=((y-ay)*x1-(x-ax)*y1)/det;
  if(u>=-1e-6&&v>=-1e-6&&u+v<=1.000001)write(x,y,az+(bz-az)*u+(cz-az)*v);
 }
}

// A vertical partition crossing a horizontal grid square splits its four
// probes into two sets. Preserve the plane instead of snapping to grid axes.
// Atlas +z points north (world -Z). Store a signed normal and the plane's
// displacement from the square centre in units of one 25 cm link.
function partition(i,x,z,boundary,surfaces,planes,j){
 const edges=[6*i,6*(i-48),6*i+5,6*(i+1)+5];
 const hits=[];
 for(const edge of edges){
  const s=surfaces[boundary[edge]];
  if(!s||Math.abs(s.n[1])>.03||Math.min(Math.abs(s.n[0]),Math.abs(s.n[2]))<.015)continue;
  const sign=s.n[0]<0?-1:1;
  const u=s.n[0]*sign,v=-s.n[2]*sign;
  const a=(s.point[0]-lower[0])*4-x-1,b=z-(s.point[2]-lower[2])*4;
  const offset=u*a+v*b;
  for(const h of hits){
   // Do not extend an isolated jamb edge across an open doorway. Average
   // opposite skins of a thin wall when links enter it from different sides.
   if(u*h.u+v*h.v<.999||Math.abs(offset-h.offset)>.45||
      Math.abs(a-h.a)+Math.abs(b-h.b)<.002)continue;
   planes[j]=Math.round(128+127*u);
   planes[j+1]=Math.round(128+127*v);
   planes[j+2]=Math.round(128+80*(offset+h.offset));
   return;
  }
  hits.push({a,b,u,v,offset});
 }
}

function prepare(meshes,lights){
 const boundary=new Int32Array(count*6),distance=new Float32Array(boundary.length).fill(Infinity);
 const triangles=[],surfaces=[null];
 for(const {vertices,indices,matrix,color} of meshes){
  const points=new Float32Array(vertices.length);
  for(let i=0;i<points.length;i+=3){
   for(let j=0;j<3;j++)points[i+j]=matrix[j]*vertices[i]+matrix[j+4]*vertices[i+1]+
    matrix[j+8]*vertices[i+2]+matrix[j+12];
  }
  for(let i=0;i<indices.length;i+=3){
   const a=3*indices[i],b=3*indices[i+1],c=3*indices[i+2];
   const nx=(points[b+1]-points[a+1])*(points[c+2]-points[a+2])-(points[b+2]-points[a+2])*(points[c+1]-points[a+1]);
   const ny=(points[b+2]-points[a+2])*(points[c]-points[a])-(points[b]-points[a])*(points[c+2]-points[a+2]);
   const nz=(points[b]-points[a])*(points[c+1]-points[a+1])-(points[b+1]-points[a+1])*(points[c]-points[a]);
   const len=Math.hypot(nx,ny,nz);
   if(len<1e-8)continue;
   const normal=[nx/len,ny/len,nz/len];
   for(const k of [a,b,c])triangles.push(points[k],points[k+1],points[k+2]);
   for(let axis=0;axis<3;axis++){
    if(Math.abs(normal[axis])<.0001)continue;
    const u=(axis+1)%3,v=(axis+2)%3;
    const at=(j,k)=>(points[j+k]-lower[k])*4-.5;
    raster(at(a,u),at(a,v),at(a,axis),at(b,u),at(b,v),at(b,axis),at(c,u),at(c,v),at(c,axis),
     size[u],size[v],(x,y,z)=>{
      const k=Math.floor(z);
      // Include the links leaving the volume. The downstairs floor is at
      // y=0, half a cell below the first row, and the roof hides the sky.
      if(z<-.501||z>size[axis]-.499)return;
      const cell=x*step[u]+y*step[v]+k*step[axis];
      const point=[0,0,0];
      point[u]=lower[u]+(x+.5)*.25;point[v]=lower[v]+(y+.5)*.25;
      point[axis]=lower[axis]+(z+.5)*.25;
      for(let side=0;side<2;side++){
       if(k+side<0||k+side>=size[axis])continue;
       const origin=cell+side*step[axis],slot=origin*6+axis*2+side;
       const d=Math.abs(z-k-side);
       if(d>=distance[slot])continue;
       distance[slot]=d;
       const n=normal[axis]*(side?1:-1)>0?normal:normal.map(a=>-a);
       if(!boundary[slot])boundary[slot]=surfaces.length;
       surfaces[boundary[slot]]={point,n,color,origin};
      }
     });
   }
  }
 }

 // Reuse the sequence of cell crossings for each direction. Stop at the
 // first visible surface. Windows transmit by omission, closed doors block.
 const links=new Int32Array(count*rays),sky=new Float32Array(count);
 for(let r=0;r<rays;r++){
  const dir=dirs[r],delta=dir.map(x=>1/Math.abs(x)),next=delta.map(x=>x*.5),path=[];
  let offset=0;
  while(Math.min(...next)<24){
   const k=next.indexOf(Math.min(...next)),sign=dir[k]>0?1:-1;
   path.push({offset,face:2*k+(sign<0?1:0),axis:k,limit:sign<0?0:size[k]-1});
   offset+=sign*step[k];next[k]+=delta[k];
  }
  for(let y=0;y<24;y++)for(let z=0;z<68;z++)for(let x=0;x<48;x++){
   const i=x+48*z+3264*y;
   for(const s of path){
    const cell=i+s.offset,hit=boundary[6*cell+s.face];
    if(hit){links[i*rays+r]=hit;break;}
    const coord=s.axis===0?cell%48:s.axis===1?Math.floor(cell/3264):Math.floor(cell/48)%68;
    if(coord===s.limit){
     if(dir[1]>-.15)sky[i]+=1/rays;
     break;
    }
   }
  }
 }
 // Downward Lambertian disks. Integrate equal-area quadrature samples
 // over each emitter. For radiant power P, L=P/(pi*A), so A cancels
 // when multiplying by each sample's area A/N. Keep the vector integral
 // for the receiving normal in the shader and scalar flux for bounce.
 const lamps=new Float32Array(count),field=new Float32Array(count*3);
 const disk=new Uint8ClampedArray(count*4),cuts=new Uint8ClampedArray(count*4),planes=new Uint8ClampedArray(count*4),N=12;
 for(const [[east,north,height],watts,radius=.18] of lights){
  const origin=[east,height,-north].map((x,k)=>(x-lower[k])*4);
  const end=origin.map(Math.floor);
  if(end.some((a,k)=>a<0||a>=size[k]))continue;
  const points=Array.from({length:N},(_,s)=>{
   const r=4*radius*Math.sqrt((s+.5)/N),a=2.399963*s;
   return [origin[0]+r*Math.cos(a),origin[1],origin[2]+r*Math.sin(a)];
  }).filter(t=>t.every((v,k)=>v>=0&&v<size[k]));
  for(let y=Math.max(0,end[1]-12);y<=end[1];y++)
   for(let z=Math.max(0,end[2]-12);z<=Math.min(67,end[2]+12);z++)
    for(let x=Math.max(0,end[0]-12);x<=Math.min(47,end[0]+12);x++){
     const i=x+48*z+3264*y;
     for(const target of points){
      const dx=target[0]-x-.5,dy=target[1]-y-.5,dz=target[2]-z-.5;
      const r2=dx*dx+dy*dy+dz*dz;
      if(dy<=0||r2>=144)continue;
      const ax=1/Math.abs(dx),ay=1/dy,az=1/Math.abs(dz);
      let tx=ax*.5,ty=ay*.5,tz=az*.5,cell=i;
      while(Math.min(tx,ty,tz)<1){
       let face;
       if(tx<=ty&&tx<=tz){face=dx<0?1:0;tx+=ax;}
       else if(ty<=tz){face=2;ty+=ay;}
       else{face=dz<0?5:4;tz+=az;}
       if(boundary[cell*6+face]){cell=-1;break;}
       cell+=(face%2?-1:1)*step[face>>1];
      }
      if(cell<0)continue;
      const d=Math.sqrt(r2),fade=clamp((12-d)/2,0,1);
      const flux=fade*watts/(Math.PI*N)*dy/d/Math.max(.015625,r2/16);
      lamps[i]+=flux*.22;
      field[3*i]+=dx/d*flux;field[3*i+1]+=dy/d*flux;field[3*i+2]+=dz/d*flux;
     }
    }
 }
 for(let i=0;i<count;i++){
  const j=4*(i%48+48*(67-Math.floor(i/48)%68+68*Math.floor(i/3264)));
  for(let c=0;c<3;c++){
   const v=field[3*i+c];
   disk[j+c]=128+Math.sign(v)*127*Math.sqrt(Math.min(1,Math.abs(v)/32));
  }
  disk[j+3]=255;
  // Encode where each forward atlas link meets a wall. Rows run north
  // (-world Z). Values 0..254 are fractions of one link, 255 means clear.
  for(let axis=0;axis<3;axis++){
   const slot=6*i+(axis===2?5:axis*2);
   cuts[j+axis]=boundary[slot]?Math.round(254*clamp(distance[slot],0,1)):255;
  }
  cuts[j+3]=planes[j+3]=255;
  const x=i%48,z=Math.floor(i/48)%68;
  if(x<47&&z>0)partition(i,x,z,boundary,surfaces,planes,j);
 }
 return {triangles:Float32Array.from(triangles),boundary,surfaces,links,lamps,sky,disk,cuts,planes};
}

// Rebuild a small depth image facing the current sun. This pass is separate
// from Babylon's direct shadows and never reads back the WebGL framebuffer.
function sunlight(triangles,light){
 const side=unit(cross(light,Math.abs(light[1])>.98?[1,0,0]:[0,1,0]));
 const up=cross(side,light),scale=resolution/28,mid=resolution*.5;
 const u=side.map(x=>x*scale),v=up.map(x=>x*scale);
 const project=(x,y,z,n)=>x*n[0]+(y-3)*n[1]+(z+5.5)*n[2];
 const depth=new Float32Array(resolution**2).fill(-Infinity);
 const write=(x,y,h)=>{const i=x+resolution*y;if(h>depth[i])depth[i]=h;};
 const p=new Float32Array(9);
 for(let i=0;i<triangles.length;i+=9){
  for(let k=0;k<9;k+=3){
   const x=triangles[i+k],y=triangles[i+k+1],z=triangles[i+k+2];
   p[k]=project(x,y,z,u)+mid;p[k+1]=project(x,y,z,v)+mid;p[k+2]=project(x,y,z,light);
  }
  raster(p[0],p[1],p[2],p[3],p[4],p[5],p[6],p[7],p[8],resolution,resolution,write);
 }
 return ([x,y,z],facing)=>{
  const a=Math.floor(project(x,y,z,u)+mid),b=Math.floor(project(x,y,z,v)+mid);
  const h=project(x,y,z,light)+.012+.042/Math.max(.18,facing);
  const i=a+b*resolution;
  return .25*((depth[i]<=h)+(depth[i+1]<=h)+(depth[i+resolution]<=h)+(depth[i+resolution+1]<=h));
 };
}

function solve({triangles,boundary,surfaces,links,lamps,sky},{sun,power,tint,fixture,ambient}){
 const visible=power>0&&sun[1]>0?sunlight(triangles,sun):null;
 const radiance=new Float32Array(surfaces.length*3),sum=new Float32Array(count*6);
 const bulb=[1,.68,.39],skylight=[.78,.88,1];
 for(let pass=0;pass<2;pass++){
  for(let i=1;i<surfaces.length;i++){
   const {point,n,color,origin}=surfaces[i];
   const facing=Math.max(0,dot(n,sun));
   // Integrate the first bounce over the receiving hemisphere. The stored
   // moment points towards the incident flux. A wall facing a sunlit
   // floor should gather more light than one facing away from it.
   const j=6*origin;
   const luma=.25*(sum[j]+2*sum[j+1]+sum[j+2]);
   const response=pass?clamp(1+2*(sum[j+3]*n[0]+sum[j+4]*n[1]+sum[j+5]*n[2])/(luma+.0001),0,3):0;
   const sunlit=!pass&&visible&&facing>0?power*facing*visible(point,facing):0;
   for(let c=0;c<3;c++){
    const direct=sunlit*tint[c]+ambient*sky[origin]*skylight[c]+
      fixture*bulb[c]*lamps[origin]/(1+lamps[origin]);
    radiance[3*i+c]=color[c]*(pass?sum[j+c]*response:direct);
   }
  }
  for(let i=0;i<count;i++){
   let red=0,green=0,blue=0,x=0,y=0,z=0;
   for(let r=0;r<rays;r++){
    const k=links[i*rays+r]*3;
    if(!k)continue;
    red+=radiance[k];green+=radiance[k+1];blue+=radiance[k+2];
    const weight=(radiance[k]+2*radiance[k+1]+radiance[k+2])*.25;
    x+=dirs[r][0]*weight;y+=dirs[r][1]*weight;z+=dirs[r][2]*weight;
   }
   sum[6*i]+=red/rays;sum[6*i+1]+=green/rays;sum[6*i+2]+=blue/rays;
   sum[6*i+3]+=x/rays;sum[6*i+4]+=y/rays;sum[6*i+5]+=z/rays;
  }
 }
 // Smooth noisy low-frequency estimates using open links only. Never blur
 // the two floors together, or a sunlit room through a solid partition.
 const out=new Uint8ClampedArray(count*8),avg=new Float32Array(6);
 for(let i=0;i<count;i++){
  const x=i%48,y=Math.floor(i/3264),z=Math.floor(i/48)%68;
  avg.fill(0);
  let total=3;
  for(let c=0;c<6;c++)avg[c]=3*sum[6*i+c];
  for(let f=0;f<6;f++){
   const axis=f>>1,coord=axis===0?x:axis===1?y:z;
   if(coord===(f%2?0:size[axis]-1)||boundary[i*6+f])continue;
   const other=i+(f%2?-1:1)*step[axis];
   for(let c=0;c<6;c++)avg[c]+=sum[6*other+c];
   total++;
  }
  const k=4*(x+96*(67-z+68*y)),luma=(avg[0]+2*avg[1]+avg[2])*.25;
  for(let c=0;c<3;c++){
   out[k+c]=255*Math.sqrt(clamp(avg[c]/total*.5,0,1));
   out[k+192+c]=128+127*clamp(avg[c+3]/(luma+.001),-1,1);
  }
  out[k+3]=out[k+195]=255;
 }
 return out;
}
let cache;
if(typeof module!=="undefined")module.exports={prepare,solve};
else self.onmessage=({data})=>{
 if(data.meshes)cache=prepare(data.meshes,data.lights);
 const pixels=solve(cache,data);
 self.postMessage({id:data.id,pixels,disk:cache.disk,cuts:cache.cuts,planes:cache.planes},[pixels.buffer]);
};
