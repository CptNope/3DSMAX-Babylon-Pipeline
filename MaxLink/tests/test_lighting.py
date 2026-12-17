"""Lighting cache integrity and optional real Cycles-to-viewer integration."""
import json
import os
from pathlib import Path
import struct
import tempfile
import unittest
from unittest.mock import patch

from lightmaps import prepare


class Lighting(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name)
        self.cache=self.root/"private"
        guard=patch.object(prepare,"CACHE",self.cache)
        guard.start()
        self.addCleanup(guard.stop)

    def test_cache_key(self):
        cfg=dict(source="a",output="folder",lights=[{"watts":10}],size=128)
        key=prepare.key_for(cfg,"a")
        self.assertEqual(key,prepare.key_for(dict(cfg,source="b",output="two"),"a"))
        self.assertNotEqual(key,prepare.key_for(cfg,"b"))
        self.assertNotEqual(key,prepare.key_for(dict(cfg,lights=[{"watts":11}]),"a"))

    def test_incomplete_cache(self):
        self.assertFalse(prepare.valid(self.root))
        for n in prepare.RAW:(self.root/n).write_bytes(b"fixture")
        hashes={n:prepare.digest(self.root/n) for n in prepare.RAW}
        (self.root/"hashes.json").write_text(json.dumps(hashes))
        self.assertTrue(prepare.valid(self.root))
        (self.root/"uv.bin").write_bytes(b"changed")
        self.assertFalse(prepare.valid(self.root))

    @unittest.skipUnless(os.environ.get("MAXLINK_BLENDER"),"Set MAXLINK_BLENDER for a Cycles bake")
    def test_bake_and_reuse(self):
        site=self.root/"web"
        site.mkdir()
        binary=struct.pack("<12f6H",-1,0,-1,-1,0,1,1,0,1,1,0,-1,0,1,2,0,2,3)
        doc=dict(asset=dict(version="2.0"),scene=0,scenes=[dict(nodes=[0])],
                 nodes=[dict(name="Floor",mesh=0)],buffers=[dict(byteLength=len(binary))],
                 bufferViews=[dict(buffer=0,byteLength=48),dict(buffer=0,byteOffset=48,byteLength=12)],
                 accessors=[dict(bufferView=0,componentType=5126,type="VEC3",count=4,min=[-1,0,-1],max=[1,0,1]),
                            dict(bufferView=1,componentType=5123,type="SCALAR",count=6)],
                 meshes=[dict(primitives=[dict(attributes=dict(POSITION=0),indices=1,material=0)])],
                 materials=[dict(name="Plaster")])
        h=json.dumps(doc).encode()
        h+=b" "*(-len(h)%4)
        glb=site/"scene.glb"
        glb.write_bytes(struct.pack("<4sIII4s",b"glTF",2,28+len(h)+len(binary),len(h),b"JSON")
                        +h+struct.pack("<I4s",len(binary),b"BIN\0")+binary)
        data=dict(static=True,file="scene.glb",hash=prepare.digest(glb))
        (site/"model.json").write_text(json.dumps(data))
        (site/"index.html").write_text("<head></head>")
        settings=self.root/"settings.json"
        cfg=dict(source="web/scene.glb",size=128,samples=2,receivers=["Floor"])
        settings.write_text(json.dumps(cfg))
        self.assertFalse(prepare.prepare(settings,check=True))
        prepare.prepare(settings,os.environ["MAXLINK_BLENDER"])
        self.assertTrue(prepare.prepare(settings,check=True))
        (site/"light.png").write_bytes(b"bad")
        self.assertFalse(prepare.prepare(settings,check=True))
        prepare.prepare(settings,"must-not-invoke-blender")
        self.assertTrue(prepare.prepare(settings,check=True))
        self.assertEqual((site/"index.html").read_text().count("baked-light.js"),1)
        self.assertEqual(prepare.digest(glb),data["hash"])
        settings.write_text(json.dumps(dict(cfg,samples=3)))
        self.assertFalse(prepare.prepare(settings,check=True))
