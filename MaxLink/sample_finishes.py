"""Generated material profiles and tileable test maps. No artist files or renderer needed."""
import json
import math
import random
import struct
import zlib


def finishes(folder):
    size=256
    rng=random.Random(721)
    def wave(x): return math.sin(2*math.pi*x)
    def chunk(kind,data):
        return struct.pack(">I",len(data))+kind+data+struct.pack(">I",zlib.crc32(kind+data))
    def image(file,pixels):
        rows=b"".join(b"\0"+pixels[y*size*3:(y+1)*size*3] for y in range(size))
        header=struct.pack(">IIBBBBB",size,size,8,2,0,0,0)
        data=chunk(b"IHDR",header)+chunk(b"IDAT",zlib.compress(rows))+chunk(b"IEND",b"")
        (folder/file).write_bytes(b"\x89PNG\r\n\x1a\n"+data)

    wood,oak,grain,stone=bytearray(),bytearray(),bytearray(),bytearray()
    for j in range(size):
        for i in range(size):
            u,v=i/size,j/size
            warp=u+.006*wave(v+wave(u))+.002*wave(4*v+2*wave(u))
            n=round(7*wave(17*warp)+5*wave(63*warp)+3*wave(96*warp)+rng.uniform(-6,6))
            seam=12 if i%32==0 else 0
            wood.extend(base+n-seam for base in (148,89,55))
            figure=round(12*wave(6*warp+wave(v)*.14)+6*wave(31*warp)+.7*n)
            oak.extend(base+figure for base in (178,118,72))
            grain.extend([126+2*n-seam]*3)
            speckle=round(14*wave(u*2+wave(v))+5*wave(v*14+wave(u))+rng.uniform(-14,14))
            stone.extend([171+speckle]*3)
    image("cedar.png",wood)
    image("oak.png",oak)
    image("grain.png",grain)
    image("stone.png",stone)
    def profile(name,rgb,gloss,metal=0,**extra):
        return dict(name=name,linearRGB=rgb,glossiness=gloss,metalness=metal,useRoughness=False,**extra)
    rows=[
        profile("cedar",[.29,.09,.035],.52,ior=1.46,coat=dict(amount=.19,roughness=.32),
                maps=dict(baseColor=dict(file="cedar.png"),glossiness=dict(file="grain.png"),
                          height=dict(file="grain.png",scale=.45))),
        profile("oak",[.459,.18,.058],.42,coat=dict(amount=.23,roughness=.36),
                maps=dict(baseColor=dict(file="oak.png"),height=dict(file="grain.png",scale=.25))),
        profile("bronze",[.54,.32,.14],.63,.9),
        profile("limestone",[.775,.729,.645],.33,ior=1.51,specular=[.65]*3,
                maps=dict(roughness=dict(file="stone.png",tile=[4,4]),
                          height=dict(file="stone.png",scale=.36,tile=[4,4]))),
        profile("glass",[0,0,0],.95,ior=1.52,
                glass=dict(transmission=.94,roughness=.05,tint=[.42,.7,.76]))
    ]
    path=folder/"finishes.json"
    path.write_text(json.dumps(rows,indent=2),encoding="utf8")
    return path
