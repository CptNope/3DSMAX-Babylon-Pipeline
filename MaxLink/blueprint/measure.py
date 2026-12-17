"""Reduce the local Blueprint capture to a construction schedule. Never publish the inputs."""
from pathlib import Path
import json, re, struct, sys
from collections import Counter, defaultdict


def section(points, triangles):
    """Measure the perimeter of an extrusion, discarding source triangles and seams."""
    for axis in (2, 0, 1):
        levels = sorted(set(p[axis] for p in points))
        if len(levels) != 2:
            continue
        def xy(p):
            return (p[(axis+1)%3], p[(axis+2)%3])
        if len({xy(p) for p in points}) * 2 != len(set(points)):
            continue
        edges = Counter()
        for tri in triangles:
            if all(points[i][axis] == levels[0] for i in tri):
                for i,j in zip(tri,tri[1:]+tri[:1]):
                    edges[tuple(sorted([xy(points[i]),xy(points[j])]))]+=1
        neighbors = defaultdict(list)
        for (a,b),n in edges.items():
            if n == 1 and a != b:
                neighbors[a].append(b)
                neighbors[b].append(a)
        if not neighbors or any(len(v)!=2 for v in neighbors.values()):
            continue
        rings=[]
        while neighbors:
            start=next(iter(neighbors))
            ring=[start]
            while ring[-1] in neighbors:
                links=neighbors.pop(ring[-1])
                ring.append(links[1] if len(ring)>1 and links[0]==ring[-2] else links[0])
            if ring[-1]!=start or len(ring)<4:
                return None
            rings.append(ring[:-1])
        return [axis,levels,rings]


def measure(folder):
    nodes={r['handle']:r for r in json.loads((folder/'nodes.json').read_text())}
    items=json.loads((folder/'capture.json').read_text())
    result=[]
    with (folder/'capture.bin').open('rb') as f:
        for item in items:
            row=nodes[item['handle']]
            name=row['name']
            if not name.startswith(('BP_','CL_FD_','FUR_')):
                continue
            bounds=[round(float(x),3) for x in row['lo']+row['hi']]
            if name.startswith('FUR_'):
                # Placement only. Never read the object, its maps or its material.
                result.append([name,bounds,None,None])
                continue
            profile=None
            if (item['nv']<=160 and
                re.search('Wall|Ceil|Floor|Gable|Roof|Deck|Foundation|Spandrel|Siding|Trim|Fascia|Carriage|Stringer|Rake|_Body|_Tread|_Rim|Brace|Beam|_Base_|_Crown_|_Guard_|_Handrail|RidgeCap|_x_|Wains|BrickField|Slate|ArchBed|Voussoir',name)):
                f.seek(item['offset'])
                points=[tuple(round(x,3) for x in p) for p in struct.iter_unpack('<fff', f.read(12*item['nv']))]
                if len(set(points))>8 or any(len({p[i] for p in points})>2 for i in range(3)):
                    profile=section(points,list(struct.iter_unpack('<III',f.read(12*item['nf']))))
            result.append([name,bounds,row['material'],profile])
    return result


if __name__=='__main__':
    src,output=map(Path,sys.argv[1:])
    output.write_text(json.dumps(measure(src)),encoding='utf8')
