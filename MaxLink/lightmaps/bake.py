"""Offline diffuse lighting for world-space, static, single-primitive MaxLink exports."""
import bpy, numpy as np, sys, json, struct, hashlib, math, time
from pathlib import Path
from collections import defaultdict
start=time.time()
def log(*a): print('Light:',round(time.time()-start,1),*a,flush=True)
cfgpath=Path(sys.argv[sys.argv.index('--')+1]).resolve()
cfg=json.loads(cfgpath.read_text(encoding='utf-8-sig'))
if not 64<=cfg['size']<=4096 or not 1<=cfg['samples']<=4096 or not 2<=cfg.get('pad',4)<=32:
 raise ValueError('Check atlas width, samples and chart padding')
folder=cfgpath.parent/cfg['output']
folder.mkdir(exist_ok=False)
src=cfgpath.parent/cfg['source']
raw=src.read_bytes()
assert raw[:4]==b'glTF'
length=struct.unpack_from('<I',raw,12)[0]
g=json.loads(raw[20:20+length])
def attr(i):
 a=g['accessors'][i]; v=g['bufferViews'][a['bufferView']]
 dtype=np.dtype({5121:'u1',5123:'<u2',5125:'<u4',5126:'<f4'}[a['componentType']])
 dim={'VEC3':3,'SCALAR':1}[a['type']]
 return np.ndarray((a['count'],dim),dtype,raw,28+length+v.get('byteOffset',0)+a.get('byteOffset',0),strides=(v.get('byteStride',dim*dtype.itemsize),dtype.itemsize))
def geoms():
 for node in g['nodes']:
  if any(node.get("name","").startswith(x) for x in cfg.get('ignorePrefixes',[])):continue
  if any(k in node for k in ('translation','rotation','scale','matrix','skin','children')):raise ValueError('Use flat world geometry')
  if 'mesh' not in node:continue
  prims=g['meshes'][node['mesh']]['primitives']
  if len(prims)!=1:raise ValueError('One primitive per mesh required')
  p=prims[0]
  if p.get('mode',4)!=4 or 'targets' in p or 'indices' not in p:raise ValueError('Use indexed static triangles')
  mat=g['materials'][p['material']]
  if mat.get('alphaMode','OPAQUE')!='OPAQUE':continue
  pos=attr(p['attributes']['POSITION'])
  f=attr(p['indices']).reshape(-1,3).astype('i4')
  yield node['name'],pos,f,mat
# Each connected planar patch already has separate face normals in the source.
# Allocate one chart per patch, preserving the vertex order and all material UVs.
def charts(pos,f,offset):
 links=list(range(len(pos)))
 def find(i):
  while links[i]!=i:
   links[i]=links[links[i]]
   i=links[i]
  return i
 for a,b,c in f.tolist():
  root=find(a);links[find(b)]=root;links[find(c)]=root
 groups=defaultdict(list)
 for i in range(len(pos)):groups[find(i)].append(i)
 for group in groups.values():
  q=pos[group].astype('f8')
  if len(q)<3:continue
  q-=q.mean(axis=0)
  _,_,axes=np.linalg.svd(q,full_matrices=False)
  if np.abs(q@axes[2]).max()>.001:raise ValueError('Receiver has a curved or folded UV island: '+str(q.shape))
  if np.abs(axes[2]).max()>.9999:q=np.delete(q,np.abs(axes[2]).argmax(),axis=1)
  else:q=q@axes[:2].T
  q-=q.min(axis=0)
  if q[:,0].max()<q[:,1].max():q=q[:,::-1]
  yield np.array(group)+offset,q,q.max(axis=0)
def pack(patches,N,pad):
 patches.sort(key=lambda x:-x[2][1])
 def trial(scale,write=False):
  x=y=h=0
  for indices,q,wh in patches:
   w,d=np.maximum(2,np.ceil(wh*scale).astype(int))+2*pad+1
   if x+w>N:y+=h;x=h=0
   if w>N or y+d>N:return False
   if write:
    uv[indices]=((x+pad+.5,y+pad+.5)+q/np.maximum(wh,.000001)*(w-2*pad-1,d-2*pad-1))/N
   x+=w;h=max(h,d)
  return True
 lo,hi=0,256
 for i in range(16):
  k=(lo+hi)*.5
  if trial(k):lo=k
  else:hi=k
 if not trial(lo,True):raise ValueError('Increase atlas size')
 return lo
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.engine='CYCLES'
sc.cycles.device='CPU';sc.cycles.samples=cfg['samples'];sc.cycles.max_bounces=5;sc.cycles.diffuse_bounces=4
sc.cycles.use_adaptive_sampling=False;sc.cycles.sample_clamp_indirect=8
sc.render.bake.use_clear=True
N=cfg['size'];pad=cfg.get('pad',4)
image=bpy.data.images.new('Diffuse',N,N,alpha=True,float_buffer=True)
image.colorspace_settings.name='Non-Color'
def newmat(rgb,receiver):
 mat=bpy.data.materials.new('Bounce')
 mat.use_nodes=True
 nt=mat.node_tree;nt.nodes.clear()
 diffuse=nt.nodes.new('ShaderNodeBsdfDiffuse')
 diffuse.inputs['Color'].default_value=(*rgb,1)
 out=nt.nodes.new('ShaderNodeOutputMaterial')
 nt.links.new(diffuse.outputs[0],out.inputs['Surface'])
 if receiver:
  tex=nt.nodes.new('ShaderNodeTexImage');tex.image=image;nt.nodes.active=tex
 return mat
def create(name,vertices,faces,slots,mats):
 mesh=bpy.data.meshes.new(name)
 mesh.vertices.add(len(vertices));mesh.vertices.foreach_set('co',vertices[:,[0,2,1]].copy(order='C').ravel()*np.tile(np.float32([1,-1,1]),len(vertices)))
 mesh.loops.add(faces.size);mesh.loops.foreach_set('vertex_index',faces.ravel())
 mesh.polygons.add(len(faces));mesh.polygons.foreach_set('loop_start',np.arange(0,faces.size,3,dtype='i4'))
 for m in mats:mesh.materials.append(m)
 mesh.polygons.foreach_set('material_index',slots)
 mesh.update(calc_edges=True)
 ob=bpy.data.objects.new(name,mesh);sc.collection.objects.link(ob)
 return ob
targets=set(cfg['receivers']);mapping=[];patches=[];cursor=0;obj=None
for receive in (True,False):
 verts=[];faces=[];slots=[];mats=[];v=0
 for name,pos,f,mat in geoms():
  if (name in targets)!=receive or any(name.startswith(x) for x in cfg.get('ignorePrefixes',[])):continue
  if receive:
   patches.extend(charts(pos,f,v))
   mapping.append(dict(name=name,start=v,count=len(pos),positions=hashlib.sha256(pos.tobytes()).hexdigest(),topology=hashlib.sha256(f.tobytes()).hexdigest()))
  pbr=mat.get('pbrMetallicRoughness',{})
  rgb=cfg.get('colors',{}).get(mat['name'],[.32,.27,.22] if 'baseColorTexture' in pbr else pbr.get('baseColorFactor',[.7]*3)[:3])
  rgb=[max(.012,min(.78,x)) for x in rgb]
  slots.append(np.full(len(f),len(mats),dtype='i4'));mats.append(newmat(rgb,receive))
  verts.append(pos);faces.append(f+v);v+=len(pos)
 if not v:continue
 geo=create('Receivers' if receive else 'Context',np.concatenate(verts),np.concatenate(faces),np.concatenate(slots),mats)
 if receive:
  if set(x['name'] for x in mapping)!=targets or len(mapping)!=len(targets):raise ValueError('Missing or duplicate receiver')
  obj=geo;uv=np.zeros((v,2),dtype='f4');density=pack(patches,N,pad)
  log('charts',len(patches),'vertices',v,'density',density)
  uv_layer=obj.data.uv_layers.new(name='Baked')
  uv_layer.data.foreach_set('uv',uv[np.concatenate(faces).ravel()].ravel())
  uv[:,1]=1-uv[:,1]
  uv.tofile(folder/'uv.bin')
  (folder/'layout.json').write_text(json.dumps(dict(source=hashlib.sha256(raw).hexdigest(),receivers=mapping,density=density,emitters=cfg.get('emitters',[]))))
 log(geo.name,len(geo.data.polygons),'triangles')
world=bpy.data.worlds.new('Daylight');sc.world=world;world.use_nodes=True
bg=world.node_tree.nodes.get('Background');bg.inputs['Color'].default_value=(.77,.88,1,1);bg.inputs['Strength'].default_value=1.75
if cfg.get('evening'):
 bg.inputs['Color'].default_value=(.24,.39,.78,1);bg.inputs['Strength'].default_value=.30
for item in cfg.get('lights',[]):
 disk=item.get('kind')=='disk'
 light=bpy.data.lights.new('Practical','AREA' if disk else 'POINT')
 light.color=item['rgb'];light.energy=item['watts']
 if disk:
  light.shape='DISK';light.size=2*item['size']
 else:light.shadow_soft_size=item.get('size',.2)
 bulb=bpy.data.objects.new('Practical',light);sc.collection.objects.link(bulb);bulb.location=item['xyz']
# Direct sun stays with Babylon. Bake environment light and diffuse interreflection.
obj.select_set(True);bpy.context.view_layer.objects.active=obj
log('baking',N,sc.cycles.samples)
result=bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},margin=pad,margin_type='EXTEND',use_clear=True)
if 'FINISHED' not in result:raise RuntimeError(result)
pix=np.empty((N,N,4),dtype='f4');image.pixels.foreach_get(pix.ravel())
pix=pix[::-1,:,:3].copy()
if not np.isfinite(pix).all() or pix.max()<=0:raise ValueError('Empty bake')
log('levels',np.percentile(pix[pix>0],[1,10,25,50,75,90,99]))
pix.tofile(folder/'diffuse.f32')
log('complete')
