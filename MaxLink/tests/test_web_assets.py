"""Exercise the Max handoff with fake scene nodes, including rename and resync."""
import json
from pathlib import Path
import shutil
import tempfile
from types import SimpleNamespace as Obj
import unittest

import example
import revisions
from max.material_review import glb_header
from max.production import process_export
from max.web_assets import AssetLibrary

ROOT=Path(__file__).resolve().parents[1]


class WebAssets(unittest.TestCase):
    def setUp(self):
        folder=tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root=Path(folder.name)
        self.a=Obj(name="Crown 78",inode=Obj(handle=11),layer=Obj(name="Garden"))
        self.b=Obj(name="Table 75",inode=Obj(handle=12),layer=Obj(name="Interior"))
        self.lib=AssetLibrary(self.root,"A/Scene.max")

    def test_persistence_isolation_restore_and_ambiguity(self):
        self.lib.assign([self.a],"cypress",yaw=25,scale=.7)
        self.assertFalse(AssetLibrary(self.root,"B/Scene.max").items)
        self.a.name="North tree"
        reopened=AssetLibrary(self.root,"A/Scene.max")
        with self.assertRaisesRegex(ValueError,"unique"):
            reopened.manifest([self.a],{},self.root)
        path=reopened.manifest([self.a],{"North tree":{"handle":"11"}},self.root)
        rule=json.loads(path.read_bytes())["rules"][0]
        self.assertEqual(rule,dict(node="North tree",fit="height",scale=.7,yaw=25,preset="cypress"))
        self.assertIsNone(reopened.manifest([self.b],{},self.root,selection=True))
        reopened.assign([self.a],None)
        self.assertFalse(AssetLibrary(self.root,"A/Scene.max").items)
        with self.assertRaises(ValueError):AssetLibrary(self.root,"")

    def test_browser_layout_applies_to_full_scene_only(self):
        layout=dict(version=1,rules=[],substitutions=[dict(prefix="Tree",preset="cypress",scale=.9,yaw=25)])
        self.lib.open_planting().write_text(json.dumps(layout))
        self.assertIsNone(self.lib.manifest([],{},self.root,selection=True))
        path=self.lib.manifest([],{},self.root)
        self.assertEqual(json.loads(path.read_bytes())["substitutions"],layout["substitutions"])

    def test_local_glb_copy_and_untrusted_layout(self):
        file=self.root/"Studio private name.glb"
        example.make(file)
        key=self.lib.import_file(file)
        self.lib.assign([self.a],key)
        file.unlink()
        path=self.lib.manifest([self.a],{self.a.name:{"handle":"11"}},self.root)
        self.assertNotIn("Studio private",path.read_text())
        self.assertTrue((path.parent/(key[:24]+".glb")).exists())
        self.assertEqual(json.loads(path.read_bytes())["rules"][0]["sha256"],key)
        self.lib.open_planting().write_text(json.dumps(dict(version=1,rules=[
            dict(node="Tree",at=[1,2,3],file="../outside.glb")])))
        with self.assertRaisesRegex(ValueError,"plain GLB"):
            self.lib.manifest([],{},self.root)

    @unittest.skipUnless(shutil.which("node") and (ROOT/"node_modules/three").is_dir(),"Install the processor")
    def test_real_processor_after_rename_and_change_of_placement(self):
        self.lib.assign([self.a],"cypress")
        self.lib.assign([self.b],"armchair",fit="contain")
        self.lib.open_planting().write_text(json.dumps(dict(version=1,rules=[
            dict(node="Shrub 01",at=[2,0,1],preset="shrub")])))
        for i in range(2):
            stage=self.root/str(i)
            stage.mkdir()
            src=stage/"input.glb"
            example.make(src,shift=.3*i,dense=True)
            if i:
                self.a.name="Plant 78"
                src.write_bytes(src.read_bytes().replace(b"Crown 78",b"Plant 78"))
            saved=src.read_bytes()
            nodes=[self.a,self.b]
            exported=revisions.source_nodes(nodes,glb_header(src))
            library=AssetLibrary(self.root,"A/Scene.max")
            manifest=library.manifest(nodes,exported,stage)
            dest,report=process_export(None,ROOT,src,False,False,False,None,assets=manifest)
            doc=glb_header(dest)
            self.assertEqual([row["node"] for row in report["assets"]["items"]],["Shrub 01",self.a.name,self.b.name])
            self.assertEqual(report["assets"]["replaced"],2)
            self.assertNotIn(str(self.root),json.dumps(report))
            items={n["name"]:n for n in doc["nodes"]}
            self.assertEqual(items["Shrub 01"]["translation"],[2,0,1])
            self.assertEqual(items[self.a.name]["translation"],glb_header(src)["nodes"][78]["translation"])
            self.assertEqual(src.read_bytes(),saved)
            self.assertFalse(any("uri" in image for image in doc.get("images",[])))
            self.assertNotIn("state/assets",json.dumps(doc))
