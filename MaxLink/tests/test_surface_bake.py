from pathlib import Path
from types import SimpleNamespace as Obj
import hashlib
import json
import shutil
import tempfile
import unittest

import example
from sample_finishes import table_maps
from max.production import profile,process_export
from max.surface_bake import candidates,preflight,render,describe

ROOT=Path(__file__).resolve().parents[1]


class Queue:
    def __init__(self):
        self.outputPath="old"
        self.entries=[]
        self.fail=False
        self.frozen=False
        self.empty=False

    def getAllMaps(self): return self.entries
    def addMapByClassID(self,node,cls):
        entry=Obj(id=len(self.entries),frozen=self.frozen)
        self.entries.append(entry)
        return entry
    def setOutputTo(self,node,mode): return mode=="FilesOnly"
    def deleteMapById(self,key): self.entries.pop(key)
    def bakeableMapsAreValid(self): return True
    def bake(self):
        if self.fail: return False
        dest=Path(self.outputPath.rstrip("\\"))
        for entry in self.entries:
            if self.empty: continue
            name="marble.png" if "baseColor" in entry.fileName else "polish.png"
            shutil.copyfile(self.source.parent/name,dest/(entry.fileName+"."+entry.fileType))
        return True


class BakeTests(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name)
        self.source=self.root/"table.glb"
        example.make(self.source,bake_table=True)
        self.queue=Queue()
        self.queue.source=self.source
        self.rt=Obj(GeometryClass="geometry",superClassOf=lambda n:"geometry",
                    renderers=Obj(current=Obj(kind="V_Ray_7")),classOf=lambda o:o.kind,Name=str,
                    getHandleByAnim=id,getNumSubMtls=lambda m:0,getNumSubTexmaps=lambda m:len(m.maps),
                    getSubTexmap=lambda m,i:m.maps[i-1],VRayDiffuseFilterMap=Obj(classID=[1,2]),
                    VRayMtlReflectGlossinessBake=Obj(classID=[3,4]),VRayMetalnessMap=Obj(classID=[5,6]),
                    BakeToTexture=self.queue)
        self.noise=Obj(kind="Noise")
        self.mat=Obj(name="stone",kind="VRayMtl",diffuse=Obj(r=100,g=120,b=130),refraction=Obj(r=0,g=0,b=0),
                     metalness=.08,reflection_glossiness=.63,brdf_useRoughness=False,
                     texmap_diffuse=self.noise,texmap_diffuse_multiplier=100,
                     texmap_reflectionGlossiness=self.noise,texmap_reflectionGlossiness_multiplier=100,
                     maps=[self.noise])
        self.node=Obj(name="East",material=self.mat)
        self.rt.objects=[self.node]

    def plan(self):
        return candidates(self.rt,self.rt.objects,profile(self.rt,self.rt.objects),512)

    def checked(self):
        return dict(ready=self.plan()[0],sourceHash=hashlib.sha256(self.source.read_bytes()).hexdigest())

    def test_cpu_plan_and_companion_map(self):
        metal=Obj(kind="BitmapTexture",fileName="metal.png",coords=Obj(mapChannel=1))
        self.mat.texmap_metalness=metal
        self.mat.texmap_metalness_multiplier=100
        self.mat.maps.append(metal)
        jobs,notes=self.plan()
        self.assertEqual(set(jobs[0]["maps"]),{"baseColor","glossiness","metalness"})
        self.assertIn("3 maps",describe(jobs,notes))
        self.assertFalse(self.queue.entries)
        self.assertFalse((self.root/"state").exists())

    def test_gpu_and_missing_element(self):
        self.rt.renderers.current.kind="V_Ray_GPU_7"
        jobs,notes=self.plan()
        self.assertEqual(list(jobs[0]["maps"]),["baseColor"])
        self.assertIn("CPU",notes[0])
        self.rt.VRayDiffuseFilterMap=None
        self.assertFalse(self.plan()[0])

    def test_skip_glass_opacity_disabled_and_duplicates(self):
        self.mat.refraction.r=30
        self.assertFalse(self.plan()[0])
        self.mat.refraction.r=0
        self.mat.texmap_opacity=self.noise
        self.assertFalse(self.plan()[0])
        self.mat.texmap_opacity=None
        self.mat.texmap_diffuse_on=self.mat.texmap_reflectionGlossiness_on=False
        self.assertFalse(self.plan()[0])
        self.mat.texmap_diffuse_on=True
        self.rt.objects.append(self.node)
        self.assertFalse(self.plan()[0])

    def test_preserve_queue_and_reject_stale_source(self):
        checked=self.checked()
        self.queue.entries.append("untouched")
        with self.assertRaisesRegex(ValueError,"Existing"):
            render(self.rt,self.root,self.source,self.rt.objects,checked)
        self.assertEqual(self.queue.entries,["untouched"])
        self.source.write_bytes(b"changed")
        with self.assertRaisesRegex(ValueError,"changed"):
            render(self.rt,self.root,self.source,self.rt.objects,checked)
        self.assertEqual(self.queue.outputPath,"old")

    def test_cancel_frozen_and_incomplete_cleanup(self):
        for flag in ("fail","frozen","empty"):
            setattr(self.queue,flag,True)
            with self.assertRaises(RuntimeError):
                render(self.rt,self.root,self.source,self.rt.objects,self.checked())
            setattr(self.queue,flag,False)
            self.assertEqual(self.queue.outputPath,"old")
            self.assertFalse(self.queue.entries)
            self.assertEqual(list(self.root.rglob("surface.json")),[])

    @unittest.skipUnless(shutil.which("node") and (ROOT/"node_modules"/"sharp").is_dir(),"Install processor dependencies")
    def test_full_handoff_to_processor(self):
        plan=json.loads(table_maps(self.root,self.source).read_text(encoding="utf8"))
        self.node.name=plan["targets"][0]["node"]
        checked=preflight(ROOT,self.source,self.plan()[0])
        self.assertEqual(checked["skipped"],[])
        manifest=render(self.rt,self.root,self.source,self.rt.objects,checked)
        out,report=process_export(self.rt,ROOT,self.source,False,True,False,None,surface=manifest)
        self.assertTrue(out.is_file())
        self.assertEqual(report["surfaceBakes"][0]["channels"],["baseColor","glossiness"])
        self.assertEqual(self.queue.outputPath,"old")
        self.assertEqual(self.queue.entries,[])
        self.assertEqual(hashlib.sha256(self.source.read_bytes()).hexdigest(),checked["sourceHash"])
