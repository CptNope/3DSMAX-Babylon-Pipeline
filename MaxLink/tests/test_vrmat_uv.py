import json
import struct
import tempfile
import unittest
from pathlib import Path

from vrmat_uv import EXT, apply_mapping, read_mapping, restore


def fixture(u=24, v=8, x=-1.5, y=.25, skew=0):
    vectors = "".join(f"<vector><x>{a}</x><y>{b}</y><z>{c}</z></vector>"
                      for a,b,c in ((u,skew,0),(0,v,0),(0,0,1),(x,y,0)))
    return f"""<vrmat>
      <Asset type="UVW" url="/other"/>
      <Asset type="texture" url="/linen"><plugin><vrayplugin><parameters>
        <parameter name="uvwgen"><value>/chosen</value></parameter>
      </parameters></vrayplugin></plugin></Asset>
      <Asset type="UVW" url="/chosen"><plugin><vrayplugin name="UVWGenChannel"><parameters>
        <parameter name="uvw_channel"><value>1</value></parameter>
        <parameter name="uvw_transform"><value>{vectors}</value></parameter>
      </parameters></vrayplugin></plugin></Asset>
    </vrmat>"""


def scene():
    return dict(materials=[dict(name=n,pbrMetallicRoughness=dict(baseColorTexture=dict(index=0)))
                           for n in ["Linen","Trim"]],
                meshes=[dict(primitives=[dict(material=i,attributes=dict(TEXCOORD_0=1)) for i in range(2)])],
                textures=[dict(source=0)])


class Mapping(unittest.TestCase):
    def test_shared_image_only_selected_slot_changes(self):
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)
            xml=path/"fabric.vrmat"
            xml.write_text(fixture())
            src=path/"in.glb"
            out=path/"out.glb"
            header=json.dumps(scene()).encode()
            header+=b" "*(-len(header)%4)
            binary=struct.pack("<I4s",4,b"BIN\0")+b"test"
            original=struct.pack("<4sIII4s",b"glTF",2,20+len(header)+len(binary),len(header),b"JSON")+header+binary
            src.write_bytes(original)
            restore(src,out,xml,"/linen","Linen")
            self.assertEqual(src.read_bytes(),original)
            result=out.read_bytes()
            size,count=struct.unpack_from("<II",result,8)
            self.assertEqual(size,len(result))
            self.assertEqual(result[20+count:],binary)
            gltf=json.loads(result[20:20+count])
            first,other=gltf["materials"]
            self.assertEqual(first["pbrMetallicRoughness"]["baseColorTexture"]["extensions"][EXT],
                             {"scale":[24,8],"offset":[-1.5,-7.25]})
            self.assertEqual(other,scene()["materials"][1])
            self.assertEqual(gltf["extensionsUsed"],[EXT])
            with self.assertRaises(FileExistsError):restore(src,out,xml,"/linen","Linen")
            with self.assertRaises(ValueError):apply_mapping(gltf,"Linen",{})
            xml.write_text(fixture(skew=.1))
            with self.assertRaises(ValueError):read_mapping(xml,"/linen")

    def test_ambiguous_wrapping_and_uv(self):
        for mode in ("clamp","duplicate","no_uv"):
            doc=scene()
            if mode=="clamp":
                doc["textures"][0]["sampler"]=0
                doc["samplers"]=[{"wrapS":33071}]
            if mode=="duplicate":doc["materials"][1]["name"]="Linen"
            if mode=="no_uv":doc["meshes"][0]["primitives"][0]["attributes"]={}
            with self.assertRaises(ValueError):apply_mapping(doc,"Linen",{})
