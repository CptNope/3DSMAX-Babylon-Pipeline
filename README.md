# MaxLink · 3ds Max to Babylon.js

Review an architectural model in a browser while you keep working in 3ds Max. Export a GLB, move a chair in Max, then export again. MaxLink updates the scene and keeps your viewing position when the project title stays the same.

**[Open the live 3D demo](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/)** · [Get started](MaxLink/QUICKSTART.md) · [Processing guide](MaxLink/docs/processing.md) · [Release notes](CHANGELOG.md)

[Blueprint House](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/) is a separate portfolio walkthrough directed by Jeremy Anderson, adapted from Jay Osborne’s *American Farmhouse* under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). See [credits and changes](MaxLink/blueprint/credits.txt). The Pages build uses only the public sample and the allowlisted portfolio files. The Max scene, local exports and vendor asset libraries stay out of the build.

![MaxLink showing the included Courtyard House model with orbit, walk, lighting controls and a scene inspection sidebar](MaxLink/docs/images/courtyard.jpg)

*Courtyard House is a generated sample. Select **Play tour** for a five-stop walkthrough, [compare the living room in walnut](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/#view=3&material=oak&finish=1), or open **VR & phone** to start beside the pool. No Autodesk software or client files are required.*

[Try the asset browser](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/garden/#assets=1). Drag a shrub onto the terrace, turn a chair or replace a group of objects by name. On a phone, tap the model and then the surface. [Export a layout for MaxLink](MaxLink/docs/web-assets.md#arrange-a-layout-in-the-browser) to include those changes on future syncs.

[Compare the garden study](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/garden/) to see simple massing boxes become terrace seating and cypress trees. Choose **Compare → Before** and **After** from the same camera.

## Run it on Windows

Install Python 3.11+ and Node.js 22 or 24 with npm. Use a WebGL2 browser. From PowerShell with Git installed, run

```powershell
git clone https://github.com/CptNope/3DSMAX-Babylon-Pipeline.git
Set-Location .\3DSMAX-Babylon-Pipeline\MaxLink
& ".\Start Preview.cmd"
```

Alternatively, download the [source ZIP](https://github.com/CptNope/3DSMAX-Babylon-Pipeline/archive/refs/heads/main.zip), extract it, and double-click **Start Preview.cmd** inside **MaxLink**. The first launch downloads dependencies through npm. Keep the console open while reviewing.

Open [the local viewer](http://127.0.0.1:8765/) on the same PC. Drop a self-contained, uncompressed GLB into `MaxLink/incoming/`. The most recently modified GLB becomes the preview. Press **Ctrl+C** in the console to stop.

## What you can do in 0.14.0

Try **Walk** in the [public sample](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/). Use WASD, Shift to run and F to capture the mouse. On a standard gamepad use both sticks. Touch devices have a thumbstick and drag controls. In [Quest](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/quest/), choose **VR & phone** and pick teleportation or smooth walking with snap turns.

For your own exports, [recover a bitmap's repeat scale from a V-Ray material](MaxLink/docs/materials.md#restore-bitmap-tiling-from-a-vrmat) or [add baked diffuse lighting to a static site](MaxLink/lightmaps/README.md). These optional authoring tools run locally. Courtyard House uses generated geometry and finishes.

[Inspect desktop geometry](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/#performance=1) · [Try the Quest version](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/quest/#performance=1) · [Create both websites](MaxLink/docs/geometry.md)

Toggle **Adaptive detail** from the same camera. Choose **Largest objects** and select a row to frame that mesh. The paired pavilion includes 60 tree crowns with two levels of detail. Desktop preserves the source up close. The Quest version also simplifies eligible close geometry.

[Keep a baked finish when furniture moves](MaxLink/docs/sync-and-memory.md). Reuse verified surface maps, render changed finishes on request and check estimated GPU memory before a Quest review. Open **Export review → Quest texture budget** in the [Quest demo](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/quest/#view=3&style=hdr).

[Inspect the new marble table](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/#view=3&style=hdr). Rotate the environment and watch the highlights. [Plan surface bakes](MaxLink/docs/surface-baking.md) to turn procedural V-Ray finishes into per-object textures that still respond to the browser lights.

[Inspect the living room finishes in HDR](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/#view=3&style=hdr). Rotate the environment to see the coated oak and bronze. The demo uses five generated material profiles. Open **Export review → Material translation** for the result by material. Follow [Translate V-Ray finishes](MaxLink/docs/materials.md) to try your own room.

[Compare two pavilion revisions](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/#compare=1). Switch between Before, Changes and After, then locate the roof inset or the removed bench. The public demo includes two generated models. [Client snapshots](MaxLink/docs/revisions.md#history-and-delivery) include only the latest accepted model.

[Open the client presentation](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/#present=1&upright=1&auto=1). Select **Exit** to explore the editor. For a project of your own, follow the [client delivery guide](MaxLink/docs/client.md).

Compare the pavilion in [White model](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/#style=white), [Clay](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/#style=clay), [Sketch](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/#style=ink) or [HDR studio](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/#style=hdr). Choose **Edit camera sequence** under Presentation to arrange shots and record a video.

Try a [design study](MaxLink/docs/design.md) in the sample. Start [across the pool](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/#view=1&scheme=B), open **Sun** and switch between timber fins and bronze louvers. On a phone, open **Options** to find these controls.

| Task | How it works | What to expect |
| --- | --- | --- |
| Review a design revision | Re-export under the same name | The bridge skips duplicates. [Incremental geometry updates](MaxLink/docs/revisions.md#verify-incremental-geometry) can replace changed meshes while retaining the rest of the scene. |
| Find changes | [Compare revisions](MaxLink/docs/revisions.md) | See additions, removals, moves, geometry, material and layer changes. Locate a changed object from the list. |
| Isolate the structure | Open **Layers** and hide furniture or the roof | The viewer updates picking, shadows, floor plans and VR floors. |
| Check export cost | Open **Export diagnostics** | Inspect file size, triangles, matched Max IDs, bridge time and Max export time when available. |
| Present to a client | Choose **Present** | Hide authoring controls, display your firm name and share a hosted camera by QR code. |
| Correct the camera | Open **Camera & branding** | Keep verticals parallel and add automatic fill when the camera moves under cover. |
| Keep a material palette | Enable **Keep finishes** | [Track material assignments across renames](MaxLink/docs/revisions.md#keep-a-finish-through-a-rename) and restore saved views and lighting per project. |
| Furnish a scene | [Web assets…](MaxLink/docs/web-assets.md) | Place or replace objects with 14 furniture, planting and decor presets. See the [CC0 collection sources](MaxLink/collection.txt). |
| Inspect model cost | [Scene performance](MaxLink/docs/geometry.md#read-the-performance-panel) | Rank objects and repeated shapes, frame a placement and compare active triangle counts. |
| Publish two device versions | [Create Device Websites.cmd](MaxLink/docs/geometry.md#publish-both-versions) | Export a desktop site and a lighter Quest site from the same preview. |
| Tune Quest rendering | Choose a profile under **VR & phone** | Request 70%, 85% or 100% of the headset runtime's normal framebuffer dimensions. |
| Review a concept | [Switch visual styles](MaxLink/docs/visuals.md) | Change the model finish or inspect sharp edges without editing the GLB. |
| Light a material | Choose HDR studio | Rotate a generated environment or open a local RGBE panorama to preview reflections. |
| Make a walkthrough video | [Edit camera sequence](MaxLink/docs/visuals.md#build-a-camera-sequence) | Reorder saved views and adjust holds, cuts or camera moves. Record the canvas in a supported browser. |
| Compare options | [Name alternatives in Max](MaxLink/docs/design.md#prepare-design-alternatives) | Switch geometry while keeping one camera. All options are downloadable in the same GLB. |
| Check afternoon shade | Set the date, coordinates, UTC offset and north in **Sun** | Play through a day or drag the time slider for a visual shadow study. |
| Try finishes | [Assets → Materials](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/garden/#assets=materials) | Review [automatic V-Ray matches](MaxLink/docs/materials.md#automatic-catalog-matching), search 24 finishes and share a view with the chosen finish. |
| Collect comments | Select **Add pin** and tap a surface | Save a camera and note locally. Exchange notes as a separate file for the same model revision. |
| Check room layouts | [Open Plan](MaxLink/docs/inspection.md) and select a level | Adjust the cut height, measure a clearance or tap a named floor to start walking there. |
| Explain building assemblies | Use Section or Explode | Cut along any world axis or separate parts vertically by level. Done restores the model. |
| Check a distance | Select Measure and pick two points | Read a horizontal distance in Plan or a surface-to-surface distance in 3D, in metres or decimal feet. |
| Present a project | [Save views and build a tour](MaxLink/docs/presentations.md) | Use perspective cameras or your own stops, compare finish colors and share a link to the current camera on hosted sites. |
| Reuse surface bakes | [Move an object and sync](MaxLink/docs/sync-and-memory.md) | Check cached maps against the current material, mesh and mapping. Confirm a new render for changed finishes. |
| Reduce texture memory | [Enable Quest optimization](MaxLink/docs/sync-and-memory.md#quest-texture-profile) | Size embedded images for a memory target and review the estimated savings. |
| Bake procedural surfaces | [Plan a bake](MaxLink/docs/surface-baking.md) | Check the exported UV layout, confirm eligible targets and reconnect color, glossiness and metalness. |
| Translate V-Ray finishes | [Enable material translation](MaxLink/docs/materials.md) | Preserve existing maps, recover missing channels, preview coatings and fabric sheen and choose lightweight or transmission glass. |
| Check V-Ray materials | Run the optional [Max panel](MaxLink/docs/max-vray.md#optional-max-panel) | Flags include bitmap connections that disappeared in export and missing UV channels. Rendering uses Babylon.js preview lighting. |
| Prepare a smaller static model | [Run the processor](MaxLink/docs/processing.md) | Weld identical vertices, share geometry data and convert eligible VRayMtl values. |
| Add baked shading | Choose sky visibility or embed V-Ray complete maps | [Refresh or verify a Cycles lightmap](MaxLink/lightmaps/README.md#refresh-or-verify-in-one-command) on a prepared static snapshot. The sky bake runs locally without Max. The optional V-Ray render adapter requires a licensed workstation and live testing. |
| Walk or inspect | Use Orbit, Walk, wireframe, sun and shadow controls | Mesh collision checks are included. Desktop walking does not simulate gravity or stairs. |
| Present on a Quest | Host a [website snapshot](MaxLink/docs/devices.md) over HTTPS and select **VR & phone** | WebXR supports controller teleportation on named floor meshes. |
| Present on a phone | Choose handheld or landscape split view | Touch movement, optional orientation input and fixed 64 mm stereo. Phone stereo tracks rotation only. |

## How the pieces fit

```mermaid
flowchart LR
    A[3ds Max and V-Ray] -->|Khronos export| C[GLB folder]
    A -->|Optional MaxLink panel| B[GLB and review report]
    B --> C
    C --> D[Local Python bridge]
    D -->|Revision or replacement| E[Babylon.js preview]
    D -->|Create Website| F[Static snapshot]
    F -->|HTTPS host| G[Desktop, Quest or phone]
```

**The preview is one-way.** The browser never edits the Max scene. Every Max sync writes a complete GLB. The browser can update eligible meshes, transforms, base colors, roughness and metallic factors in place. Website exports are independent snapshots and only change when you deploy a new copy.

**Keep projects private.** The viewer needs the GLB to render it, so anyone with access to the site can download the model. Publish only the reviewed snapshot folder. Use access controls that cover every file for confidential projects. Never publish your working folder.

## Verification and limits

The automated suite covers synthetic GLBs, processing, browser updates, video capture, simulated phone input and an emulated Quest 3 session. Live 3ds Max 2027.3 export, V-Ray rendering and physical device performance still require project-specific checks. The CPU sky bake approximates local occlusion. It does not solve global illumination. Proxy conversion and playback of imported object animation are outside this release.

- [Quick start and controls](MaxLink/QUICKSTART.md)
- [Design alternatives, sun studies, textures and pinned notes](MaxLink/docs/design.md)
- [Plans, sections, exploded views and dimensions](MaxLink/docs/inspection.md)
- [3ds Max settings, materials and sync on save](MaxLink/docs/max-vray.md)
- [Website delivery, Quest and mobile controls](MaxLink/docs/devices.md)
- [Sync protocol, files and failure recovery](MaxLink/docs/architecture.md)
- [Troubleshooting by symptom](MaxLink/docs/troubleshooting.md)
- [Development, tests and contributing](CONTRIBUTING.md)
