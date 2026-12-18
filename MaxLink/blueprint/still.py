"""Render a local Blueprint still with Blender Cycles. See README for command."""
import argparse
import hashlib
import json
from math import radians, log2, sin, cos, tan, hypot, tau
from random import Random
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector

parser = argparse.ArgumentParser()
parser.add_argument('tour', type=Path)
parser.add_argument('output', type=Path)
parser.add_argument('--view', type=int, default=2, choices=range(13))
parser.add_argument('--evening', action='store_true')
parser.add_argument('--perspective', action='store_true', help='Retain the uncorrected survey camera pitch')
parser.add_argument('--site-only', action='store_true', help='Omit the illustrative trees beyond the survey')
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
shot = model['review']['views'][args.view]
exterior = shot['mode'] == 'orbit'
aerial = shot['name'] == 'Site overview'
porch = shot['name'] == 'Covered porch'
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
# The porch is a walking camera under a roof, but meters as an outdoor view.
# Keep photographic adjustments in stops, independent of the user's EV100.
meter = -.30 if exterior or porch else 1.4
if args.evening:
    meter += .4
    if aerial:
        meter += .55
    if porch:
        meter -= .20
else:
    meter += {'Primary bedroom': 1.22, 'Guest bedroom': 1.02,
              'Living room': 1.12, 'Family room': .66, 'Kitchen and dining': .51,
              'Stair hall': .33, 'Primary bath': .32, 'Sink nook': -.13,
              'Site overview': -.10}.get(shot['name'], 0)
scene.view_settings.exposure = meter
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
    if item.type == 'MESH' and item.name == 'Joinery plaster':
        # The hall header stops at 43 inches. Extend only its four end
        # corners to the inside plaster plane, leaving the clear height alone.
        for vertex in item.data.vertices:
            x, y, z = vertex.co
            if (abs(x - 1.09220) < .0001 and 1.1302 <= y <= 1.1863
                    and 2.2859 <= z <= 2.7433):
                vertex.co.x = 1.11125
        item.data.update()

# The GLB contains the browser's material adaptations. The ambient lightmaps
# are deliberately excluded here. Cycles traces direct and indirect light.
# Preserve the woven base map. The importer has already multiplied in
# each glTF tint, so avoid applying a second brown tint to the bedding.
textiles = {
    'Ivory canvas': (2.688, 1.5405, .792, 1),
    'Linen cushions': (2.688, 1.5405, .792, 1),
    'Oatmeal wool': (2.56, 2.28, 1.99, 1),
    'Stonewashed flax': (2.36, 2.19, 1.91, 1),
    'Sage coverlet': (2.04, 1.56, 1.58, 1),
}
for m in bpy.data.materials:
    if not m.use_nodes:
        continue
    bsdf = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not bsdf:
        continue
    if m.name == 'Bound woven rug':
        # Keep the atlas weave but darken the over-bright fiber tint.
        base = bsdf.inputs['Base Color']
        if base.is_linked:
            tone = m.node_tree.nodes.new('ShaderNodeGamma')
            tone.inputs['Gamma'].default_value = 1.55
            m.node_tree.links.new(base.links[0].from_socket, tone.inputs['Color'])
            m.node_tree.links.new(tone.outputs[0], base)
        bsdf.inputs['Sheen Weight'].default_value = .12
    if m.name == 'Persian wool':
        base = bsdf.inputs['Base Color']
        for link in list(base.links):
            m.node_tree.links.remove(link)
        base.default_value = (.16, .11, .068, 1)
        bsdf.inputs['Sheen Weight'].default_value = .18
    if m.name in ('Window glass', 'Shower screen'):
        bsdf.inputs['Alpha'].default_value = .055 if m.name == 'Window glass' else .12
    if m.name == 'Reading opal':
        bsdf.inputs['Emission Strength'].default_value = 3.4 if args.evening else .87
    if m.name in ('Bronze sconce', 'Schoolhouse opal', 'Bell sconce', 'Carriage lantern'):
        bsdf.inputs['Emission Strength'].default_value = 9 if args.evening else 3
    if m.name in textiles:
        base = bsdf.inputs['Base Color']
        if base.is_linked:
            tree = m.node_tree
            texture = base.links[0].from_socket
            mix = tree.nodes.new('ShaderNodeMixRGB')
            mix.blend_type = 'MULTIPLY'
            mix.inputs[0].default_value = 1
            mix.inputs[2].default_value = textiles[m.name]
            tree.links.new(texture, mix.inputs[1])
            tree.links.new(mix.outputs[0], base)
        bsdf.inputs['Sheen Weight'].default_value = .16

def distant_grove():
    # Linked copies of paired orchard meshes hide the abrupt edge of the lawn.
    # Keep every tree in the survey intact. The backdrop can be omitted for site review.
    parts = {}
    for obj in scene.objects:
        if obj.type != 'MESH' or not obj.active_material:
            continue
        material = obj.active_material.name
        if material in ('Orchard leaves', 'Orchard bark'):
            parts.setdefault(tuple(obj.matrix_world.translation), {})[material] = obj
    trees = [pair for pair in parts.values() if len(pair) == 2]
    if not trees:
        return
    rng = Random(4592)
    for count, distance in ((52, 32), (64, 38)):
        for i in range(count):
            pair = rng.choice(trees)
            theta = tau * (i + rng.uniform(-.33,.33)) / count
            r = distance + rng.uniform(-1.3,1.3)
            shift = Matrix.Translation((r*cos(theta), r*sin(theta), -.765))
            spin = Matrix.Rotation(rng.uniform(0,tau), 4, 'Z')
            size = Matrix.Scale(rng.uniform(.9, 1.45), 4)
            for source in pair.values():
                duplicate = source.copy()
                duplicate.name = 'Distant grove'
                scene.collection.objects.link(duplicate)
                transform = source.matrix_world.copy()
                transform.translation = (0,0,0)
                duplicate.matrix_world = shift @ spin @ size @ transform

if not args.site_only:
    distant_grove()

def light(name, kind, position, color, watts, size):
    lamp = bpy.data.lights.new(name, kind)
    lamp.color = color
    lamp.energy = watts
    ob = bpy.data.objects.new(name, lamp)
    scene.collection.objects.link(ob)
    ob.location = position
    if kind == 'SUN':
        lamp.angle = size
        # Blender +Y is site north. Negate the vector to the sun for ray travel.
        ray = (-sin(azimuth)*cos(altitude), -cos(azimuth)*cos(altitude), -sin(altitude))
        ob.rotation_euler = Vector(ray).to_track_quat('-Z','Y').to_euler()
    else:
        lamp.shape = 'DISK'
        lamp.size = 2 * size

scene.world = bpy.data.worlds.new('Sky')
scene.world.use_nodes = True
world = scene.world.node_tree
bg = world.nodes.get('Background')
azimuth, altitude = radians(157.5), radians(40)
if args.evening:
    # A continuous sky used for illumination, reflections and the background.
    # A tilted height gradient warms the east-facing side of the house.
    coord = world.nodes.new('ShaderNodeTexCoord')
    height = world.nodes.new('ShaderNodeVectorMath')
    height.operation = 'DOT_PRODUCT'
    height.inputs[1].default_value = (-.14, .05, 1)
    world.links.new(coord.outputs['Generated'], height.inputs[0])
    ramp = world.nodes.new('ShaderNodeValToRGB')
    low, high = ramp.color_ramp.elements
    low.color = (1.25, .76, .69, 1)
    high.color = (.46, .52, .88, 1)
    ramp.color_ramp.elements.new(.38).color = (.98, .66, .77, 1)
    world.links.new(height.outputs['Value'], ramp.inputs['Fac'])
    world.links.new(ramp.outputs['Color'], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = .92
else:
    sky = world.nodes.new('ShaderNodeTexSky')
    sky.sky_type = 'NISHITA'
    sky.sun_disc = False
    sky.sun_elevation = altitude
    sky.sun_rotation = (-azimuth) % tau
    world.links.new(sky.outputs['Color'], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = .72
    light('Sun', 'SUN', (0,0,14), (1,.88,.75), 18, .011)

# The build fits disk heights to the generated shade geometry for both
# the interactive renderer and Cycles. Older tours have the raw schedule.
calibrated = 'fixtureHash' in model
fixture_path = args.tour / 'fixtures.json' if calibrated else Path(__file__).with_name('fixtures.json')
schedule = fixture_path.read_bytes()
if calibrated and hashlib.sha256(schedule).hexdigest() != model['fixtureHash']:
    parser.error('Fixture positions do not match this Blueprint build')
bells, sconces, lanterns = [], [], []
for obj in scene.objects:
    if obj.type != 'MESH' or not obj.active_material:
        continue
    if obj.active_material.name == 'Bronze sconce':
        sconces.append(obj.matrix_world.translation)
    if obj.active_material.name == 'Carriage lantern':
        lanterns.append(obj.matrix_world.translation)
    if obj.active_material.name == 'Bell sconce':
        bounds = [obj.matrix_world @ Vector(v) for v in obj.bound_box]
        bells.append((obj.matrix_world.translation, min(p.z for p in bounds)))
for xyz, power, radius in json.loads(schedule):
    bell = next((rim for center, rim in bells if (center - Vector(xyz)).length < .42), None)
    color = (1,.60,.34)
    if bell is not None:
        color = (1,.39,.11)
        if not calibrated:
            xyz[2], radius = bell - .03, .075
            power *= .70
    elif any((p - Vector(xyz)).length < .24 for p in lanterns):
        color = (1,.43,.15)
        if not calibrated:
            power *= .45
            radius = .085
    elif not calibrated and any((p - Vector(xyz)).length < .36 for p in sconces):
        power *= .33
        radius = .085
    light('Fixture','AREA',xyz,color,power*(1.15 if args.evening else .27),radius)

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
if not (args.perspective or aerial):
    # Keep the original center ray while making architectural verticals parallel.
    direction = convert(view['forward'])
    pitch_tangent = direction.z / hypot(direction.x, direction.y)
    direction.z = 0
    camera.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    cam.shift_y = pitch_tangent / (2 * tan(cam.angle / 2))
cam.clip_start = .025
scene.camera = camera
scene.render.filepath = str(args.output.resolve())
bpy.ops.render.render(write_still=True)
