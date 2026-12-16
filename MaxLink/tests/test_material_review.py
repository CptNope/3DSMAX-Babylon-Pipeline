import unittest
from types import SimpleNamespace as Obj
from max.material_review import compare, scan, glb_header
from pathlib import Path
import tempfile
import example

class FakeMax:
    classOf=staticmethod(lambda m:m.kind)
    getHandleByAnim=staticmethod(id)
    getNumSubTexmaps=staticmethod(lambda m:len(m.maps))
    getSubTexmap=staticmethod(lambda m,i:m.maps[i-1])
    getNumSubMtls=staticmethod(lambda m:len(m.children))
    getSubMtl=staticmethod(lambda m,i:m.children[i-1])

class Materials(unittest.TestCase):
    def setUp(self):
        self.src=[dict(name="Wood",bitmap=True)]
        self.mat=dict(name="Wood",pbrMetallicRoughness={"baseColorTexture":{"index":0}})
        self.primitive=dict(attributes={"TEXCOORD_0":1},material=0)
        self.doc=dict(meshes=[dict(primitives=[self.primitive])],materials=[self.mat],textures=[{"source":0}])
    def test_nested_and_shared(self):
        noise=Obj(kind="Noise",maps=[])
        noise.maps.append(noise)
        mat=Obj(kind="VRayMtl",name="Wood",maps=[Obj(kind="VRayBitmap"),noise],children=[])
        blend=Obj(kind="VRayBlendMtl",name="Varnish",maps=[],children=[mat])
        node=Obj(kind="VRayProxy",name="Door",material=blend)
        sources,flags=scan(FakeMax,[node,node])
        self.assertEqual(self.src,sources)
        self.assertEqual(len(flags),3)
        self.assertIn("Noise"," ".join(flags))
    def test_roundtrip_name_and_uv(self):
        self.mat["name"]=" wood "
        self.assertEqual(compare(self.src,self.doc),[])
    def test_uv_override(self):
        ref=self.mat["pbrMetallicRoughness"]["baseColorTexture"]
        ref["extensions"]={"KHR_texture_transform":{"texCoord":1}}
        self.assertIn("UV channel 1",compare(self.src,self.doc)[0])
    def test_dropped_map(self):
        self.mat.pop("pbrMetallicRoughness")
        self.assertIn("no texture slot",compare(self.src,self.doc)[0])
    def test_baked_instance_matches_without_hiding_other_omissions(self):
        self.mat["name"]="Wood • East"
        baked=[dict(material="Wood",node="East")]
        self.assertEqual(compare(self.src,self.doc,baked),[])
        self.mat["name"]="Wood • West"
        self.assertIn("no assigned",compare(self.src,self.doc,baked)[0])
    def test_unassigned(self):
        self.primitive.pop("material")
        self.assertIn("no assigned",compare(self.src,self.doc)[0])
    def test_duplicate_names(self):
        self.assertIn("ambiguous",compare(self.src*2,self.doc)[0])
    def test_bad_index(self):
        self.doc["textures"]=[]
        self.assertIn("invalid GLB texture",compare(self.src,self.doc)[0])
    def test_read_binary(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/"fixture.glb"
            example.make(path)
            doc=glb_header(path)
            self.assertEqual(compare([dict(name="oak",bitmap=False)],doc),[])
            self.assertIn("no texture slot",compare([dict(name="oak",bitmap=True)],doc)[0])
