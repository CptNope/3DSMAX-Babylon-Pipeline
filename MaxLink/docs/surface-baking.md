# Bake procedural finishes and keep live lighting

[Open the marble table in HDR studio](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard#view=3&style=hdr) · [Material settings](materials.md) · [Complete maps](processing.md#v-ray-complete-maps)

The generated table uses separate color and glossiness images. Rotate **Environment lighting** to move the highlights. Under **Export review → Baked finishes**, check which object received the maps. The demo uses synthetic images to exercise the actual processor. It contains no workstation renders.

## First bake in Max

Use a copy of a trusted scene. The panel integration is experimental. Test a single cabinet door or stone panel before a room.

1. Run **Enable Processing.cmd** and **Start Preview.cmd**. In Max run **max/MaxLink.py**. Set the Khronos exporter to a static uncompressed GLB with embedded images. Test **Export with options** once.
2. Choose **V-Ray CPU** for all three channels. Use an empty Bake to Texture queue and single-frame output. Assign a uniquely named, opaque VRayMtl to a uniquely named mesh. Try a Noise map in diffuse. Prepare non-overlapping UVs on channel 1 in one 0–1 tile. Keep gutters for 8 px of edge padding. Check that this channel exports as TEXCOORD_0.
3. Turn off **Sync full scene on save** and **Selected objects only**. Select the object in Max to limit the bake. Clearing the selection scans the whole scene. The preview always receives the complete exported scene.
4. Choose **512 px** for a quick check, **1024 px** for the default or **2048 px** for close details. The adjacent menu specifies how to decode the glossiness and metalness PNGs. Choose **Raw data** for linear samples, **sRGB data** for sRGB encoding or **Gamma 2.2 data** for a 2.2 power curve. This setting describes the files V-Ray writes. It does not change renderer color management. Base color should be display-ready sRGB.
5. Choose **Plan surface bakes**. The panel scans the materials and stages a GLB with the current exporter settings if there are candidates. Open **Show Details** to review the exact objects, channels, excluded targets and total megapixels. Choose **No** for a dry run. If nothing qualifies, read the panel report.
6. Choose **Yes** to render and sync. This runs material translation even if the separate translation checkbox is off. Optional bitmap recovery and transmission still follow their enabled settings. The render can pause Max and mark the scene modified. The panel requests Files Only output and removes its own queue entries after the run. Verify the queue after cancellation.
7. Inspect **Export review → Baked finishes**. Earlier scan and translation warnings describe the source material. The per-object bake overrides only the channels listed. Compare a V-Ray still at the same camera, especially gloss, seams and scale. Ordinary sync can [reuse verified bakes](sync-and-memory.md) from a saved project. Plan again to refresh stale finishes.

## What the planner selects

| Input | Action |
| --- | --- |
| Procedural diffuse or a map needing unsupported placement or blending | Request VRayDiffuseFilterMap and attach it as base color. |
| Procedural reflection glossiness or roughness | Request VRayMtlReflectGlossinessBake and invert its gloss output after decoding. Verify the result against a known roughness swatch. |
| Procedural metalness | Request VRayMetalnessMap. If gloss and metal are both mapped, render both to preserve their shared texture. A scalar companion stays a scalar. |
| Plain direct PNG or JPEG | Try [bitmap recovery](materials.md#direct-bitmap-recovery) first. The planner does not resolve the Max asset search path. |
| Normal and emission graphs, displacement, opacity, glass, multi-material meshes or unsupported connections | Review manually. Existing supported slots survive a component bake. Use separate maps or a complete bake for eligible opaque objects. |

[Chaos lists renderer support](https://docs-chaos.atlassian.net/wiki/spaces/VMAX/pages/113586734/V-Ray%2BGPU%2BSupported%2BFeatures) for the different bake elements. GPU mode can bake diffuse. The planner excludes gloss and metal when it recognizes V-Ray GPU, checks for the installed classes and stops if the renderer rejects an element. See also the [Chaos channel recommendations](https://forums.chaos.com/t/bake-vray-maps-down-to-one-texture-per-input/113347) and [Autodesk Bake to Texture interface](https://help.autodesk.com/cloudhelp/2021/ENU/3DSMax-MAXScript/files/GUID-BC5AE8EA-A88C-4CF3-AF63-4C45FB48EEB5.htm).

## Validation and recovery

Preflight excludes mismatched names, mixed assignments, alpha and transmission materials, existing vertex colors on a color target, missing UVs, collapsed triangles, overlaps and coordinates outside the first tile. Shared triangle edges are allowed. Exceptionally dense layouts may exceed the overlap check budget. Split those meshes. Preflight cannot prove that the UV set matches Max or that gutters are sufficient.

Each confirmed job writes a fresh folder under **state/bakes/surface-…**. A completed manifest records the source GLB hash and target bindings. Missing files, incorrect dimensions, a changed GLB or a failed render prevent a partial handoff. Existing queue entries block rendering. The panel preserves the latest raw input from a successful processed export under **state/latest-raw.glb**. Keep that input with its manifest for exact reuse before the next processed sync replaces it.

Node and material names must match exactly. MaxLink clones the target mesh and material so other instances can keep the source finish. Color and glossiness are independent of the viewer's sky and lights. Glossiness becomes roughness in green and metalness occupies blue. The [complete map](processing.md#v-ray-complete-maps) path instead captures the lit appearance on an unlit material. Choose one workflow per export.

## Reproduce the sample without Max

With the processor installed, run from MaxLink in PowerShell. Use a fresh directory each time.

```powershell
New-Item -ItemType Directory -Path state/table
python -B -c "from pathlib import Path; import example,sample_finishes; p=Path('state/table'); src=p/'Room.glb'; example.make(src,bake_table=True); sample_finishes.table_maps(p,src)"
node process.mjs state/table/Room.glb --check-bakes state/table/surface.json
node process.mjs state/table/Room.glb state/table/Review.glb --surface-bakes state/table/surface.json --sky
Copy-Item state/table/Review.glb incoming/Table.glb
```

The check prints the source hash, ready targets and exclusions without reading images. Applying a plan requires all its targets to pass. The CLI prints the binding report. The Max panel additionally attaches the report to the preview.

```json
{
  "version": 1,
  "targets": [
    {
      "node": "Table 75",
      "material": "stone",
      "size": 512,
      "uv": 0,
      "maps": {"baseColor": "marble.png", "glossiness": "polish.png"},
      "metalness": 0,
      "dataEncoding": "raw"
    }
  ]
}
```

For hand-authored plans use plain local PNG filenames beside the JSON. Add the check's `sourceHash` at the top level to bind the job to that input. Supply either `glossiness` or `roughness` as a map. For a single mapped surface channel supply the other scalar, `metalness` or `roughness`, between 0 and 1. Supported data encodings are `raw`, `srgb` and `gamma22`. A website snapshot contains the embedded textures. It omits the private plan and processing report.
