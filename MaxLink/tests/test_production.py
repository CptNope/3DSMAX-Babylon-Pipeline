from pathlib import Path
from types import SimpleNamespace as Obj
import tempfile
import unittest

from max.production import bake_selection, profile


class FakeQueue:
    def __init__(self):
        self.outputPath="original"
        self.maps=[]
        self.fail=False

    def getAllMaps(self): return list(self.maps)
    def addMapByClassID(self,node,cls):
        item=Obj(id=len(self.maps))
        self.maps.append(item)
        return item
    def setOutputTo(self,node,mode): return mode=="FilesOnly"
    def deleteMapById(self,key): self.maps.pop(key)
    def bakeableMapsAreValid(self): return True
    def bake(self):
        if self.fail: return False
        folder=Path(self.outputPath.rstrip("\\"))
        for item in self.maps:
            (folder/(item.fileName+"."+item.fileType)).touch()
        return True


class MaxOperations(unittest.TestCase):
    def setUp(self):
        work=tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.root=Path(work.name)
        self.queue=FakeQueue()
        self.rt=Obj(selection=[Obj(name="Floor A"),Obj(name="Floor B")],
                    GeometryClass="geometry",superClassOf=lambda n:"geometry",
                    renderers=Obj(current="V_Ray_7"),classOf=lambda x:x,Name=str,
                    VRayCompleteMap=Obj(classID=[1,2]),BakeToTexture=self.queue)

    def test_queue_restored(self):
        out=bake_selection(self.rt,self.root)
        self.assertTrue(out.is_file())
        self.assertEqual(len(list(out.parent.glob("*.png"))),2)
        self.assertEqual(self.queue.maps,[])
        self.assertEqual(self.queue.outputPath,"original")

    def test_cancel_restores_settings(self):
        self.queue.fail=True
        with self.assertRaises(RuntimeError): bake_selection(self.rt,self.root)
        self.assertEqual(self.queue.maps,[])
        self.assertEqual(self.queue.outputPath,"original")

    def test_existing_queue_untouched(self):
        self.queue.maps.append("artist map")
        with self.assertRaises(ValueError): bake_selection(self.rt,self.root)
        self.assertEqual(self.queue.maps,["artist map"])

    def test_material_extraction(self):
        rt=Obj(classOf=lambda m:"VRayMtl",getHandleByAnim=id,getNumSubMtls=lambda m:0,
               getNumSubTexmaps=lambda m:len(m.maps),getSubTexmap=lambda m,i:m.maps[i-1])
        wood=Obj(name="Wood",maps=[],refraction=Obj(r=0,g=0,b=0),diffuse=Obj(r=51,g=102,b=153),
                 reflection_glossiness=.74,metalness=0,brdf_useRoughness=False)
        nodes=[Obj(material=wood),Obj(material=wood),Obj(material=Obj(name="Paint",maps=[object()]))]
        rows=profile(rt,nodes)
        self.assertEqual(len(rows),2)
        self.assertEqual(rows[0]["linearRGB"],[.2,.4,.6])
        self.assertEqual(rows[1]["skip"],"map connected")
