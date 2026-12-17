# Diffuse lighting for static walkthroughs

This optional Blender Cycles workflow bakes a sky-lit diffuse pass with up to four diffuse bounces. It supports point lights at authored positions. The viewer multiplies its existing lighting by a bounded, colored approximation of this pass. Babylon still draws direct sun, shadows, material finishes and reflections. The switch in the header compares both versions at the current camera. Add `#baked=0` to a fresh link to start with the live version.

This is a visual review tool. The environment and material reflectance are estimates. Opaque materials supply diffuse colors, textured surfaces have a default brown reflectance unless overridden, and transparent meshes let light through. Areas behind closed doors, overlapping boards, thin geometry and unmodeled openings deserve a visual check. Moving furniture and streamed geometry do not change a baked shadow. Rebake after design or lighting changes.

## Prepare a snapshot

Use a disposable copy of a static website export containing `scene.glb`, `index.html` and `model.json`. Install the MaxLink Node dependencies and Blender 4.2. Run commands from the MaxLink folder. The CLI currently expects a single flat scene of indexed, opaque triangle meshes in world coordinates, one primitive per named node. Use uncompressed float positions with no transforms, skinning or instancing. Receivers need unique names, hard splits between non-coplanar faces, and an unused second UV channel. Other objects sharing a receiver material also need that channel free.

Create a JSON configuration beside the website folder. Use the exact node names to receive light, and material names for diffuse overrides and emitting shades. Coordinates below are Blender Z-up meters, equivalent to glTF `[x, -z, y]`. Values in `rgb` and `colors` are linear.

```json
{
  "source": "website/scene.glb",
  "output": "diffuse-01",
  "receivers": ["Plaster", "Floor_Living"],
  "size": 1024,
  "samples": 16,
  "pad": 4,
  "colors": {"White paint": [0.72, 0.71, 0.68]},
  "lights": [{"xyz": [1, 2, 2.4], "rgb": [1, 0.66, 0.39], "watts": 12, "size": 0.2}]
}
```

## Refresh or verify in one command

For a single static snapshot, point `source` at its `scene.glb` and run the following from MaxLink. The helper manages its own private output directory. It ignores the manual `output` path.

```powershell
python -B lightmaps/prepare.py settings.json
python -B lightmaps/prepare.py settings.json --check
```

The first command invokes Blender when needed, verifies the cached float image and UV data, stages the attachment, and updates the lighting files in the snapshot. It leaves the GLB intact. If Blender is outside PATH, pass `--blender` followed by the executable path. Use `--refresh` after a Blender upgrade or to force a new render. Run this on a local snapshot before deploying it.

The check command returns exit code 0 for matching lighting and 1 for missing or stale lighting. A changed scene, lighting recipe or bake script invalidates the bake. A damaged attachment can be rebuilt from an intact cache. The cache lives under `state/lighting/`. Keep that folder private. The helper is for a prepared static scene and never starts a render on a live Max save.

## Manual workflow and variants

Use a new output directory name for each bake. The optional `ignorePrefixes` list excludes context nodes by name prefix. Optional `emitters` entries such as `{"name":"Lamp shade","rgb":[1.8,1.1,0.5],"alpha":0.84}` change a unique shade material while the bake is visible. They do not create point lights.

```powershell
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python lightmaps/bake.py -- settings.json
node lightmaps/attach.mjs diffuse-01 website
python -m http.server 8877 --bind 127.0.0.1 --directory website
```

The bake creates a private working directory containing a float image, UV coordinates and a layout manifest. The second command updates the snapshot in place. It writes the compressed lightmap, secondary UV data and viewer script. It leaves the GLB and original material UVs intact. Keep all three files beside the model when deploying. The lightmap pauses for concept modes, inspection tools, revision comparisons and sun studies.

For a paired build, repeat the attach command with the related folder and `--variant`. This permits a different model hash after checking each receiver's name, vertex order and triangle indices. Verify that surrounding walls and openings match. The variant check cannot establish that context or lighting is identical. A 2048-pixel RGBA atlas needs about 16 MiB of GPU texture memory per device, beyond the model-only estimate.
