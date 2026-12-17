# Adaptive geometry and device websites

[Desktop dashboard](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard#performance=1) · [Quest dashboard](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/quest/#performance=1) · [Texture budget](sync-and-memory.md) · [Hosting](devices.md)

## Try the pavilion

Open **Scene performance** in the sidebar. On a phone tap **Options**. Keep the camera still and switch **Adaptive detail** off and on. Select **Largest objects** and click a tree crown to frame it. Zoom back to see the distant level take over. **Reset** returns to the overview. Switch between the two builds using **Open Quest** or **Open desktop**. The links open the other build at its starting camera.

| Measure | Desktop | Quest |
| --- | ---: | ---: |
| Placed triangles at near detail | 32,652 | 18,372 |
| Placed triangles with every eligible mesh at its far level | 10,452 | 6,132 |
| Tree crowns with a distance level | 60 | 60 |
| Walkable meshes in the starting scheme | 8 | 8 |

These are totals from the generated example across **all** placements and design alternatives, before view-dependent culling. The sample uses denser tree geometry than the original local starter model. Different cameras and aspect ratios change the active counts.

## Read the performance panel

- **Active triangles** counts triangles in Babylon's active mesh list at the levels chosen for the current camera. The bar compares these with the near versions of the same active objects. The saved count excludes objects outside the view and objects hidden entirely. Additional shadow passes, overdraw and the second eye in VR can add work.
- **fps** is the browser engine's current estimate on this device. Verify the real headset in a representative room. Triangle counts alone cannot establish a frame rate.
- **Near triangles** totals all placements at this version's closest level. The Quest version can already have fewer triangles at close range. Turning adaptive detail off restores that version's near mesh.
- **Largest objects** ranks individual mesh placements by near triangles. **Repeated shapes** ranks repeated geometry by total near triangles. A row with × counts similarly named copies. A plus sign identifies a representative object and other uses of its geometry. Select a row to frame the first visible placement.
- **Repeated uses** counts placements beyond the first for each shape. The processor compares local indices, positions, normals and UVs independently of material, vertex color and placement transform. Different finishes, sky shading or object scales can share a shape. Identical compatible data is shared by the optimizer. A repeated shape does not guarantee a single draw call. A plain GLB without the shape metadata groups only geometry that Babylon already shares.

## Prepare the model

Run **Enable Processing.cmd** after upgrading. In the panel turn on **Adaptive geometry for furniture and planting** to generate distance levels. For a headset preview also enable **Optimize textures for Quest**. The size and placement of each object determine when its projected area becomes small enough to switch to its far mesh. Comparison, inspection tools and Sketch use near geometry. Picking and collision use the source mesh for the loaded version.

| Object name in Max | Treatment |
| --- | --- |
| `Tree_Elm`, `Crown 01`, `Bush_01`, `Plant_01`, `Shrub_01`, `Foliage_01`, `Grass_01`, `Hedge_01`, `Palm_01`, `Landscape_01` | Planting, with a more aggressive simplification target |
| `Chair_01`, `Furniture_Desk`, `Bench 02`, `Sofa_02`, `Table_01`, `Cushion_02`, `Lamp_01`, `Planter_01` | Furniture, with a tighter error tolerance |
| `LOD_Armchair` | Opt another suitable object into the furniture rules |
| `Detail_Book` | Small decoration that may disappear when tiny on screen. Never use this for walking surfaces, obstacles or important design features. |
| `Keep_Chair`, `Walkable_Start`, `Floor_Lobby`, `Wall_East`, `Stair_01` | Retain near geometry |

Names are case-insensitive. Use an underscore, space, hyphen, period or number after the category. Leave unknown objects unmarked. The filter protects common architectural names, transparent and transmission surfaces, unlit complete bakes, multi-primitive meshes and mixed-use shared meshes. Review naming before processing. Use `Keep_` on anything that must remain exact.

Eligible triangle meshes need normals, floating-point positions and at least 96 triangles to simplify. Meshoptimizer uses normals, the first UV set when present, locked borders and an error bound. The processor keeps the original if simplification would remove too little or leave fewer than 12 triangles. Small `Detail_` objects can still be culled. Surface appearance and silhouettes can change, so check upholstery, plant edges and texture seams at the intended viewing distance.

## Publish both versions

1. Start from the highest-detail static GLB, with the desired materials, bakes and lighting already applied. Keep Quest reduction off on this source. Previously removed geometry or texture detail cannot be restored.
2. Start Preview, load that model and check the title and revision. Export any camera settings you want included.
3. Double-click **Create Device Websites.cmd**, or drop your exported review JSON onto it. Wait for both builds to finish. The command creates a new `Website-…` folder. **Create Website.cmd** remains the single-version export.
4. Host the complete folder over HTTPS. Share the root URL for desktop or append `quest/` for the headset or a lighter phone experience. Only the selected build loads. Both models are downloadable by anyone with access to that folder. Protect both with your host's access controls.

The command stages both versions from one snapshot, validates the review against that snapshot, and only exposes the destination after both outputs pass processing. The normal client pair excludes earlier revisions, the bake cache, source warnings and authoring reports. It retains aggregate costs and explicitly included layers. The public pavilion includes two generated revisions per version for comparison.

## Command line

From MaxLink with processing dependencies installed, choose unused output paths.

```powershell
node process.mjs Source.glb Desktop.glb --lod
node process.mjs Source.glb Quest.glb --lod --quest
python -B bridge.py --variants Website-review
```

The first two commands operate on the file you name. The last command uses the **current local preview** and writes both sites. Add `--review settings.json` to include matching presentation settings. Without `--lod`, the processor retains the existing geometry policy. `--quest` alone optimizes textures.

MaxLink stores optional distance indices in node extras and builds Babylon LOD meshes locally. Other glTF viewers can show the ordinary near mesh. The extra levels take some download and GPU memory. The target is lower per-frame geometry cost, so a smaller file size is not guaranteed.
