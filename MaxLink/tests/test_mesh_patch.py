"""Check the bridge's incremental geometry protocol and snapshot boundary."""
import hashlib
import json
from pathlib import Path
import struct
import tempfile
import unittest
from unittest.mock import patch

import bridge
import mesh_patch


class GeometryUpdates(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name)
        self.site=self.root/"site"
        self.glb=self.root/"House.glb"
        self.first=self.send()

    def send(self,x=1,texture=b"image123",scope="Scene",translate=0,color=1,matrix=False,
             added=False,extension=False,project="A",multi=False):
        # Positions are interleaved with unrelated bytes. A large, opaque
        # placeholder image exercises the structural check without a decoder.
        body=bytearray()
        for v in [(0,0,0),(x,0,0),(0,1,0)]:
            body.extend(struct.pack("<fff4s",*v,b"SKIP"))
        body.extend(struct.pack("<3H",0,1,2)+bytes(2))
        body.extend(texture*512)
        doc=dict(asset={"version":"2.0"},scene=0,scenes=[dict(nodes=[0,1])],
                 buffers=[dict(byteLength=len(body))],
                 bufferViews=[dict(buffer=0,byteLength=48,byteStride=16),
                              dict(buffer=0,byteOffset=48,byteLength=6),
                              dict(buffer=0,byteOffset=56,byteLength=len(texture)*512)],
                 accessors=[dict(bufferView=0,type="VEC3",componentType=5126,count=3,min=[0,0,0],max=[x,1,0]),
                            dict(bufferView=1,type="SCALAR",componentType=5123,count=3)],
                 nodes=[dict(name="Wall",mesh=0,translation=[translate,0,0]),dict(name="Screen",mesh=0)],
                 meshes=[dict(primitives=[dict(attributes={"POSITION":0},indices=1,material=0)])],
                 materials=[dict(name="Paint",pbrMetallicRoughness=dict(baseColorFactor=[color,0,0,1]))],
                 images=[dict(bufferView=2,mimeType="image/png")])
        if matrix:doc["nodes"][1]["matrix"]=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]
        if added:doc["nodes"].append(dict(name="Added",mesh=0))
        if extension:doc["extensionsUsed"]=["EXT_mesh_gpu_instancing"]
        if multi:doc["meshes"][0]["primitives"]*=2
        header=json.dumps(doc).encode()
        header+=b" "*(-len(header)%4)
        self.glb.write_bytes(struct.pack("<4sIII4s",b"glTF",2,28+len(header)+len(body),len(header),b"JSON")
                             +header+struct.pack("<I4s",len(body),b"BIN\0")+body)
        bridge.put_json(self.glb.with_suffix(".json"),
                        dict(sha256=hashlib.sha256(self.glb.read_bytes()).hexdigest(),scope=scope,project=project))
        return bridge.publish(self.glb,self.site,self.root/"state")

    def test_combined_update_and_cleanup(self):
        result=self.send(x=2,translate=5,color=.75)
        delta=result["meshPatch"]
        self.assertEqual(delta["base"],self.first["hash"])
        self.assertEqual(delta["nodes"]["0"][0],[5,0,0])
        self.assertEqual(delta["materials"]["Paint"],[.75,0,0,1,1])
        self.assertEqual(delta["meshes"],[dict(nodes=[0,1],vertices=3,triangles=1)])
        file=self.site/delta["file"]
        packet=file.read_bytes()
        self.assertEqual(file.name,hashlib.sha256(packet).hexdigest()+".mesh.glb")
        self.assertEqual(len(packet),delta["bytes"])
        self.assertLess(len(packet),result["info"]["bytes"]*.8)
        self.assertNotIn(b"SKIP",packet)
        self.assertNotIn(b"image123",packet)
        body=packet[28+struct.unpack_from("<I",packet,12)[0]:]
        self.assertEqual(struct.unpack_from("<fff",body,12),(2,0,0))
        self.assertEqual(struct.unpack_from("<3H",body,36),(0,1,2))
        self.assertEqual((self.site/result["file"]).read_bytes(),self.glb.read_bytes())
        self.assertEqual(bridge.inspect_model(file)[0]["triangles"],1)
        self.assertEqual(self.send(x=2,translate=5,color=.75),result)
        self.assertIn("patch",self.send(x=2,translate=6,color=.75))
        self.assertFalse(file.exists())

    def test_reject_incompatible_changes(self):
        for kwargs in (dict(texture=b"newimage"),dict(project="B"),dict(scope="Selection"),
                       dict(added=True),dict(extension=True),dict(matrix=True),dict(multi=True)):
            with self.subTest(kwargs=kwargs):
                self.send()
                self.assertNotIn("meshPatch",self.send(x=2,**kwargs))

    def test_size_and_multiple_primitives(self):
        with patch.object(mesh_patch,"MAX_BYTES",128):
            self.assertNotIn("meshPatch",self.send(x=2))
        self.send(multi=True)
        self.assertNotIn("meshPatch",self.send(x=2,multi=True))

    def test_unchanged_matrix_can_reuse_geometry(self):
        self.send(matrix=True)
        self.assertIn("meshPatch",self.send(x=2,matrix=True))

    def test_packet_never_enters_snapshot(self):
        self.assertIn("meshPatch",self.send(x=2))
        (self.site/"vendor").mkdir()
        for name in bridge.RUNTIME:(self.site/name).touch()
        out=self.root/"website"
        bridge.snapshot(out,site=self.site)
        self.assertEqual(list(out.glob("*.glb")),[out/"scene.glb"])
        self.assertNotIn("meshPatch",bridge.read_json(out/"model.json"))
        self.assertEqual((out/"scene.glb").read_bytes(),self.glb.read_bytes())
