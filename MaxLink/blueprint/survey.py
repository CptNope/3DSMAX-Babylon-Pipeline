"""Render Blueprint's review set with one Blender process at a time."""
import argparse
import json
from pathlib import Path
import re
import subprocess


def survey(model):
    views = model['review']['views']
    if (model.get('showcase') != 'blueprint' or len(views) != 13
            or len(model['translation']['cameras']) != len(views)):
        raise ValueError('Expected a Blueprint tour with 13 paired cameras')
    dusk = {'Garden approach', 'Covered porch', 'Rear elevation', 'Front elevation'}
    names = {v['name'] for v in views}
    if len(names) != 13 or not dusk.union({'Site overview'}).issubset(names):
        raise ValueError('Unrecognized Blueprint camera list')
    for i, view in enumerate(views):
        name = view['name']
        iso = 200 if view['mode'] == 'orbit' else 260
        stem = re.sub('[^a-z0-9]+', '-', name.lower()).strip('-')
        yield i, stem, iso, name in dusk
    yield next(i for i, v in enumerate(views) if v['name'] == 'Site overview'), 'site-overview-dusk', 200, True


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('tour', type=Path)
    parser.add_argument('output', type=Path, help='Directory for the 14 PNGs')
    parser.add_argument('--blender', default='blender')
    parser.add_argument('--gpu', action='store_true')
    parser.add_argument('--architectural', action='store_true')
    parser.add_argument('--site-only', action='store_true')
    args = parser.parse_args()
    shots = list(survey(json.loads((args.tour / 'model.json').read_bytes())))
    paths = [args.output / f'{n:02d}-{s[1]}.png' for n, s in enumerate(shots, 1)]
    if any(p.exists() for p in paths):
        parser.error('Choose a fresh directory to avoid overwriting earlier frames')
    args.output.mkdir(parents=True, exist_ok=True)
    common = [args.blender, '--background', '--factory-startup', '--threads', '5',
              '--python-exit-code', '1', '--python', str(Path(__file__).with_name('still.py')),
              '--', str(args.tour)]
    flags = [flag for flag, enabled in (('--gpu', args.gpu), ('--site-only', args.site_only),
             ('--architectural', args.architectural)) if enabled]
    for (i, _, iso, evening), output in zip(shots, paths):
        print(f'Rendering {output.name}', flush=True)
        cmd = common + [str(output), '--view', str(i), '--iso', str(iso),
                        '--width', '1600', '--samples', '48'] + flags
        subprocess.run(cmd + (['--evening'] if evening else []), check=True)
        if not output.is_file():
            raise RuntimeError(f'Blender exited without writing {output}')


if __name__ == '__main__':
    main()
