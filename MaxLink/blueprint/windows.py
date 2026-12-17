"""Measure rotated window members and their bearings for the frozen base GLB."""
import json
import math
from pathlib import Path
import re
import struct
import sys


def survey(folder):
    nodes = {n['handle']: n for n in json.loads((folder/'nodes.json').read_text(encoding='utf8'))}
    groups = {}
    with (folder/'capture.bin').open('rb') as f:
        for record in json.loads((folder/'capture.json').read_text(encoding='utf8')):
            n = nodes[record['handle']]
            if not re.fullmatch(r'BP_F1_win_(17|18|2[0-7]|30)_[a-z]+', n['name']):
                continue
            # Two kitchen sashes are already covered by corner.json. Only
            # measure vertical rectangular extrusions, never copy mesh data.
            if record['nv'] != 8:
                raise ValueError(n['name'])
            f.seek(record['offset'])
            xy = sorted({(x, y) for x, y, z in struct.iter_unpack('<fff', f.read(96))})
            if len(xy) != 4:
                raise ValueError('Non-rectangular member')
            x, y = xy[0]
            sides = sorted((math.hypot(u-x, v-y), math.atan2(v-y, u-x)) for u, v in xy[1:])
            (d, a), (w, b), (diag, _) = sides
            if abs(math.cos(a-b)) > .001 or abs(math.hypot(w, d) - diag) > .001:
                raise ValueError('Check window axes')
            angle = math.degrees(b)
            if abs(angle) > 45:
                angle -= math.copysign(90, angle)
                w, d = d, w
            material = n['material'].lower()
            key = ('glass' if 'glass' in material else 'siding' if 'clapboard' in material
                   else 'plaster' if 'wall paint' in material else 'trim')
            bounds = [round(v, 3) for v in n['lo']+n['hi']]
            groups.setdefault(key, []).append(bounds + [round(w, 4), round(d, 4), round(angle, 5)])
    if sum(map(len, groups.values())) != 11*19:
        raise ValueError('Check the Blueprint window schedule')
    return groups


if __name__ == '__main__':
    data = survey(Path(sys.argv[1]))
    Path(sys.argv[2]).write_text(json.dumps(data).replace('], [', '],\n  [')+'\n', encoding='utf8', newline='\n')
