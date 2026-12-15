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
    def test_transform(self):
        example.make(self.path,.3)
        result=self.publish()
        self.assertEqual(result['patch']['base'],self.first['hash'])
        self.assertEqual(len(result['patch']['nodes']),1)
        self.assertEqual(result['revision'],2)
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
        for name in ['index.html','style.css','viewer.js','immersive.js']: (self.site/name).touch()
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

if __name__=='__main__': unittest.main()
