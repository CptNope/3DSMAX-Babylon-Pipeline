from pathlib import Path
from types import SimpleNamespace as Obj
import tempfile
import unittest

from max.production import profile, process_export
from max.material_review import glb_header
from sample_finishes import finishes
import example
import json
import shutil


def color(*rgb):
    return Obj(r=rgb[0],g=rgb[1],b=rgb[2])


class Profiles(unittest.TestCase):
    def setUp(self):
        work=tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.folder=Path(work.name)
        self.rt=Obj(classOf=lambda m:m.kind,getHandleByAnim=id,getNumSubMtls=lambda m:0,
                    getNumSubTexmaps=lambda m:len(m.maps),getSubTexmap=lambda m,i:m.maps[i-1])
        self.mat=Obj(kind="VRayMtl",name="Cabinet",diffuse=color(60,40,18),reflection_metalness=.4,
                     brdf_useRoughness=False,reflection_glossiness=.81,refraction=color(0,0,0),
                     reflection=color(127,92,70),reflection_lockIOR=True,refraction_ior=1.54,
                     coat_amount=.45,coat_glossiness=.75,selfIllumination=color(255,255,240),
                     selfIllumination_multiplier=2,maps=[])

    def read(self,stage=True):
        return profile(self.rt,[Obj(material=self.mat)],self.folder if stage else None)[0]

    def connect(self):
        path=self.folder/"client finish.png"
        path.write_bytes(b"fixture")
        tex=Obj(kind="BitmapTexture",fileName=str(path),coords=Obj(mapChannel=1,U_Tiling=3))
        self.mat.texmap_diffuse=tex
        self.mat.texmap_diffuse_multiplier=100
        self.mat.maps=[tex]
        return tex

    @unittest.skipUnless(shutil.which("node") and (Path(__file__).resolve().parents[1]/"node_modules"/"sharp").is_dir(),
                         "Install Node processing dependencies to test the adapter handoff")
    def test_end_to_end_staging(self):
        root=Path(__file__).resolve().parents[1]
        src=self.folder/"House.glb"
        example.make(src)
        original=src.read_bytes()
        finishes(self.folder)
        tex=self.connect()
        tex.fileName=str(self.folder/"oak.png")
        self.mat.texmap_coat_glossiness=tex
        self.mat.texmap_coat_glossiness_multiplier=100
        self.mat.texmap_reflection=tex
        self.mat.texmap_reflection_multiplier=100
        self.mat.name="oak"
        self.mat.reflection_metalness=0
        self.rt.selection=[Obj(material=self.mat)]
        dest,stats=process_export(self.rt,root,src,True,True,False,None,recover=True)
        self.assertEqual(stats["converted"],1)
        self.assertEqual(stats["mapsAdded"],3)
        self.assertEqual(stats["warnings"],[])
        self.assertEqual(src.read_bytes(),original)
        self.assertNotIn(str(self.folder),json.dumps(stats))
        doc=glb_header(dest)
        self.assertFalse(any("uri" in image for image in doc["images"]))
        mat=next(m for m in doc["materials"] if m["name"]=="oak")
        self.assertEqual(mat["extensions"]["KHR_materials_clearcoat"]["clearcoatFactor"],.45)
        self.assertIn("clearcoatRoughnessTexture",mat["extensions"]["KHR_materials_clearcoat"])
        self.assertIn("specularColorTexture",mat["extensions"]["KHR_materials_specular"])
        self.assertIn("baseColorTexture",mat["pbrMetallicRoughness"])

    def test_layer_bitmaps_and_channel_guardrails(self):
        tex=self.connect()
        for slot in ("reflection","coat_amount","coat_glossiness"):
            setattr(self.mat,"texmap_"+slot,tex)
            setattr(self.mat,"texmap_"+slot+"_multiplier",100)
        self.mat.coat_amount=0
        self.assertFalse(self.read(False).get("maps"))
        row=self.read()
        self.assertEqual(row["coat"]["amount"],0)
        self.assertEqual(set(row["maps"]),{"baseColor","specularColor","coatAmount","coatGlossiness"})
        self.assertEqual(len({entry["file"] for entry in row["maps"].values()}),1)
        self.mat.texmap_coat_amount_multiplier=50
        self.mat.reflection_fresnel=False
        blocked=self.read(False)["blocked"]
        self.assertIn("coat",blocked)
        self.assertIn("non-Fresnel",blocked["specularColor"])
        self.mat.texmap_coat_bump=tex
        self.assertIn("coat_bump",self.read(False)["skip"])

    def test_catalog_hint_requires_recovery_and_omits_private_identifiers(self):
        tex=self.connect()
        path=self.folder/"Private-Project-480_SmokedOak_diffuse.png"
        path.write_bytes(b"fixture")
        tex.fileName=str(path)
        self.assertNotIn("catalogHint",self.read(False))
        row=self.read()
        self.assertEqual(row["catalogHint"],"smoked oak")
        self.assertNotIn("Private",json.dumps(row))
        self.assertNotIn(str(self.folder),json.dumps(row))

    @unittest.skipUnless(shutil.which("node") and (Path(__file__).resolve().parents[1]/"node_modules"/"sharp").is_dir(),
                         "Install Node processing dependencies to test the catalog handoff")
    def test_catalog_export_with_max_profile(self):
        root=Path(__file__).resolve().parents[1]
        source=self.folder/"sample.glb"
        example.make(source)
        self.mat.name="oak"
        self.mat.reflection_metalness=0
        self.mat.diffuse=color(90,53,26)
        self.mat.selfIllumination=color(0,0,0)
        self.rt.objects=[Obj(material=self.mat)]
        dest,stats=process_export(self.rt,root,source,False,True,False,None,catalog=True)
        match=stats["materials"][0]["catalog"]
        self.assertEqual(match["label"],"Natural oak")
        self.assertTrue(match["embedded"])
        doc=glb_header(dest)
        mat=next(m for m in doc["materials"] if m["name"]=="oak")
        self.assertIn("baseColorTexture",mat["pbrMetallicRoughness"])
        self.assertIn("normalTexture",mat)
        self.assertNotIn(str(self.folder),json.dumps(stats))

    def test_material_properties(self):
        row=self.read()
        self.assertEqual(row["metalness"],.4)
        self.assertEqual(row["coat"],dict(amount=.45,roughness=.25))
        self.assertEqual(row["specular"][0],127/255)
        self.assertEqual(row["ior"],1.54)
        self.assertEqual(row["intensity"],2)

    def test_uniform_sheen_and_shared_map(self):
        self.mat.reflection_metalness=0
        self.mat.sheen_color=color(255,102,51)
        self.mat.sheen_amount=.5
        self.mat.sheen_glossiness=.25
        self.assertEqual(self.read()["sheen"],dict(color=[.5,.2,.1],roughness=.75))
        self.mat.sheen_roughness=.35
        self.assertEqual(self.read()["sheen"]["roughness"],.35)
        self.mat.texmap_sheen_amount=self.connect()
        self.assertIn("sheen_amount",self.read()["skip"])

    def test_fabric_bitmap_amount_and_mixed_modes(self):
        tex=self.connect()
        self.mat.reflection_metalness=0
        self.mat.sheen_color=color(0,0,0)
        self.mat.sheen_amount=.42
        self.mat.sheen_glossiness=.25
        self.mat.texmap_sheen_color=tex
        self.mat.texmap_sheen_color_multiplier=100
        self.mat.texmap_sheen_glossiness=tex
        self.mat.texmap_sheen_glossiness_multiplier=100
        self.assertIn("sheen",self.read(False)["blocked"])
        row=self.read()
        self.assertEqual(row["sheen"]["color"],[.42]*3)
        self.assertEqual(row["maps"]["sheenColor"],row["maps"]["sheenGlossiness"])
        self.mat.texmap_sheen_roughness=tex
        self.mat.texmap_sheen_roughness_multiplier=100
        # Each real export stages its maps in a fresh private directory.
        self.folder=self.folder/"second"
        self.folder.mkdir()
        self.assertIn("choose sheen",self.read()["blocked"]["sheen"])

    def test_thin_vs_volume(self):
        self.mat.refraction=color(100,170,200)
        self.mat.refraction_glossiness=.6
        self.assertIn("skip",self.read())
        self.mat.reflection_metalness=0
        glass=self.read()["glass"]
        self.assertEqual(glass["roughness"],.4)
        self.assertEqual(glass["tint"][0],.5)
        self.mat.refraction_fogColor=color(120,144,160)
        self.assertIn("skip",self.read())

    def test_maps_are_opt_in_and_aliases_stay_private(self):
        tex=self.connect()
        self.assertIn("baseColor",self.read(False)["blocked"])
        self.assertFalse(list(self.folder.glob("map-*")))
        tex.kind="VRayBitmap"
        tex.HDRIMapName=tex.fileName
        self.mat.texmap_reflectionGlossiness=tex
        self.mat.texmap_reflectionGlossiness_multiplier=100
        row=self.read()
        self.assertEqual(row["maps"]["glossiness"],row["maps"]["baseColor"])
        self.assertEqual(row["maps"]["baseColor"]["tile"],[3,1])
        self.assertEqual(len(list(self.folder.glob("map-*"))),1)
        self.assertNotIn("client finish",str(row))

    def test_fractional_repeat_and_flipped_vertical_offset(self):
        tex=self.connect()
        tex.coords.U_Tiling=.75
        tex.coords.V_Tiling=1.5
        tex.coords.U_Offset=.125
        tex.coords.V_Offset=-.25
        entry=self.read()["maps"]["baseColor"]
        self.assertEqual(entry["tile"],[.75,1.5])
        self.assertEqual(entry["offset"],[.125,-.25])
        tex.coords.U_Tiling=-1
        self.assertIn("baseColor",self.read()["blocked"])

    def test_tangent_normal_and_shared_unsupported_map(self):
        tex=self.connect()
        normal=Obj(kind="Normal_Bump",normal_map=tex,method=0,mult_spin=.6)
        self.mat.texmap_bump=normal
        self.mat.texmap_bump_multiplier=50
        self.mat.maps.append(normal)
        row=self.read()
        self.assertEqual(row["maps"]["normal"]["scale"],.3)
        self.assertTrue(row["maps"]["normal"]["flipY"])
        self.assertEqual(row["maps"]["normal"]["file"],row["maps"]["baseColor"]["file"])
        self.mat.texmap_opacity=tex
        self.assertIn("opacity",self.read()["skip"])

    def test_unknown_procedural_and_uv_handling(self):
        tex=self.connect()
        tex.kind="Noise"
        self.assertIn("bake",self.read()["blocked"]["baseColor"])
        tex.kind="BitmapTexture"
        tex.coords.W_Angle=45
        self.assertIn("baseColor",self.read()["blocked"])
        self.mat.texmap_diffuse_on=False
        self.assertNotIn("blocked",self.read())
        self.mat.maps.append(Obj(kind="VRayDirt"))
        self.assertIn("skip",self.read())
        self.assertFalse(list(self.folder.glob("map-*")))
