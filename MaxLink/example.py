"""An original metre-scale pavilion to exercise the exact same GLB path without Max."""
import json, math, random, struct
from pathlib import Path

def make(path,shift=0,earlier=False,bake_table=False,dense=False,garden=False):
    rng=random.Random(34)
    doc={"asset":{"version":"2.0","generator":"MaxLink sample"},"scene":0,"scenes":[{"nodes":[]}],
         "nodes":[],"meshes":[],"materials":[],"accessors":[],"bufferViews":[]}
    data=bytearray()
    def stream(points):
        dim=len(points[0])
        ix=len(doc["accessors"])
        doc["bufferViews"].append(dict(buffer=0,byteOffset=len(data),byteLength=len(points)*4*dim,target=34962))
        for v in points: data.extend(struct.pack(f"<{dim}f",*v))
        doc["accessors"].append(dict(bufferView=ix,componentType=5126,type=f"VEC{dim}",count=len(points),
            min=list(map(min,zip(*points))),max=list(map(max,zip(*points)))))
        return ix
    box=[]; normals=[]; uv=[]
    for side in (-1,1):
        for axis in range(3):
            for a,b in [(-1,-1),(1,-1),(1,1),(-1,-1),(1,1),(-1,1)]:
                point=[.5*side,a*.5,b*.5*side]
                normal=[side,0,0]
                box.append(point[-axis:]+point[:-axis])
                normals.append(normal[-axis:]+normal[:-axis])
                uv.append(((a+1)/2,(b+1)/2) if axis==2 else ((b+1)/2,(a+1)/2))
    cube=dict(POSITION=stream(box),NORMAL=stream(normals),TEXCOORD_0=stream(uv))
    slices,rings=(24,12) if dense else (8,5)
    def pt(i,j):
        a=i*2*math.pi/slices
        b=(j/rings-.5)*math.pi
        point=(.5*math.cos(a)*math.cos(b),.5*math.sin(b),.5*math.sin(a)*math.cos(b))
        if not dense:return point
        return tuple(round(x,8) or 0. for x in point)
    sphere=[]
    for i in range(slices):
        for j in range(rings):
            if not dense or j>0:
                for u,v in [(0,0),(0,1),(1,0)]: sphere.append(pt(i+u,j+v))
            if not dense or j<rings-1:
                for u,v in [(1,1),(1,0),(0,1)]: sphere.append(pt(i+u,j+v))
    leaf=dict(POSITION=stream(sphere),NORMAL=stream([tuple(x*2 for x in v) for v in sphere]))
    palette={"limestone":"e3ddd1","plaster":"fff9ed","charcoal":"292c2b","oak":"b37546","cedar":"905632",
        "glass":"78a4a5","pool":"48999b","linen":"dbd3bf","clay":"bd5333","stone":"ada592","earth":"514d39",
        "olive":"848c50","pine":"495e3b","sage":"687949","sand":"c5baa4","bronze":"4e4536"}
    meshes={}
    for name,c in palette.items():
        color=[(int(c[i:i+2],16)/255)**2.2 for i in (0,2,4)]+[.18 if name=="glass" else 1]
        doc["materials"].append(dict(name=name,pbrMetallicRoughness=dict(baseColorFactor=color,
            roughnessFactor=.22 if name in ("pool","glass") else .83,metallicFactor=0),
            alphaMode="BLEND" if name=="glass" else "OPAQUE"))
    def block(name,m,x,y,z,w,h,d,round=False,angle=0):
        # The oak fins and cabinet panels share a finish. Every face gets
        # one UV unit per meter so they can use the same physical tile size.
        key=(m,round,w,h,d) if m=="oak" and not round else (m,round)
        if key not in meshes:
            meshes[key]=len(doc["meshes"])
            attrs=leaf if round else cube
            if m=="oak" and not round:
                spans=[(d,h),(w,d),(w,h)]
                coords=[(u*spans[i//6%3][0],v*spans[i//6%3][1]) for i,(u,v) in enumerate(uv)]
                attrs=dict(cube,TEXCOORD_0=stream(coords))
            doc["meshes"].append(dict(name=m,primitives=[dict(attributes=attrs,material=list(palette).index(m))]))
        i=len(doc["nodes"])
        doc["scenes"][0]["nodes"].append(i)
        # Keep revision hashes stable across small platform differences in sin/cos.
        vector=lambda *values:[float(f"{v:.9f}") for v in values]
        doc["nodes"].append(dict(name=name+" "+str(i),mesh=meshes[key],translation=vector(x,y,z),scale=vector(w,h,d),
            rotation=vector(0,math.sin(angle/2),0,math.cos(angle/2))))
    block("Plinth","limestone",0,-.38,0,16,.45,12)
    block("Floor terrace","sand",0,-.09,-1.75,15.8,.14,8.3)
    block("Pool","pool",0,-.13,4.2,15.65,.075,3.23)
    block("Floor pavilion","limestone",0,.08,-1.4,12.4,.24,7)
    for j in range(6): block("Walkable_Start" if j==5 else "Floor path","limestone",1.7,.02-j*.021,2.43+j*.6,2.05,.16,.54)
    block("Rear wall","plaster",0,1.73,-4.39,11.4,3.06,.18)
    block("West wall","plaster",-5.52,1.73,-1.64,.18,3.06,5.5)
    block("East core","cedar",3.96,1.73,-2.2,2.78,3.06,4.32)
    for i in range(18): block("Scheme_A_Timber_fins__Screen","oak",2.62+.16*i,1.72,.68,.067,3.05,.39,angle=.28)
    for i in range(10): block("Scheme_B_Bronze_louvers__Blade","bronze",3.98,.35+.31*i,.68,2.83,.07,.62)
    for x in (2.58,5.38): block("Scheme_B_Bronze_louvers__Frame","bronze",x,1.73,.64,.07,3.06,.18)
    for i in range(7):
        x=-5.4+i*1.32
        block("Mullion","charcoal",x,1.73,1.07,.052,3.06,.08)
        if i<4: block("Window","glass",x+.66,1.73,1.07,1.27,3,.014)
    for z in (-4.32,1.42):
        for x in (-5.86,5.86):block("Post","charcoal",x,1.74,z,.13,3.08,.13)
    for i in range(8):block("Cabinet","oak",-4.8+i*.61,1.72,-4.12,.59,3.02,.24)
    block("Artwork","clay",.86,1.91,-4.24,2.1,1.66,.13)
    block("Shadow gap","charcoal",0,3.31,-1.49,12.88,.15,6.95)
    block("Canopy","plaster",0,3.52,-1.49,13.06,.31,7.15)
    block("Roof inset","stone",0,3.682,-1.49,12.48,.03,6.6)
    block("Rug","sand",-2,.218,-1.38,4.35,.03,3.15)
    block("Sofa back","linen",-2,.67,-2.49,3.64,.83,.28)
    for i in range(3): block("Cushion","linen",-3.21+i*1.21,.45,-1.99,1.18,.43,.84)
    block("Table","stone" if bake_table else "bronze",-2,.42,-.73,1.83,.37,.76)
    if bake_table:
        # Six disjoint islands. The ordinary box repeats its UVs on every face.
        atlas=[((i//6%3+.08+.84*u)/3,(i//18+.08+.84*v)/2) for i,(u,v) in enumerate(uv)]
        doc["nodes"][-1]["mesh"]=len(doc["meshes"])
        doc["meshes"].append(dict(name="Table atlas",primitives=[
            dict(attributes=dict(cube,TEXCOORD_0=stream(atlas)),material=list(palette).index("stone"))]))
    block("Detail_Book" if dense else "Book","clay",-1.58+shift,.64,-.74,.47,.07,.32)
    for x,z,r in [(-6.67,2.25,1.0),(6.8,-3.9,1.13),(6.98,-1.9,.67),(-6.94,-4.7,.7)]:
        block("Trunk","earth",x,1.24*r,z,.135,2.6*r,.135)
        for i in range(15):
            a=i*2.4
            radius=r*rng.uniform(.15,1.04)
            block("Crown",rng.choice(["olive","pine","sage"]),x+math.cos(a)*radius,(3.4-radius+rng.uniform(-.5,.47))*r,z+math.sin(a)*radius,1.46*r,1.7*r,1.6*r,True,a)
    if garden:
        # The same massing objects are exported twice for the asset review.
        for name,material,x,z,w,h,d,angle in [
                ("Chair east","linen",4.88,1.53,.81,.91,.73,-.33),
                ("Chair west","linen",3.26,1.53,.81,.91,.73,.33),
                ("Bench poolside","cedar",-3.22,1.59,1.72,.9,.64,0)]:
            block(name,material,x,.2+h/2,z,w,h,d,angle=angle)
            doc["nodes"][-1]["name"]=name
        for i,(x,z,h) in enumerate([(7.1,1.65,4.1),(7.02,.17,3.46),(-7.2,-1.54,4.65)]):
            block("Tree massing","pine",x,h/2-.02,z,.85,h,.85)
            doc["nodes"][-1]["name"]="Tree massing "+str(i)
    if earlier:
        for n in doc["nodes"]:
            if n["name"].startswith("Floor path") and n["translation"][2]>4.5:
                n.update(name="Pool bench",translation=[-4,.3,1.6],scale=[2.6,.5,.6])
            if n["name"].startswith("Scheme_A_"):n["mesh"]=meshes[("bronze",False)]
            if n["name"].startswith("Roof inset"):
                # Same node and transform, different vertex data.
                attr=dict(cube,POSITION=stream([(x*.64,y,z) for x,y,z in box]))
                n["mesh"]=len(doc["meshes"])
                doc["meshes"].append(dict(name="Inset",primitives=[dict(attributes=attr,material=list(palette).index("stone"))]))
            if n["name"].startswith("Table"):n["translation"][0]-=.9
    doc["buffers"]=[dict(byteLength=len(data))]
    text=json.dumps(doc,separators=(",",":")).encode()
    text+=b" "*(-len(text)%4)
    Path(path).write_bytes(struct.pack("<4sIII4s",b"glTF",2,28+len(data)+len(text),len(text),b"JSON")+text+struct.pack("<I4s",len(data),b"BIN\0")+data)
