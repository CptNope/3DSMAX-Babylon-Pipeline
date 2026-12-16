from pathlib import Path
import hashlib
import json
import shutil
import tempfile
import unittest

import bridge
import example


@unittest.skipUnless(shutil.which("node") and (bridge.BASE/"node_modules"/"meshoptimizer").is_dir(),
                     "Install processor dependencies first")
class PairedSites(unittest.TestCase):
    def test_desktop_and_quest_keep_one_source_and_exclude_local_history(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            source=root/"Sample.glb"
            site=root/"site"
            for i in range(2):
                example.make(source,shift=i,dense=True)
                bridge.put_json(source.with_suffix(".json"),dict(sha256=hashlib.sha256(source.read_bytes()).hexdigest(),
                    warnings=["private warning"],objects={"Plinth 0":dict(handle="23",layer="private layer")}))
                current=bridge.publish(source,site,root/"state")
            (site/"vendor").mkdir()
            for item in bridge.RUNTIME: (site/item).touch()
            settings=root/"review.json"
            bridge.put_json(settings,dict(version=1,hash=current["hash"],
                views=[dict(name="Entrance",mode="walk",eye=[1,2,3],target=[1,2,4])]))
            pair=root/"paired"
            bridge.variants(pair,site,settings)
            self.assertEqual(len(list(pair.rglob("*.glb"))),2)
            info=[]
            for device,target in (("Desktop",pair),("Quest",pair/"quest")):
                model=bridge.read_json(target/"model.json")
                info.append(model["processing"]["geometry"])
                self.assertTrue(model["paired"])
                self.assertEqual(model["device"],device)
                self.assertEqual(model["review"]["views"][0]["name"],"Entrance")
                self.assertNotIn("private",json.dumps(model))
                self.assertNotIn("history",json.dumps(model))
                self.assertNotIn("top",info[-1])
                self.assertEqual(model["hash"],hashlib.sha256((target/"scene.glb").read_bytes()).hexdigest())
            self.assertGreater(info[0]["near"],info[1]["near"])
            with self.assertRaises(FileExistsError):bridge.variants(pair,site)
            self.assertEqual(bridge.read_json(site/"model.json")["hash"],current["hash"])
