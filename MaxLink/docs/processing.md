# Process a static scene in MaxLink

[Live pavilion](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard) · [Max setup](max-vray.md) · [Device guide](devices.md)

The processor runs on the authoring PC. The browser still needs only a self-contained GLB and the bundled Babylon.js viewer. Each processed export starts from a complete source file. The source geometry in Max is never welded in place.

For persistent furniture replacements and site planting, use the [web asset workflow](web-assets.md). The processor fits the selected GLBs before sky shading, adaptive geometry and texture budgeting.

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

Open the local preview. Compare the output report and inspect the result in Orbit and Walk. For the public example, run `python -B build_demo.py Website-pavilion` after the install steps. This command independently generates its own source, applies geometry optimization, generated material profiles and sky shading, and copies only the allowed viewer files. It never reads your incoming GLBs or working manifest.

## Choose a processing path

| Goal | Max panel | Command line |
| --- | --- | --- |
| Keep the original preview path | Leave processing off | Drop the exported GLB directly in incoming |
| Reduce repeated vertex data | Optimize static geometry | `node process.mjs source.glb compact.glb` |
| [Translate V-Ray finishes](materials.md) | Translate V-Ray materials + optimize | Add `--materials profile.json` |
| [Fill untextured finishes](materials.md#automatic-catalog-matching) | Fill untextured V-Ray finishes from CC0 catalog | Add `--catalog` with `--materials` |
| Add inexpensive ambient shading | Bake sky visibility + optimize | Add `--sky` |
| Embed completed V-Ray output | Bake selected V-Ray complete maps and sync | Add `--bakes bakes.json` |

Every processor path includes geometry optimization. Material conversion, complete maps and sky visibility can be combined. All processing is synchronous in the Max panel. Large scenes can pause the UI. Keep automatic sync off for an initial conversion.

For a processed panel export, **state/latest-raw.glb** keeps the latest unprocessed input. The next processed export replaces this recovery copy. Back up your original Max project separately. The panel sends the finished GLB and a matching digest report to **incoming**. Unprocessed exports still use the original handoff. The standalone CLI prints a JSON report and never updates an existing source file.

## Texture memory

Use [Quest texture optimization](sync-and-memory.md#quest-texture-profile) to limit image dimensions and estimate memory across embedded, recovered and baked maps. Add `--quest` to use the default 1,024 px and 96 MiB targets. The CLI report includes a `gpu` section even without resizing.

## Geometry

The processor uses glTF Transform to index identical vertex data, share duplicate accessors and meshes, and remove unused mesh resources. It retains distinct UV seams, material boundaries, node identities and different vertex normals. The default checks keep the node and placed triangle counts constant. [Adaptive geometry](geometry.md) adds distance levels with `--lod`. Combine it with `--quest` to reduce eligible near meshes as well. The processor checks the resulting counts against its simplification plan.

Use a single static scene of triangle meshes. Skins, animations, morph targets, external resources, GPU instancing extensions, compression, material variants and unknown declared extensions are rejected. Ordinary mesh sharing between nodes is supported. Export a simpler GLB or use the original preview path when a feature is unsupported.

### Courtyard House measurement

| Metric | Input | Optimized | Optimized with sky shading |
| --- | ---: | ---: | ---: |
| Bytes | 32,928 | 27,432 | 81,112 |
| Unique position rows | 276 | 78 | 78 |
| Placed triangles | 5,628 | 5,628 | 5,628 |
| Nodes | 129 | 129 | 129 |

These numbers describe the included procedural fixture with the pinned tools on the development PC. Serialization and floating-point formatting can change byte counts. Placed triangles include all mesh instances. The viewer's source count includes each stored mesh once. Different per-instance shading can require separate meshes and more draw calls. Profile your actual project on its target hardware.

## VRayMtl translation

Use the [material guide](materials.md) for the Max settings, supported bitmap channels, glass modes and a complete command-line example. Earlier profiles with linear RGB, metalness and reflection glossiness still work. Existing texture slots are preserved independently.

## Bake individual material channels

Use the [surface bake planner](surface-baking.md) for procedural color, gloss and metalness. It preflights the actual exported geometry, shows a target list and reconnects per-object textures after confirmation. The processor accepts `--surface-bakes surface.json` or the separate complete-map option.

## Two ways to bake lighting

### Sky visibility

The portable CPU baker casts 12 deterministic hemisphere rays per eligible vertex against a world-space triangle acceleration structure. Intersections within 3 m attenuate ambient brightness. The result is stored as normalized RGBA vertex colors and still responds to the viewer's sun and sky. It skips receivers with existing vertex colors, unlit materials, transparent or transmission materials, and missing normals.

The baker deepens contact shading within 25 cm. Each ray returns a small amount of diffuse color from the nearest opaque surface, reduced by its metallic factor. Textured and unlit surfaces contribute a neutral approximation. This gives the ambient shade a local tint without tracing a full indirect lighting solution. The color is fixed until the next bake, even if you preview a different finish. Large surfaces with few vertices show less detail. Limit each run to one million opaque placed triangles or less. Use a representative room first.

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
