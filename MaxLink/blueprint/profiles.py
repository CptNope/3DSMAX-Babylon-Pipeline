"""Extract only reviewed numerical channels for Blueprint, without exporting maps."""
import json
import sys
from pathlib import Path

# Public finish -> unique source, in the private profile. Never write source
# names, bitmap metadata or the rest of the project to the public data file.
MATCH = {
    "Painted casings": "BP trim", "Lime plaster": "BP wall paint",
    "Clapboard": "BP clapboard", "Ceilings": "BP ceiling", "Millwork": "BP cabinet paint",
    "Painted pickets": "BP door paint", "Stained fir": "CL door stained fir",
    "wooden_floor_02": "AR wooden_floor_02", "Window glass": "Alpine | insulated glass",
    "Shower screen": "Alpine | insulated glass", "Stainless": "BP stainless",
    "Polished nickel": "BP brushed nickel", "Warm quartz": "BP counter white matte",
    "marble_01": "BP counter white matte", "Fireclay": "BP fireclay white",
    "Porcelain": "BP hex tile white", "Pearl grout": "BP tile grout", "Earth": "BP mulch",
    "Cast iron": "BP iron", "Soapstone": "BP slate", "Slate": "BP slate",
    "Broom finish concrete": "BP concrete", "Maple boards": "Tabletop_mtl #0",
    "Dark walnut": "Table Coffee 38-13 material #1", "Honey oak rocker": "AI Rocker",
    "Cast iron stove": "AI woodstove cast iron", "Willow and split logs": "AI Logbasket",
    "Enamel roll top": "AI claw-foot tub", "Bronze sconce": "BP oil rubbed bronze",
    "Azure SUV": "Carpaint_mtl #0",
}
VIEWS = ("Ext_SE", "Ext_Porch", "In_Living", "In_KitchenDining", "In_Family", "In_Stair",
         "In_MainBed", "In_SinkNook", "Ext_NE", "Ext_AerialDay", "Ext_Front", "In_MainBath", "In_Bed2")


def extract(source):
    materials = json.loads((source / 'materials.json').read_text(encoding='utf8'))
    cameras = json.loads((source / 'live.json').read_text(encoding='utf8'))['cameras']
    profiles = []
    for name, key in MATCH.items():
        row, = (m for m in materials if m['name'] == key)
        if row.get('skip'):
            raise ValueError('Manual review required for ' + name)
        profile = {'name': name}
        for field in ('linearRGB', 'glossiness', 'metalness', 'useRoughness', 'ior', 'specular'):
            if field in row:
                profile[field] = row[field]
        if 'glass' in row:
            profile['glass'] = {k: row['glass'][k] for k in ('transmission', 'tint', 'roughness')}
        if 'coat' in row:
            profile['coat'] = {k: row['coat'][k] for k in ('amount', 'roughness')}
        profiles.append(profile)
    views = []
    for key in VIEWS:
        cam, = (v for v in cameras if v['name'] == 'BP_Hero_' + key)
        x, y, z = cam['position']
        u, v, w = cam['forward']
        views.append(dict(eye=[x*.0254, z*.0254, -y*.0254], forward=[u, w, -v], horizontal=cam['fov']))
    return dict(materials=profiles, cameras=views)


if __name__ == '__main__':
    data = json.dumps(extract(Path(sys.argv[1])), allow_nan=False)
    Path(sys.argv[2]).write_text(data.replace('}, {', '},\n {')+'\n', encoding='utf8', newline='\n')
