from pathlib import Path
from types import SimpleNamespace as Obj
import json
import shutil
import struct
import tempfile
import unittest

import example
import revisions
from max.bake_cache import BakeCache, digest
from max.production import process_export
from sample_finishes import table_maps

ROOT=Path(__file__).resolve().parents[1]


def move_or_edit(path,edit):
    raw=path.read_bytes()
    offset=20+struct.unpack_from("<I",raw,12)[0]
    doc=json.loads(raw[20:offset])
    edit(doc)
    data=json.dumps(doc,separators=(",",":")).encode()
    data+=b" "*(-len(data)%4)
    path.write_bytes(struct.pack("<4sIII4s",b"glTF",2,20+len(data)+len(raw)-offset,len(data),b"JSON")+data+raw[offset:])


class Reuse(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name)
        self.rt=Obj(classOf=lambda o:o.kind,superClassOf=lambda o:"texturemap",getHandleByAnim=id,
                    getPropNames=lambda o:list(o.fields),getProperty=lambda o,k:o.fields[k],
                    getNumSubTexmaps=lambda o:0,renderers=Obj(current=Obj(kind="VRay_7")),sliderTime=0)
        self.folder=self.root/"state"/"bakes"/"surface-job"
        self.folder.mkdir(parents=True)
        src=self.root/"source.glb"
        example.make(src,bake_table=True)
        self.src=src
        self.projects="C:/scenes/house.max"
        doc=json.loads(src.read_bytes()[20:20+struct.unpack_from("<I",src.read_bytes(),12)[0]])
        self.table=next(n["name"] for n in doc["nodes"] if n["name"].startswith("Table "))
        self.nodes=[]
        self.jobs=[]
        roof=next(n["name"] for n in doc["nodes"] if n["name"].startswith("Roof inset"))
        for i,name in enumerate((self.table,roof)):
            mat=Obj(kind="VRayMtl",name="stone",fields={"metal":0,
                "diffuse":Obj(kind="Noise",fields={"scale":10,"coords":Obj(kind="XYZ",fields={"coordType":0})})})
            self.nodes.append(Obj(name=name,inode=Obj(handle=i+1),material=mat,layer=Obj(name="room")))
            filename=f"surface_{i:04d}_baseColor.png"
            self.jobs.append(dict(node=name,material="stone",uv=0,size=512,
                                  maps=dict(baseColor=filename),dataEncoding="raw"))
            (self.folder/filename).write_bytes(b"test map")

    def split(self,jobs=None,**options):
        cache=BakeCache(self.root,self.projects)
        missing=cache.split(self.rt,self.src,self.nodes,vars(revisions),jobs or [],**options)
        return cache,missing

    def seed(self,commit=True,jobs=None):
        jobs=jobs or self.jobs
        cache,missing=self.split(jobs)
        self.assertEqual(missing,jobs)
        manifest=self.folder/"surface.json"
        manifest.write_text(json.dumps(dict(sourceHash=digest(self.src),targets=jobs)))
        linked=cache.assemble(self.src,manifest)
        if commit: cache.commit()
        self.src=self.root/"next"/"source.glb"
        self.src.parent.mkdir()
        shutil.copyfile(self.root/"source.glb",self.src)
        return linked

    def test_only_changed_finish_renders_and_selection_keeps_other_cached_nodes(self):
        self.seed()
        self.nodes[0].material.fields["diffuse"].fields["scale"]=2
        cache,missing=self.split(self.jobs)
        self.assertEqual(missing,self.jobs[:1])
        self.assertEqual(len(cache.reused),1)
        again,missing=self.split(self.jobs[:1])
        self.assertIn(self.nodes[1].name,again.reused)
        manifest=self.folder/"partial.json"
        manifest.write_text(json.dumps(dict(sourceHash=digest(self.src),targets=missing)))
        mixed=json.loads(again.assemble(self.src,manifest).read_text())
        self.assertEqual(len(mixed["targets"]),2)
        self.assertEqual(again.report(),dict(reused=1,rendered=1,stale=0))
        again.commit()
        self.assertEqual(self.split(self.jobs)[1],[])

    def test_object_space_moves_reuse_world_space_moves_rebake(self):
        self.nodes[1].material.fields["diffuse"].fields["coords"].fields["coordType"]=1
        self.seed()
        def move(d):
            for n in d["nodes"]:
                if n["name"] in [node.name for node in self.nodes]: n["translation"][0]+=3
        move_or_edit(self.src,move)
        cache,missing=self.split(self.jobs)
        self.assertEqual(missing,self.jobs[1:])
        self.assertIn(self.table,cache.reused)
        cached,_=self.split()
        self.assertEqual(cached.stale,[self.nodes[1].name])
        merged=json.loads(cached.assemble(self.src).read_text())
        self.assertEqual(merged["sourceHash"],digest(self.src))
        self.assertEqual(len(merged["targets"]),1)

    def test_uv_and_settings_and_force(self):
        self.seed()
        self.assertEqual(self.split(self.jobs,reuse=False)[1],self.jobs)
        jobs=[dict(row,size=1024) for row in self.jobs]
        self.assertEqual(self.split(jobs)[1],jobs)
        def change(d):
            n=next(n for n in d["nodes"] if n["name"]==self.table)
            d["meshes"][n["mesh"]]["primitives"][0]["attributes"]["TEXCOORD_0"]=2
        move_or_edit(self.src,change)
        self.assertEqual(self.split(self.jobs)[1],self.jobs[:1])

    def test_invalid_files_unsaved_and_project_boundaries(self):
        self.seed()
        (self.folder/self.jobs[0]["maps"]["baseColor"]).write_bytes(b"altered")
        self.assertEqual(self.split(self.jobs)[1],self.jobs[:1])
        self.projects="C:/scenes/different.max"
        self.assertEqual(self.split(self.jobs)[1],self.jobs)
        self.projects=""
        self.assertEqual(self.split(self.jobs)[1],self.jobs)

    def test_no_cache_on_failed_export_or_scene_dependent_inputs(self):
        self.seed(commit=False)
        self.assertFalse(list(self.folder.parent.glob("index-*.json")))
        self.nodes[0].material.fields["diffuse"].kind="VRayDirt"
        cache,missing=self.split(self.jobs)
        self.assertEqual(missing,self.jobs)
        self.assertNotIn(self.table,cache.pending)

    def test_bitmap_contents_checked_only_with_permission(self):
        path=self.root/"image.png"
        path.write_bytes(b"first")
        self.nodes[0].material.fields["diffuse"]=Obj(kind="Bitmaptexture",fields=dict(filename=str(path)))
        cache,_=self.split(self.jobs)
        self.assertNotIn(self.table,cache.pending)
        a,_=self.split(self.jobs,allow_files=True)
        path.write_bytes(b"second")
        b,_=self.split(self.jobs,allow_files=True)
        self.assertNotEqual(a.pending[self.table],b.pending[self.table])

    @unittest.skipUnless(shutil.which("node") and (ROOT/"node_modules"/"sharp").is_dir(),"Install processor dependencies")
    def test_moved_table_rebinds_real_png_through_processor_without_rendering(self):
        table_maps(self.folder,self.src)
        shutil.copyfile(self.folder/"marble.png",self.folder/self.jobs[0]["maps"]["baseColor"])
        first=self.seed(jobs=self.jobs[:1])
        original=self.root/"source.glb"
        dest,_=process_export(self.rt,ROOT,original,False,False,False,None,surface=first)
        cache,_=self.split()
        repeat,_=process_export(self.rt,ROOT,self.src,False,False,False,None,surface=cache.assemble(self.src))
        self.assertEqual(digest(dest),digest(repeat))
        self.src=self.root/"moved"/"source.glb"
        self.src.parent.mkdir()
        shutil.copyfile(original,self.src)
        def move(doc):
            n=next(n for n in doc["nodes"] if n["name"]==self.table)
            n["translation"][0]+=4
        move_or_edit(self.src,move)
        moved,_=self.split()
        output,report=process_export(self.rt,ROOT,self.src,False,False,False,None,surface=moved.assemble(self.src),quest=True)
        self.assertNotEqual(digest(output),digest(dest))
        self.assertTrue(report["gpu"]["quest"])
        self.assertEqual(report["surfaceBakes"][0]["node"],self.table)
        self.assertEqual(moved.report()["rendered"],0)
