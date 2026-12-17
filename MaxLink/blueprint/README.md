# Blueprint House

[Open the walkthrough](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/) · [Design, asset credits and license](credits.txt)

The published example follows the measured 3ds Max adaptation of Jay Osborne’s *American Farmhouse*. The build reconstructs walls, openings, millwork, stairs, roofs and the fence from dimensions and planar sections. It uses the positions and sizes of furniture to fit original generated models, CC0 assets and new procedural geometry. Objects without a replacement can be omitted. V-Ray shaders, vendor textures and furniture meshes remain on the authoring workstation.

## Furnished edition

The public entry point opens this house. [Courtyard House](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard) retains the revision comparison. This is a new GLB revision. Browser layouts and saved project files are tied to the model hash.

The [prop schedule](props/catalog.json) lists approved source hashes and placement rows. Each row gives the editor label, east and north coordinates, base elevation, width, depth and height in inches, then yaw in degrees. The four CC0 decor models come from the vendored collection. The other ten are generated assets for this house. They can be moved, duplicated, hidden and refinished through the hierarchy.

After validating the base snapshot, [furnish.mjs](furnish.mjs) replaces the original placeholders, compacts their vertex batches and shares repeated meshes. [details.mjs](details.mjs) builds the custom furniture and joinery, including a recessed basin and angled window frames from [measured spans](corner.json). The build validates the new GLB and compares every baked receiver’s transform, triangle indices, positions and normals before reusing the lightmaps. Lighting baked into fixed surfaces does not follow moved furniture. The stove surround and flue are approximations of the latest saved project.

To prepare a newly reviewed textured model, run `node blueprint/prepare-prop.mjs INPUT.glb NAME OUTPUT.glb 5000 512`. Check the result from several sides and in the actual room. Update the source hash and schedule only after checking provenance and scale. This step is separate from publishing.

## Navigate

Blueprint House opens in review mode. Use **Plan**, **Section**, **Explode** and **Measure** above the model. Open **Assets** for furniture and finishes. On narrow screens, choose **Options** for layers, sun studies, notes and lighting.

Choose **Present** for a clean view and **Show tools** to return. [Open directly in presentation mode](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#present=1). This example contains one design revision. [Compare revisions in Courtyard House](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard#compare=1).

Choose **Walk** and approach a hinged door or a garden gate from either side. Moving panels swing away and stay open while you cross. Stationary frames, walls and fence sections keep their collisions. The laundry closet ends at the washer. The front and east steps use height ramps. Use the view selector to jump between levels.

| Stop | Link | Stop | Link |
| --- | --- | --- | --- |
| Garden approach | [Open](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=0) | Covered porch | [Open](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=1) |
| Living room | [Open](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=2) | Kitchen and dining | [Open](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=3) |
| Family room | [Open](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=4) | Stair hall | [Open](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=5) |
| Primary bedroom | [Open](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=6) | Sink nook | [Open](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=7) |
| Rear elevation | [Open](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=8) | Site overview | [Open](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=9) |
| Front elevation | [Open](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=10) | Primary bath | [Open](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=11) |
| Guest bedroom | [Open](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=12) | | |

## Build the checked-in example

From `MaxLink`, run `npm ci --ignore-scripts`, `npm run vendor`, then `python -B build_demo.py ../pages-output` with a new destination folder. [publish.py](publish.py) verifies the approved model digest, rejects external buffers and images, checks lightmap inputs and copies a specific file list. Pages uses these public files only. The original Max project is unnecessary.

Serve the output directory with `python -m http.server 8090 --bind 127.0.0.1 --directory ../pages-output`. In a second terminal in MaxLink run `node tests/blueprint.cjs http://127.0.0.1:8090/blueprint/tour/` with Chrome installed. This checks 27 doorways and three gates, tests solid barriers, and watches two leaves swing.

## Refresh from a local capture

This importer is specific to the Blueprint naming conventions, inch units and camera order. A normal GLB sync does not publish anything. Keep the private capture, Studio review and working directory outside the repository. Use an empty working directory and a full clone with the approved CC0 seed revision. Set the PowerShell variables `$capture`, `$studio` and `$work` to the local capture directory, Studio model.json and working directory respectively.

```powershell
python -B -c "import pathlib,subprocess,sys; pathlib.Path(sys.argv[1]).write_bytes(subprocess.check_output(['git','show','880663c:MaxLink/blueprint/model.gz']))" "$work/seed.gz"
python -B blueprint/measure.py "$capture" "$work/plan.json"
node blueprint/rebuild.mjs "$work" "$studio"
foreach ($pass in "day","evening") {
    blender --background --factory-startup --threads 4 --python-exit-code 1 --python lightmaps/bake.py -- "$work/$pass.json"
    if ($LASTEXITCODE -ne 0) { throw "Bake failed" }
}
node blueprint/lighting.mjs "$work"
```

[measure.py](measure.py) expects the local node inventory, mesh index and binary capture. It skips all furniture geometry. [rebuild.mjs](rebuild.mjs) takes the first 13 named Studio views in the original order and maps them to web stops. Confirm the schedule, replacements, attribution and source permissions before each release. Check both bakes against the regenerated geometry. After visual inspection, replace only `model.gz`, `model.json`, `light.png`, `light-uv.bin` and `evening.webp` in this folder and update the expected SHA-256 values in [publish.py](publish.py). Never copy the capture or working folder to Pages.
