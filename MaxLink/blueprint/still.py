"""Render a local Blueprint still with Blender Cycles. See README for command."""
import argparse
import hashlib
import json
from math import radians, log2
from pathlib import Path
import sys

import bpy
from mathutils import Vector

parser = argparse.ArgumentParser()
parser.add_argument('tour', type=Path)
parser.add_argument('output', type=Path)
parser.add_argument('--view', type=int, default=2, choices=range(13))
parser.add_argument('--evening', action='store_true')
parser.add_argument('--gpu', action='store_true', help='Use an available OptiX device, otherwise keep CPU rendering')
parser.add_argument('--width', type=int, default=1920)
parser.add_argument('--samples', type=int, default=64)
parser.add_argument('--architectural', action='store_true', help='Render at least 3840 px wide with 128 samples')
parser.add_argument('--aperture', type=float, default=4)
parser.add_argument('--shutter', type=float, default=60, help='Reciprocal seconds')
parser.add_argument('--iso', type=float, default=200)
args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
if not 320 <= args.width <= 7680 or not 1 <= args.samples <= 2048:
    parser.error('Use 320–7680 px and 1–2048 samples')
if args.architectural:
    args.width = max(3840, args.width)
    args.samples = max(128, args.samples)
if not (1 <= args.aperture <= 32 and 1 <= args.shutter <= 8000 and 25 <= args.iso <= 12800):
    parser.error('Check aperture, shutter and ISO')
if args.output.suffix.lower() != '.png' or args.output.exists():
    parser.error('Provide a new PNG path')
model = json.loads((args.tour / 'model.json').read_bytes())
src = args.tour / 'scene.glb'
if model.get('showcase') != 'blueprint' or hashlib.sha256(src.read_bytes()).hexdigest() != model['hash']:
    parser.error('Use a matching Blueprint export')
view = model['translation']['cameras'][args.view]
exterior = model['review']['views'][args.view]['mode'] == 'orbit'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(src.resolve()), merge_vertices=False)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
if args.gpu:
    devices = bpy.context.preferences.addons['cycles'].preferences
    try:
        devices.compute_device_type = 'OPTIX'
        devices.refresh_devices()
        if any(d.type == 'OPTIX' for d in devices.devices):
            for d in devices.devices:
                d.use = d.type == 'OPTIX'
            scene.cycles.device = 'GPU'
    except (TypeError, RuntimeError) as error:
        print('OptiX unavailable', error)
    print('Cycles device', scene.cycles.device)
scene.cycles.samples = args.samples
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 10
scene.cycles.diffuse_bounces = 6
scene.cycles.transparent_max_bounces = 24
scene.cycles.sample_clamp_indirect = 10
scene.render.resolution_percentage = 100
scene.render.resolution_x = args.width
scene.render.resolution_y = round(args.width / 1.6)
scene.render.image_settings.file_format = 'PNG'
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.view_settings.exposure = (-.3 if exterior else 1.4) + (.4 if args.evening else 0)
ev100 = log2(args.aperture**2 * args.shutter * 100 / args.iso)
scene.view_settings.exposure += log2(480) - ev100
# Two casing strips can share an exact face at a joint. Cycles treats the
# second hit as self-shadow. Raise only overlapping planar islands on the
# temporary render copy. The GLB and its lightmap coordinates stay intact.
def separate_trim(mesh):
    groups = {}
    pending = set()
    for face in mesh.polygons:
        axis = max(range(3), key=lambda k: abs(face.normal[k]))
        if abs(face.normal[axis]) < .999999:
            continue
        coords = [mesh.vertices[i].co for i in face.vertices]
        level = round(coords[0][axis], 5)
        key = (axis, level, 1 if face.normal[axis] > 0 else -1)
        spans = [(min(v[k] for v in coords), max(v[k] for v in coords)) for k in range(3) if k != axis]
        group = groups.setdefault(key, [])
        for bounds, indices in group:
            if any(i in indices for i in face.vertices):
                continue
            if all(min(b, d) - max(a, c) > .00001 for (a, b), (c, d) in zip(spans, bounds)):
                pending.update((i, axis, key[2]) for i in face.vertices)
                break
        group.append((spans, set(face.vertices)))
    for i, axis, sign in pending:
        mesh.vertices[i].co[axis] += sign * .00015
    mesh.update()

for item in scene.objects:
    if item.type == 'MESH' and item.name in ('Joinery trim', 'Joinery cab'):
        separate_trim(item.data)

# The GLB contains the browser's material adaptations. The ambient lightmaps
# are deliberately excluded here. Cycles traces direct and indirect light.
for m in bpy.data.materials:
    if not m.use_nodes:
        continue
    bsdf = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not bsdf:
        continue
    if m.name == 'Persian wool':
        base = bsdf.inputs['Base Color']
        for link in list(base.links):
            m.node_tree.links.remove(link)
        base.default_value = (.16, .11, .068, 1)
        bsdf.inputs['Sheen Weight'].default_value = .18
    if m.name in ('Window glass', 'Shower screen'):
        bsdf.inputs['Alpha'].default_value = .055 if m.name == 'Window glass' else .12
    if m.name in ('Bronze sconce', 'Schoolhouse opal', 'Veranda opal', 'Joinery 24'):
        bsdf.inputs['Emission Strength'].default_value = 9 if args.evening else 3
    if m.name in ('Ivory canvas','Linen cushions','Stonewashed flax','Oatmeal wool'):
        factor = (.96,.79,.55,1) if m.name in ('Ivory canvas','Linen cushions') else (.52,.41,.3,1)
        # Linen is shared with the blue guest-room fabric in the real-time model.
        base = bsdf.inputs['Base Color']
        if base.is_linked:
            tree = m.node_tree
            texture = base.links[0].from_socket
            mix = tree.nodes.new('ShaderNodeMixRGB')
            mix.blend_type = 'MULTIPLY'
            mix.inputs[0].default_value = 1
            mix.inputs[2].default_value = (2.8*factor[0],1.95*factor[1],1.44*factor[2],1)
            tree.links.new(texture, mix.inputs[1])
            tree.links.new(mix.outputs[0], base)
        bsdf.inputs['Sheen Weight'].default_value = .16

def light(name, kind, position, color, watts, size):
    lamp = bpy.data.lights.new(name, kind)
    lamp.color = color
    lamp.energy = watts
    ob = bpy.data.objects.new(name, lamp)
    scene.collection.objects.link(ob)
    ob.location = position
    if kind == 'SUN':
        lamp.angle = size
        ob.rotation_euler = Vector((.9,.65,-1)).to_track_quat('-Z','Y').to_euler()
    else:
        lamp.shape = 'DISK'
        lamp.size = 2 * size

scene.world = bpy.data.worlds.new('Sky')
scene.world.use_nodes = True
world = scene.world.node_tree
bg = world.nodes.get('Background')
sky = world.nodes.new('ShaderNodeTexSky')
sky.sky_type = 'NISHITA'
sky.sun_disc = False
sky.sun_elevation = radians(2 if args.evening else 31)
sky.sun_rotation = radians(228)
world.links.new(sky.outputs['Color'], bg.inputs['Color'])
bg.inputs['Strength'].default_value = .14 if args.evening else .34
if not args.evening:
    light('Sun', 'SUN', (0,0,14), (1,.85,.69), 3.1, .07)
for xyz, power, radius in json.loads(Path(__file__).with_name('fixtures.json').read_bytes()):
    light('Fixture','AREA',xyz,(1,.56,.29),power*(1.15 if args.evening else .41),radius)

def convert(values):
    x,y,z = values
    return Vector((x,-z,y))

cam = bpy.data.cameras.new('Blueprint')
camera = bpy.data.objects.new('Survey camera', cam)
scene.collection.objects.link(camera)
camera.location = convert(view['eye'])
camera.rotation_euler = convert(view['forward']).to_track_quat('-Z','Y').to_euler()
cam.sensor_fit = 'HORIZONTAL'
cam.angle = radians(view['horizontal'])
cam.clip_start = .025
scene.camera = camera
scene.render.filepath = str(args.output.resolve())
bpy.ops.render.render(write_still=True)
