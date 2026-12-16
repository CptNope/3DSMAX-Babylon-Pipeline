import hashlib
import io
import json
from pathlib import Path
import tempfile
from types import SimpleNamespace as NS
import unittest

import bridge
import example
import revisions


class Revisions(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name)
        self.site=self.root/"site"
        self.state=self.root/"state"
        self.source=self.root/"Model.glb"
        example.make(self.source)

    def publish(self,**kwargs):
        meta=dict(sha256=hashlib.sha256(self.source.read_bytes()).hexdigest(),**kwargs)
        bridge.put_json(self.source.with_suffix(".json"),meta)
        return bridge.publish(self.source,self.site,self.state)

    def rename(self,old,new):
        self.assertEqual(len(old),len(new))
        b=self.source.read_bytes()
        self.assertIn(old,b)
        self.source.write_bytes(b.replace(old,new,1))

    def test_max_identity_and_layers(self):
        old={"Plinth 0":dict(handle="42",layer="Structure")}
        self.publish(objects=old)
        self.rename(b"Plinth 0",b"Footing1")
        new={"Footing1":dict(handle="42",layer="Base")}
        current=self.publish(objects=new,exportMs=150)
        audit=current["audit"]
        self.assertEqual(audit["handles"],1)
        self.assertEqual(audit["layers"]["Base"],[0])
        self.assertEqual(audit["changes"],[dict(node=0,name="Footing1",kinds=["layer","renamed"])])
        self.assertEqual(audit["exportMs"],150)
        self.assertEqual(self.publish(objects=new,exportMs=340)["revision"],2)
        self.assertFalse("previous" in self.publish(objects=new,scope="Selection")["audit"])

    def test_finish_identity_tracks_assignment_across_renames(self):
        first=self.publish(objects={"Plinth 0":{"handle":"42"}})
        self.rename(b'"name":"limestone","pbrMetallicRoughness"',b'"name":"travertin","pbrMetallicRoughness"')
        self.rename(b"Plinth 0",b"Footing1")
        new=self.publish(objects={"Footing1":{"handle":"42"}})
        self.assertEqual(first["finishBindings"]["limestone"],new["finishBindings"]["travertin"])
        self.assertNotIn("surfacePatch",new)
        self.assertNotEqual(new["finishBindings"],self.publish(objects={"Footing1":{"handle":"43"}})["finishBindings"])

    def test_ambiguous_assignments_are_not_tracked(self):
        doc=dict(nodes=[dict(mesh=0)],meshes=[dict(primitives=[dict(material=0)])],
                 materials=[dict(name="Paint"),dict(name="Paint")])
        rows=[dict(node=0,id="max:12")]
        self.assertFalse(revisions.finish_bindings(doc,rows))
        doc["materials"][1]["name"]="Metal"
        doc["meshes"][0]["primitives"].append(dict(material=1))
        self.assertFalse(revisions.finish_bindings(doc,rows))

    def test_event_filter_and_unique_names(self):
        def fake(name,h):
            return NS(name=name,inode=NS(handle=h),layer=NS(name="Lobby"))
        doc=dict(nodes=[{"name":n} for n in ("A","B","C","C")])
        matches=revisions.source_nodes([fake("A",10),fake("B",7),fake("B",3),fake("C",4)],doc)
        self.assertEqual(matches,{"A":{"handle":"10","layer":"Lobby"}})
        self.assertTrue(revisions.edit_event("#geometryChanged"))
        self.assertTrue(revisions.edit_event("controllerOtherEvent"))
        self.assertFalse(revisions.edit_event("#selectionChanged"))

    def test_mixed_changes(self):
        example.make(self.source,shift=-.9,earlier=True)
        self.publish()
        example.make(self.source)
        result=self.publish()
        kinds={kind for change in result["audit"]["changes"] for kind in change["kinds"]}
        self.assertEqual(kinds,{"added","removed","geometry","material","moved"})
        self.assertNotIn("patch",result)
        self.assertEqual(result["audit"]["history"][0]["modified"],21)

    def test_interleaved_attributes_and_texture(self):
        doc=dict(nodes=[{"name":"Parent","children":[1],"extras":{"layer":"Lobby"}},
                        {"name":"Panel","mesh":0}],
                 meshes=[{"primitives":[{"attributes":{"POSITION":0},"material":0}]}],
                 accessors=[dict(type="VEC3",componentType=5126,bufferView=0,count=2)],
                 bufferViews=[dict(byteLength=32,byteStride=16),dict(byteOffset=32,byteLength=4)],
                 materials=[{"pbrMetallicRoughness":{"baseColorTexture":{"index":0}}}],
                 textures=[{"source":0}],images=[{"bufferView":1}])
        raw=bytearray(36)
        def read():return revisions.index_scene(doc,io.BytesIO(raw),0,{})
        start=read()
        self.assertEqual(start[0]["layer"],"Lobby")
        raw[13]=1
        self.assertEqual(read(),start)
        raw[16]=8
        self.assertEqual(revisions.diff(start,read())[0]["kinds"],["geometry"])
        raw[16]=0;raw[32]=4
        self.assertEqual(revisions.diff(start,read())[0]["kinds"],["material"])
        raw[32]=0;doc["nodes"][0]["translation"]=[0,1,0]
        self.assertEqual(revisions.diff(start,read())[0]["kinds"],["moved"])
        doc["nodes"][1]["children"]=[0]
        with self.assertRaises(ValueError):read()

    def test_history_retention_and_snapshot_privacy(self):
        for i in range(12):
            example.make(self.source,i/10)
            current=self.publish(objects={"Plinth 0":dict(handle="42",layer="Internal layer")})
        self.assertEqual(len(current["audit"]["history"]),10)
        self.assertEqual(len(list(self.site.glob("*.glb"))),2)
        self.assertTrue((self.site/current["audit"]["previous"]).is_file())
        (self.site/"vendor").mkdir()
        for name in bridge.RUNTIME:(self.site/name).touch()
        for opted in (True,False):
            directory=self.root/str(opted)
            settings=self.root/"settings.json"
            bridge.put_json(settings,dict(version=1,hash=current["hash"],includeLayers=opted,
                views=[dict(name="Test",mode="walk",eye=[1,2,3],target=[0,0,0])]))
            bridge.snapshot(directory,site=self.site,review=settings)
            result=bridge.read_json(directory/"model.json")
            self.assertEqual("Internal layer" in json.dumps(result),opted)
            self.assertNotIn("history",json.dumps(result))
            self.assertNotIn("previous",json.dumps(result))
            self.assertNotIn("finishBindings",result)
            self.assertNotIn("project",result)
            self.assertEqual(len(list(directory.glob("*.glb"))),1)
