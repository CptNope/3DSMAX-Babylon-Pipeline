# From 3ds Max and V-Ray to a walkthrough

[Quick start](../QUICKSTART.md) · [Device setup](devices.md) · [Troubleshooting](troubleshooting.md)

MaxLink reads a binary glTF 2.0 file. The Khronos exporter supplies the initial materials. The [V-Ray translator](materials.md) can refine them and recover missing maps. V-Ray remains the reference for the finished appearance. The optional panel adds preflight checks, a matching report and a save callback. Its live integration still needs confirmation on a workstation running Max and V-Ray.

## Prepare a small test room

Use a project copy. Start with one room containing a textured floor, a chair, glass, a bitmap-based VRayMtl and one complex material. Include a 1 m reference object and a known doorway width. Render a reference still from standing height. These checks expose scale, color and mapping problems before you convert the building.

1. Give materials and objects distinct names. Keep repeated elements instanced where practical. Retain the original Max file for design changes.
2. Check that texture assets resolve in Max. Bake unsupported procedural effects into images in the project copy. Leave the V-Ray masters intact.
3. Replace heavy proxies, scatter and foliage with representative real-time geometry. Verify modifier results and surface normals. MaxLink does not automate this step.
4. Separate walkable surfaces from vertical walls, railings, furniture and ceilings. Use a distinct flat section for each landing. Avoid stacking two surfaces in the same spot.
5. Start the bridge and confirm you can see the generated sample before exporting.

## Name walking surfaces

The viewer matches the beginning of **mesh names** without case sensitivity. Inspect the exported names if an exporter merges objects or adds prefixes. Naming a Max layer or a material alone does not mark a mesh.

| Example | Browser behavior |
| --- | --- |
| `Walkable_Start_Lobby` | Preferred entrance in the device menu when starting in Orbit |
| `Floor_Kitchen` | Starting-view option and teleport surface |
| `Walkable_Gallery` | Additional teleport surface |
| `Lobby_Floor` | Ordinary geometry because the prefix comes last |
| `FloorLamp` | Unintentionally matches. Rename it to `Lamp_Freestanding`. |

A vertical ray passes through the center of the chosen mesh's world-space bounds. The preview sets the initial eye point 1.65 m above the hit and faces the scene center. An L-shaped floor or a courtyard can have a hole at that point. Choose a small rectangular landing clear of furniture. In Walk mode the current position is also available. Teleportation checks mesh names and does not establish a navigable route or check head clearance.

## Manual export

In Max, choose **File → Export** or **Export Selected**. Select the Khronos glTF exporter. Autodesk documents the [Khronos options for Max 2027](https://help.autodesk.com/cloudhelp/2027/ENU/3dsMax-Interoperability/files/geometry_file_formats/GUID-5B4C8EC2-2230-4F9F-B3C6-48D9E347E37D.html). Other glTF exporters expose different controls. See the [Khronos exporter feature list](https://github.com/KhronosGroup/glTF-3ds-Max-Plugin/blob/main/User_Documentation/ExporterDocumentation.md) for material and animation scope.

| Setting | First test | Reason |
| --- | --- | --- |
| File type | Binary GLB with embedded PNG or JPEG images | One self-contained file. External buffer or image URIs are rejected. |
| Units | Apply system units so one exported unit equals one metre | Walk speed, stereo separation and starting height assume metres. |
| Geometry compression | Disable Draco and Meshopt | The bundled viewer excludes those external decoders. |
| Texture compression | Leave KTX2/Basis disabled | Use browser-decodable images for this build. |
| Animation | Export a static frame | The viewer does not provide animation playback controls. |
| Output | `MaxLink/incoming/Lobby.glb` | The bridge watches the newest modified GLB in this folder. |

Wait for the viewer title and revision to change. Move a chair and overwrite the same GLB. A transform update or a complete reload can both be correct, depending on exporter output. Then change a material. Confirm the appearance changes and that the current camera remains usable.

## Optional Max panel

Run [MaxLink.py](../max/MaxLink.py) **inside Max** using **Scripting → Run Script**. Keep [material_review.py](../max/material_review.py), [production.py](../max/production.py), [surface_bake.py](../max/surface_bake.py) and [bake_cache.py](../max/bake_cache.py) beside it and preserve the surrounding folder structure. The script depends on Max's embedded Python, pymxs, PySide6 and qtmax. The desktop bridge runs in your separate system Python.

Leave processing off for the first export. To use them, follow the [geometry, material and lighting guide](processing.md). Try a disposable scene before running a real V-Ray bake.

| Control | Result |
| --- | --- |
| Reuse verified surface bakes on sync | [Keep valid maps](sync-and-memory.md) across edits. Clear this option to bypass reuse. |
| Adaptive geometry for furniture and planting | Generate [distance levels](geometry.md) for eligible objects. |
| Optimize textures for Quest | Limit output texture sizes and estimate GPU memory. With adaptive geometry enabled, simplify eligible near meshes too. |
| Plan surface bakes | [Check UVs and plan rendering](surface-baking.md) for the selection or, when empty, the scene. Confirm before rendering and syncing the full model. |
| Translate V-Ray materials + optimize | Apply [PBR translation](materials.md) during a staged export. |
| Fill untextured V-Ray finishes from CC0 catalog | Embed [close catalog matches](materials.md#automatic-catalog-matching) during translation. Leave off to review suggestions only. |
| Recover missing maps from local PNG/JPEG files | Read referenced files from a trusted scene and fill supported texture slots. |
| Use transmission glass | Try glTF transmission for plain thin glass. Test performance on the target device. |
| Review materials and proxies | Scans the chosen scope, lists potential issues and counts VRayMtl materials for comparison. |
| Export with options | Requests the Khronos export dialog. Confirm binary GLB with embedded textures. |
| Sync now | Requests an export with no prompts. Test this before enabling automatic sync. |
| Selected objects only | Sends the current selection as a complete replacement preview. Turn it off for a full scene. |
| Sync full scene on save | Watches a saved scene while the panel is open. The callback is off by default. |
| Also sync after edits settle | Optional node-event listener after save sync is enabled. See [automatic updates](revisions.md#automatic-updates-in-max). |
| Preview | Opens the default local viewer on port 8765. Start the bridge first. |
| Incoming | Opens the local handoff directory. |

First save the scene, run **Export with options** in the panel toolbar, and check **Sync now**. The panel looks for an exporter class whose name contains both `khr` and `gltf`. If this fails, export manually. Manual GLBs still work without a panel report.

For two façade options in one GLB, preserve [scheme node names](design.md#prepare-design-alternatives) and UV channel 1 on surfaces you want to retexture. The toolbar lives inside the optional panel and does not install a permanent Max startup script.

For automatic updates enable **Sync full scene on save**. The panel waits 750 ms after a matching save, then runs a full export on Max's UI thread. Large scenes can pause Max. Disable the checkbox or close the panel to remove the callback. Check the binding again after **Save As**, opening another file, a reset or a new scene. Selection sync and automatic full-scene sync are separate modes.

The panel writes `incoming/MaxLink.glb` and `incoming/MaxLink.json`. Reserve both names for the panel. The next sync replaces them. The report includes matched node handles, layer names, a project-path hash and elapsed export time for [revision review](revisions.md). The viewer shows up to 80 matching warnings under **Export review**.

## Interpret the material report

| Warning | Investigate |
| --- | --- |
| No assigned GLB material with the same name | Check renamed, merged, omitted or unused materials. Compare against the actual selected objects. |
| Ambiguous name | Give distinct source materials unique names and export again. |
| Bitmap in Max but no texture slot in the GLB | Check whether the direct map is enabled, supported and included. Bake a simple test bitmap if needed. |
| Missing UV channel | Compare the exported texture coordinate index with the UV sets on **every** primitive using that material. glTF labels its first set `TEXCOORD_0`. |
| Invalid GLB texture reference | Re-export with embedded images. Inspect the file with a local validator. |
| Check or bake a texture | Review the mapping tree, including nested maps. A procedural effect may need a bitmap equivalent. |
| Material scan incomplete | Inspect that object's material manually. The script could not traverse part of it. |

Matching uses assigned material names with surrounding whitespace and capitalization ignored. The direct bitmap check asks whether *any* texture slot remains on the matching GLB material. It cannot prove every slot survived or that the right image was assigned. A disabled Max map can also trigger a warning.

## Check the result against V-Ray

Compare the room at a similar camera position. Check the reference cube, doorway height, tile spacing, mirrored normals, glass opacity and metal highlights. Test the same room in Walk mode under different sun intensities.

MaxLink uses its own sun and sky and disables imported scene lights. The complete-map option puts already shaded images on unlit materials to avoid applying lighting twice. Separate GI lightmap assignment, V-Ray exposure matching and proxy conversion remain manual. Check one material before converting a whole room.

Record the Max, V-Ray and exporter versions, conversion settings, remaining warnings and a list of materials requiring manual work before expanding to a larger building.
