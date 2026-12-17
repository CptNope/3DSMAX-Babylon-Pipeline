import json, tempfile, unittest
from pathlib import Path
from unittest.mock import patch
import bridge, example

class Preview(unittest.TestCase):
    def setUp(self):
        t=tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.root=Path(t.name)
        self.site=self.root/'site'
        self.state=self.root/'state'
        self.path=self.root/'test.glb'
        example.make(self.path)
        self.first=self.publish()
    def publish(self):
        return bridge.publish(self.path,self.site,self.state)
    def test_noop(self):
        self.assertEqual(self.publish(),self.first)
    def test_temporary_preview_lock_keeps_last_revision_until_replace(self):
        path=self.site/"model.json"
        replace=bridge.os.replace
        calls=[]
        def busy(src,dest):
            calls.append(dest)
            self.assertEqual(bridge.read_json(path),self.first)
            if len(calls)<3:raise PermissionError("preview reader")
            replace(src,dest)
        with patch("bridge.os.replace",side_effect=busy),patch("bridge.time.sleep"):
            bridge.put_json(path,{"revision":2})
        self.assertEqual(len(calls),3)
        self.assertEqual(bridge.read_json(path),{"revision":2})
        with patch("bridge.os.replace",side_effect=PermissionError),patch("bridge.time.sleep"):
            with self.assertRaises(PermissionError):bridge.put_json(path,{"revision":3})
        self.assertEqual(bridge.read_json(path),{"revision":2})
    def test_cache_hit_preserves_prior_revision(self):
        example.make(self.path,.4)
        second=self.publish()
        for count in (0,1):
            receipt=dict(sha256=second["hash"],processing=dict(bakeCache=dict(reused=count)))
            bridge.put_json(self.path.with_suffix(".json"),receipt)
            result=self.publish()
            self.assertEqual(result["revision"],2)
            self.assertEqual(result["processing"]["bakeCache"]["reused"],count)
            self.assertEqual(result["audit"]["previous"],self.first["file"])
            self.assertEqual(result["audit"]["history"],second["audit"]["history"])
        self.assertEqual(result,self.publish())

    def test_transform(self):
        example.make(self.path,.3)
        result=self.publish()
        self.assertEqual(result['patch']['base'],self.first['hash'])
        self.assertEqual(len(result['patch']['nodes']),1)
        self.assertEqual(result['revision'],2)
    def test_surface_patch_and_refusal(self):
        import struct
        raw=self.path.read_bytes()
        size=struct.unpack_from("<I",raw,12)[0]
        doc=json.loads(raw[20:20+size])
        def update():
            payload=json.dumps(doc).encode()
            payload+=b' '*(-len(payload)%4)
            self.path.write_bytes(raw[:8]+struct.pack('<II',len(raw)+len(payload)-size,len(payload))
                                  +raw[16:20]+payload+raw[20+size:])
            return self.publish()
        mat=doc["materials"][0]
        mat["pbrMetallicRoughness"].update(baseColorFactor=[.4,.3,.2,1],metallicFactor=.2,roughnessFactor=.6)
        doc["nodes"][0]["translation"]=[5,6,7]
        second=update()
        self.assertNotIn("patch",second)
        patch=second['surfacePatch']
        self.assertEqual(patch['nodes']['0'][0],[5,6,7])
        self.assertEqual(patch['materials'][mat['name']],[.4,.3,.2,.2,.6])
        self.assertEqual(patch['base'],self.first['hash'])
        mat["alphaMode"]="BLEND"
        self.assertNotIn("surfacePatch",update())
        mat["pbrMetallicRoughness"]["roughnessFactor"]=.7
        self.assertNotIn("surfacePatch",update())
        mat.pop("alphaMode")
        doc["extensionsUsed"]=["KHR_materials_clearcoat"]
        mat["extensions"]={"KHR_materials_clearcoat":{"clearcoatFactor":.8}}
        self.assertNotIn("surfacePatch",update())
        mat["pbrMetallicRoughness"]["roughnessFactor"]=.4
        self.assertIn("surfacePatch",update())
        mat["extensions"]["KHR_materials_clearcoat"]["clearcoatFactor"]=.3
        self.assertNotIn("surfacePatch",update())

    def test_lighting_settings(self):
        review=dict(version=1,hash=self.first["hash"],views=[dict(name="Seat",mode="orbit",
                    eye=[0,1,0],target=[0,1,1])],sunlight=2.25,shadows=False)
        self.assertEqual(bridge.validate_review(review,self.first)["sunlight"],2.25)
        for bad in [dict(sunlight=True),dict(sunlight=4.5),dict(shadows="false")]:
            with self.assertRaises(ValueError):bridge.validate_review({**review,**bad},self.first)

    def test_binary_change(self):
        b=bytearray(self.path.read_bytes())
        b[-4]^=1
        self.path.write_bytes(b)
        self.assertNotIn('patch',self.publish())
    def test_error_keeps_last(self):
        self.path.write_bytes(self.path.read_bytes()[:-10])
        with self.assertRaises(ValueError): self.publish()
        self.assertEqual(bridge.read_json(self.site/'model.json'),self.first)
    def test_unrelated_report(self):
        self.path.with_suffix('.json').write_text('{"sha256":"bad","title":"incorrect"}')
        self.assertEqual(self.publish()['title'],'test')
    def test_snapshot(self):
        export=self.root/'web'
        example.make(self.path,.8)
        new=self.publish()
        (self.site/'vendor').mkdir()
        for name in bridge.RUNTIME: (self.site/name).touch()
        with patch.object(bridge,'SITE',self.site): bridge.snapshot(export)
        self.assertEqual([p.name for p in export.glob('*.glb')],['scene.glb'])
        self.assertEqual((export/'scene.glb').read_bytes(),self.path.read_bytes())
        self.assertTrue(bridge.read_json(export/'model.json')['static'])
        self.assertTrue((export/'immersive.js').exists())
        self.assertNotIn('patch',bridge.read_json(export/'model.json'))
    def test_two_revisions_retained(self):
        for i in [.2,.4,.6]:
            example.make(self.path,i)
            self.publish()
        self.assertEqual(len(list(self.site.glob('*.glb'))),2)
    def test_explicit_review(self):
        view=dict(name="Lobby",mode="walk",eye=[0,1.65,0],target=[0,1.65,1],private="redact")
        review=dict(version=1,hash=self.first["hash"],material="oak",shade=1,views=[view],private="redact")
        path=self.root/"settings.json"
        bridge.put_json(path,review)
        (self.site/'vendor').mkdir()
        for name in bridge.RUNTIME: (self.site/name).touch()
        bridge.snapshot(self.root/"pack",site=self.site,review=path)
        result=bridge.read_json(self.root/"pack"/"model.json")["review"]
        self.assertEqual(result["views"][0]["name"],"Lobby")
        self.assertNotIn("redact",json.dumps(result))
        review["hash"]="mismatch"
        bridge.put_json(path,review)
        with self.assertRaises(ValueError): bridge.snapshot(self.root/"bad",site=self.site,review=path)
        self.assertFalse((self.root/"bad").exists())
    def test_invalid_poses(self):
        view=dict(name="Entry",mode="orbit",eye=[0,1,0],target=[0,0,0])
        for mod in [dict(name="  "),dict(mode="invalid"),dict(eye=[1,2]),dict(target=[0,1,0]),dict(eye=[0,0,float('inf')])]:
            with self.assertRaises(ValueError):
                bridge.validate_review(dict(version=1,hash=self.first["hash"],views=[dict(view,**mod)]),self.first)
    def test_design_settings(self):
        view=dict(name="Entry",mode="orbit",eye=[0,1,0],target=[0,0,0])
        review=dict(version=1,hash=self.first["hash"],views=[view],scheme="b",shade=7,
                    notes=["private"],lat=12,lon=42)
        result=bridge.validate_review(review,self.first)
        self.assertEqual(result,dict(views=[view],scheme="B",material="",shade=7))
        self.assertEqual(bridge.validate_review(dict(review,shade=29),self.first)["shade"],29)
        for preset in ("day","golden","cloud","evening"):
            self.assertEqual(bridge.validate_review(dict(review,light=preset),self.first)["light"],preset)
        for mod in [dict(scheme=" "),dict(scheme="../"),dict(scheme=12),dict(shade=30),dict(light="bad"),dict(light=True)]:
            with self.assertRaises(ValueError): bridge.validate_review(dict(review,**mod),self.first)
    def test_camera_sequence(self):
        view=dict(name="Lobby",mode="orbit",eye=[0,1,0],target=[0,0,0])
        shot=dict(view=0,hold=.5,move=1.5,ease="smooth",private="omit")
        review=dict(version=1,hash=self.first["hash"],views=[view],style="hdr",
                      sequence=[shot,shot],intensity=.8,rotation=90,glass=True,contact=True,room=False,localFile="omit")
        result=bridge.validate_review(review,self.first)
        self.assertNotIn("omit",json.dumps(result))
        self.assertEqual(result["sequence"][1]["hold"],.5)
        self.assertTrue(result["contact"])
        self.assertFalse(result["room"])
        for mod in [dict(style="other"),dict(intensity=float('nan')),dict(glass=1),dict(contact=1),dict(room="yes"),dict(sequence=[shot]),
                    dict(sequence=[shot,dict(shot,view=1)]),dict(sequence=[shot,dict(shot,ease="bad")]),
                    dict(sequence=[shot,dict(shot,move=16)])]:
            with self.assertRaises(ValueError): bridge.validate_review(dict(review,**mod),self.first)
    def test_client_settings(self):
        view=dict(name="Lobby",mode="orbit",eye=[0,1,0],target=[0,0,0])
        prefs=dict(firm=" Example ",verticals=True,adapt=True,present=True,ev=-.5,notes="omit")
        review=dict(version=1,hash=self.first["hash"],views=[view],client=prefs,finishes=[["oak",5],["stone",1]])
        result=bridge.validate_review(review,self.first)
        self.assertEqual(result["client"]["firm"],"Example")
        self.assertNotIn("omit",json.dumps(result))
        self.assertEqual(result["finishes"],review["finishes"])
        for mod in [dict(client=dict(ev=float('nan'))),dict(client=dict(adapt=1)),dict(client=dict(firm="a"*61)),
                    dict(finishes=[["oak",True]]),dict(finishes=[["oak",1],["oak",2]]),dict(finishes=[["",1]])]:
            with self.assertRaises(ValueError): bridge.validate_review(dict(review,**mod),self.first)

if __name__=='__main__': unittest.main()
