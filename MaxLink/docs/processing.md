# Process a static scene in MaxLink 0.3.0

[Live pavilion](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/) · [Max setup](max-vray.md) · [Device guide](devices.md)

The processor runs on the authoring PC. The browser still needs only a self-contained GLB and the bundled Babylon.js viewer. Each processed export starts from a complete source file. The source geometry in Max is never welded in place.

## Start with the generated fixture

Run in PowerShell from **MaxLink** with Python 3.11+ and Node.js 22 or 24. Use a new directory for each run. The processor refuses to replace existing outputs.

```powershell
npm.cmd ci --ignore-scripts --no-audit --no-fund
npm.cmd run vendor
New-Item -ItemType Directory -Path .\state\trial -Force
python -B -c "from example import make; make('state/trial/House.glb')"
node process.mjs state/trial/House.glb state/trial/Compact.glb
node process.mjs state/trial/House.glb state/trial/Sky.glb --sky
Copy-Item state/trial/Sky.glb incoming/Review.glb
```

Open the local preview. Compare the output report and inspect the result in Orbit and Walk. For the public example, run `python -B build_demo.py Website-pavilion` after the install steps. This command independently generates its own source, applies geometry optimization and sky shading, and copies only the allowed viewer files. It never reads your incoming GLBs or working manifest.

## Choose a processing path

| Goal | Max panel | Command line |
| --- | --- | --- |
| Keep the original preview path | Leave the three processing checkboxes off | Drop the exported GLB directly in incoming |
| Reduce repeated vertex data | Optimize static geometry | `node process.mjs source.glb compact.glb` |
| Convert simple V-Ray scalar values | Convert simple VRayMtl values + optimize | Add `--materials profile.json` |
| Add inexpensive ambient shading | Bake sky visibility + optimize | Add `--sky` |
| Embed completed V-Ray output | Bake selected V-Ray complete maps and sync | Add `--bakes bakes.json` |

Every processor path includes geometry optimization. Material conversion, complete maps and sky visibility can be combined. All processing is synchronous in the Max panel. Large scenes can pause the UI. Keep automatic sync off for an initial conversion.

For a processed panel export, **state/latest-raw.glb** keeps the latest unprocessed input. The next processed export replaces this recovery copy. Back up your original Max project separately. The panel sends the finished GLB and a matching digest report to **incoming**. Unprocessed exports still use the original handoff. The standalone CLI prints a JSON report and never updates an existing source file.

## Geometry

The processor uses glTF Transform to index identical vertex data, share duplicate accessors and meshes, and remove unused mesh resources. It retains distinct UV seams, material boundaries, node identities and different vertex normals. It checks that the number of nodes and placed triangles stays constant. It stops if those counts change. It does not decimate geometry or generate LODs.

Use a single static scene of triangle meshes. Skins, animations, morph targets, external resources, GPU instancing extensions, compression, material variants and unknown declared extensions are rejected. Ordinary mesh sharing between nodes is supported. Export a simpler GLB or use the original preview path when a feature is unsupported.

### Courtyard House measurement

| Metric | Input | Optimized | Optimized with sky shading |
| --- | ---: | ---: | ---: |
| Bytes | 32,928 | 27,432 | 81,112 |
| Unique position rows | 276 | 78 | 78 |
| Placed triangles | 5,628 | 5,628 | 5,628 |
| Nodes | 129 | 129 | 129 |

These numbers describe the included procedural fixture with the pinned tools on the development PC. Serialization and floating-point formatting can change byte counts. Placed triangles include all mesh instances. The viewer's source count includes each stored mesh once. Different per-instance shading can require separate meshes and more draw calls. Profile your actual project on its target hardware.

## Simple VRayMtl conversion

The panel collects diffuse color, metalness, reflection glossiness and the roughness toggle. A VRayMtl with any connected map, nonzero refraction, unsupported values or unavailable parameters keeps the Khronos exporter result. Only uniquely matched opaque, untextured GLB materials without material extensions are eligible. Names are matched after trimming whitespace and ignoring case.

For manual input, save a JSON array. This example targets the sample's oak material.

```json
[
  {
    "name": "oak",
    "linearRGB": [0.50, 0.20, 0.08],
    "metalness": 0,
    "glossiness": 0.72,
    "useRoughness": false
  }
]
```

The processor treats input color channels as normalized linear RGB. In Max, the adapter divides the diffuse color components by 255. Verify this assumption with your production color management and a reference still. With glossiness enabled it uses one minus glossiness as a roughness approximation. With the roughness toggle enabled it uses the supplied value directly. No complex BRDF matching, OCIO conversion or procedural map baking occurs in this step.

## Two ways to bake lighting

### Sky visibility

The portable CPU baker casts 12 deterministic hemisphere rays per eligible vertex against a world-space triangle acceleration structure. Intersections within 3 m attenuate ambient brightness. The result is stored as normalized RGBA vertex colors and still responds to the viewer's sun and sky. It skips receivers with existing vertex colors, unlit materials, transparent or transmission materials, and missing normals.

This is an ambient occlusion approximation. It does not compute V-Ray light transport, color bleeding, cast sunlight or reflections. Large surfaces with few vertices show less detail. Limit each run to one million opaque placed triangles or less. Use a representative room first.

### V-Ray complete maps

**Experimental Max integration.** The automated tests check the adapter with simulated Max objects and a synthetic PNG. A live 3ds Max 2027.3 and V-Ray render is still required to verify the installed renderer's class ID, file naming, output transform, channel mapping and image alignment.

1. Use a **copy of the Max project**. Select opaque, static objects with unique names and existing non-overlapping UV channel 1. Exclude glass, moving objects, reflective view-dependent effects and materials needing live changes.
2. Set V-Ray as the active renderer. Ensure the Bake to Texture queue is empty. MaxLink refuses to clear another user's entries. Confirm that the Khronos exporter produces a binary GLB with the intended names and UVs.
3. In the MaxLink panel, turn off automatic sync and selection-only export. Select **Bake selected V-Ray complete maps and sync** and confirm the render. This operation can take time, write files, use the configured renderer and mark the scene as modified.
4. The adapter requests **VRayCompleteMap** in Files Only mode, with a 1024 × 1024 PNG per selected object, an 8 px edge padding and Max channel 1. Output goes to a new folder under **state/bakes**. The script requests cleanup of its own queue entries and restores the previous output folder in a finally block. Check the queue after a canceled render.
5. The panel exports the full model. Matched nodes get an unlit base-color texture on glTF UV set 0. The new material replaces all primitive materials on each selected node. This avoids lighting the completed image twice. Other instances retain their original assignments. Later ordinary syncs do **not** automatically reuse a stale bake.

If your renderer uses different filenames, create a manifest beside the completed PNGs and run the CLI instead. Use the exported node names exactly. One image covers every primitive of that mesh. Each primitive must contain the specified UV set.

```json
[
  { "node": "Floor_Lobby", "file": "floor.png", "uv": 0 },
  { "node": "Panel_East", "file": "east.png", "uv": 1 }
]
```

```powershell
node process.mjs state/trial/Source.glb state/trial/Lit.glb --bakes state/trial/bakes.json
```

Use only trusted local PNG filenames with no subdirectories. The PNG should already include the intended material and lighting appearance in a display-ready color space. Inspect UV alignment, seams and color in the output. Re-bake after changing lighting, geometry or materials.

See Autodesk's [Bake to Texture scripting reference](https://help.autodesk.com/cloudhelp/2021/ENU/3DSMax-MAXScript/files/GUID-BC5AE8EA-A88C-4CF3-AF63-4C45FB48EEB5.htm) and Chaos's [supported V-Ray render elements](https://documentation.chaos.com/space/VMAX/113588259/Supported%2BFeatures).
