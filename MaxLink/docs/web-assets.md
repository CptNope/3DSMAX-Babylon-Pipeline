# Web assets and planting

[Open the garden study](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/garden/) · [Processing setup](processing.md) · [Sync and revisions](revisions.md)

Use simple massing objects while designing in Max, or replace a detailed source mesh with a lighter web model. MaxLink changes the exported copy. It stores project assignments privately and applies them again during the next export.

## Try it in the browser

For future original models, see the [concept-to-GLB review workflow](generated-assets.md).

Open **Compare** in the garden study. On a phone, open **Options** first. Select **Before** to see the six massing objects, **After** for the finished terrace or **Changes** to locate a replacement. The web model adds eight shrubs. Choose a camera from the tour menu for a closer look. Expand **Export review → Web assets** for triangle counts.

This example replaces boxes with detailed models. It adds triangles. For a performance improvement, use assets with lower triangle counts and smaller maps than the originals. Compare the report, total GLB size and GPU estimate, then test on the target device.

## Full-screen editor

[Open the Blueprint editor](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#editor=1&view=2) or [open Garden study](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/garden/#editor=1). Choose **Editor** above a model, or **Projects → Open full-screen editor**. The editor fills the viewer window. The expand button also requests browser full screen where supported. Use the Scene and Properties tabs on a narrow screen.

The hierarchy stays open while you inspect objects, place models or try finishes. Select a name to frame it, or use checkboxes to build a group. The properties inspector shows the scaled dimensions along the original axes. Use the camera menu to change viewpoints. **Timeline** opens a docked camera track. Drag a block edge to adjust timing, or use **Undock** and drag the top bar to move the track. **Video** returns to the regular shot editor for recording.

| Shortcut | Action |
| --- | --- |
| W, E, R | Move, rotate, scale |
| F, Shift + click | Focus, toggle selection |
| Ctrl + D, Delete | Duplicate, remove |
| Ctrl + Z, Ctrl + Shift + Z or Ctrl + Y | Undo, redo |
| Ctrl + S | Save or load a project |
| T, Space | Toggle the timeline, play or pause |
| ?, Esc | Show shortcuts, clear selection or exit |

Use Command on Mac. Inputs keep their own keyboard behavior. **History** shows up to 30 object, layout, selection set, shared finish and docked timeline edits. Choose a point to move backward or forward. A new edit clears redo. History resets on reload, on project load and when a new model revision arrives.

**Delete** removes selected editable originals, copies and library placements from your local design. The **Removed** list in the tree restores individual originals even after reload. Downloaded project files retain removals for the same model revision. Restore copies or placements with Undo before closing the session. Building structure and protected navigation elements stay fixed. The source GLB and Max file stay unchanged.

## Edit existing objects

Try [Blueprint House in Edit mode](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=2&assets=edit). Select **Assets → Edit**, then tap an object or choose it from the list. Choosing from the list frames the item. **Focus** returns to it.

- **Move** shows arrows for individual axes and small squares for movement in a plane. **Place on** sets the base on a flat surface. The X and Z fields are horizontal coordinates in metres. Y is elevation.
- **Rotate** shows rings for yaw, pitch and roll around the base. The fields use degrees. **Scale** keeps proportions fixed, from 0.1× to 5×. Dragging a handle counts as one undo step.
- **Duplicate** adds a copy beside the selected object. Copies inherit its pose and finish choices. Reposition them as needed to clear walls and furniture. Use **Delete** to remove one. The local draft supports up to 100 copies.
- Under **Surface**, choose **Entire object** or one part, such as the upholstery of the living room armchair. Pick a **Finish** to override only that selection. Textured options require UVs. **Use scene finish** removes the override. Check your choices in Materials or HDR studio. The separate **Materials** tab still changes the shared finish.
- **Undo** keeps 30 changes per session. **Reset** restores the selected original. **Reset all** removes copies and restores all original objects for this revision.

Blueprint identifies 161 pieces of furniture, decor, fixtures and planting. A small index ties each item to its parts, so the whole armchair moves even though several chairs share fabric geometry. Structural batches, doors and gates stay fixed. Other scenes support uniquely named, separate static mesh leaves with eligible names. Keep furniture separate when exporting. Use **Place** for newly added assets and **Materials** for shared finishes.

Object changes persist locally per revision. They appear in recordings. Max files, baked shadows, published models, copied links and planting JSON stay unchanged.

## Work with groups and snapping

Open [Garden study in Edit mode](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/garden/#assets=edit). In **Scene hierarchy**, search for `Chair` and press **All** to select the matches. Expand a layer or room and check individual objects, or check the folder to toggle its members. The tree lists editable objects, copies and placements. Use **Layers** in the review panel to hide fixed architecture.

- **Multi-select** lets you tap additional objects in the scene. Shift, Ctrl or Command while clicking works too. The last selected object is the pivot. Move, rotate, scale or duplicate the selection together. Other selected objects have small teal markers.
- Name a selection and choose **Save set** to recall it from the tree. Clear the search to see your sets. Check a set to add or remove its members from the selection. **Clear** deselects everything. The × removes only the set.
- **Snapping** has separate grid, angle and scale settings. The pivot snaps and the other members follow it. **Place on** and shelf placement preserve the height of the picked surface. Turn a setting off to make fine adjustments.
- Use **Undo** for the entire group edit. A group containing a library placement supports movement, yaw, proportional scale and duplication. Use **Delete** in Edit or **Remove** in Place to remove a placement. For a group of original objects or their copies, a finish applies to the entire group. Select a single object to edit individual surfaces.

## Save and load an editable project

1. Choose **Projects → Save / load project**, or **Save / load** in the asset library. In a standalone viewer, use the Presentation controls.
2. Name the configuration. **Save in browser** creates a separate local snapshot. **Download JSON** creates a portable `.maxlink.json` file. Review notes are excluded unless you select **Include private review notes**. The file contains object and layer names, branding and sun study coordinates, so review it before sharing.
3. On the same model revision, choose a browser save and **Load**, or choose **Open JSON file**. The viewer validates the model hash and settings and prepares required library assets before applying the configuration. A file with notes replaces the current notes. A file without notes leaves them alone.
4. **Undo load** restores the state immediately before the load in the current session. You can continue editing and save another version. Reopen your named save to restore all settings after a refresh.

The file includes placements and replacement rules, object transforms, copies and finishes, selection sets, snapping, hidden layers, design alternative, camera pose, saved viewpoints, video timing, lighting, sun study settings and presentation options. The base model, external HDR images, recorded videos, undo history and cross-project material matching preferences stay separate. Opening a configuration uses the site's own model and catalog. This does not write to Max or publish the configuration.

## Arrange a layout in the browser

[Open the Garden study with Assets selected](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/garden/#assets=1). In another project, exit presentation mode and select **Assets**. Search by name or a keyword such as `seating`, `terracotta` or `garden`. Filter by type and scroll the thumbnails horizontally on a phone. The four lightweight models load together. Each detailed model downloads on selection or when a saved layout needs it.

| Type | Preset IDs for the browser, Max and processor |
| --- | --- |
| Furniture | `sofa`, `dining`, `coffee`, `armchair`, `bench` |
| Plants | `planter`, `hedge`, `bush`, `cypress`, `shrub` |
| Decor | `lamp`, `vase`, `books`, `bowl` |

The lamp is a decorative model. Add lighting separately in Max. To change a finish on an exported scene material, use the [material catalog](design.md#try-a-textured-surface).

1. **Place** a shrub or seat by dragging the thumbnail onto a level model surface. On a phone, tap a thumbnail, then tap the surface. Orbit or zoom before choosing the model for a clearer view.
2. **Adjust** the selected model with Rotation and Scale. Drag a placed model, or select it from the edit list and use **Move** to pick a new spot. Use **Remove**, **Clear all** or **Undo** to revise the layout. Undo remembers the last 30 changes until you reload or switch projects.
3. **Replace** a family of objects by choosing a thumbnail and entering a name prefix. Try `Chair` and the slatted bench. Check the match count, then select **Apply**. A rule also applies to new matching meshes on subsequent syncs. Select the rule from the edit list to change it or remove it.
4. **Done** leaves the edits visible. Compare temporarily hides the layout to show the original revisions. The draft stays in this browser for the current project and export scope. A static website keys the draft to that model revision. It does not change the public GLB or another visitor's view.
5. **Export layout** downloads `planting.json`. **Import** accepts an exported starter layout and replaces the current draft. Use Undo to go back. To include the design in the next Max export, open the Max panel's **Web assets… → Planting folder** and merge the downloaded rules and substitutions into the project's `planting.json`. Then sync the full scene and build a new website. If the new export already includes those edits, clear the browser draft. A browser draft alone does not alter snapshots, shared URLs or baked lighting.

Prefix matching ignores case and checks a word or numeric boundary. `Chair` matches `Chair west` and `Chair02`, but skips `Chairlift`. The longest matching prefix wins. Explicit per-object assignments take priority in the processor. Structural names such as doors, floors, walls and stairs are excluded. Use unique, single-part mesh names. Browser placement supports 500 objects and 50 prefix rules. Browser previews fit replacements to the original height and use real-time lighting. Always check the processed export for complex hierarchies, scale and material differences.

The following file works in the browser, the project planting folder and the CLI. The positions use world metres with Y up. The browser editor accepts the 14 built-in presets. Use the Max panel or the CLI for private custom GLBs.

```json
{
  "version": 1,
  "rules": [{"node":"Plant entry","preset":"planter","at":[2,0,1],"scale":0.8}],
  "substitutions": [{"prefix":"Chair","preset":"dining","yaw":15,"scale":1}]
}
```

## Assign a replacement in 3ds Max

1. Save the Max file, run **Enable Processing.cmd**, start **Start Preview.cmd** and run the updated [MaxLink.py](../max/MaxLink.py) panel.
2. Select one or more mesh objects with unique exported names. Choose **Web assets…**. Pick a built-in preset or **Local GLB…**.
3. Choose the fit. **Match height** preserves proportions and seats the object at the source base. **Fit inside** preserves proportions within the source box. **Match all dimensions** can stretch the model independently along each axis. **Turn** is the angle around the up axis. **Scale** is an extra multiplier after fitting.
4. Click **Assign selected** and then **Sync now**. Confirm that the result faces the intended direction, sits on the floor and does not obstruct a walkway. Check the report for any missing matches.
5. Move or rename the objects and sync again. The panel resolves saved handles against the current export. To go back, select the objects, choose **Web assets… → Restore selected**, and sync. This clears the assignments and keeps the cached asset files.

MaxLink uses the saved Max file path to scope its private library under `state/assets/`. Moving a file or using Save As creates a separate scope. Deleting and recreating an object can change its handle. The panel requires a unique exported mesh match for each present assigned object. A missing or ambiguous match stops that export, leaving the last good preview available. Deleted objects have no effect while absent. Selected-only exports use only the selected assignments and omit extra planting.

The fit uses mesh vertices and the object's world scale, with the local axis closest to world up treated as vertical. It retains the original node, hierarchy, pivot and transform. The replacement covers that mesh only. Child nodes stay in place. Use upright, non-sheared targets with a usable height. A proxy helper without exported geometry needs a mesh stand-in.

## Add planting independent of Max objects

Choose **Web assets… → Planting folder**. Edit `planting.json` and run a full sync. Use a new, unique name per item. Coordinates are glTF world metres in X, Y, Z order with **Y up**, measured at the base centre. A positive yaw rotates around Y in degrees. Use `scale` to adjust the model's authored size.

```json
{
  "version": 1,
  "rules": [
    {"node":"Tree courtyard","preset":"cypress","at":[5,0,-2],"scale":0.82},
    {"node":"Bench patio","preset":"bench","at":[2,0,-3],"yaw":90},
    {"node":"Shrub entrance","preset":"shrub","at":[-1,0,1],"scale":0.7}
  ]
}
```

Remove a row and sync to remove the item. Use an empty rules list to remove all added objects. For an independent local model, replace `"preset":"bench"` with `"file":"seat.glb"` and place the GLB beside the JSON file. Avoid floor and walkable prefixes for decorative objects. These prefixes designate navigation surfaces.

## Process a GLB without Max

Run the following in PowerShell in MaxLink after [installing the processor](processing.md). Use a fresh working directory.

```powershell
New-Item -ItemType Directory -Path state/garden
python -B -c "import build_demo,bridge,example,pathlib; p=pathlib.Path('state/garden'); example.make(p/'source.glb',dense=True,garden=True); bridge.put_json(p/'assets.json',build_demo.garden_rules())"
node process.mjs state/garden/source.glb state/garden/web.glb --assets state/garden/assets.json --sky --lod
```

CLI rules without `at` replace a uniquely named existing mesh. Use `"strict":true` at the top level to stop on a missing or ambiguous target. Otherwise the processor warns and skips that rule. Accepted fits are `height`, `contain` and `bounds`. Use the preset IDs in the table above.

```json
{
  "version": 1,
  "strict": true,
  "rules": [
    {"node":"Chair east","preset":"armchair","fit":"height"},
    {"node":"Tree massing 0","file":"tree.glb","fit":"contain","yaw":15}
  ]
}
```

## Delivery and limitations

- Local models must be single-scene, static, self-contained GLBs up to 128 MiB, using supported triangle meshes and embedded textures. Avoid linked files, external URIs, compression, skins, animations and morph targets. Imported mesh groups are flattened. Cameras and light nodes are excluded.
- A local assignment copies the chosen GLB into the private project folder and verifies its SHA-256 on each use. To update that model, assign the revised file again. Independent planting files are read on each full export.
- The replacement uses its own materials. Avoid baking the source object if it will be replaced. Complete-map conflicts stop processing. A surface bake on a replaced target is discarded. Sky visibility runs after placement and modulates the new asset's vertex colours. Spatial shading can separate instances. Adaptive detail and texture budgeting run afterward.
- A replacement can require a complete viewer reload when the scene graph or material list changes. Rebuild snapshots and refresh offline lighting after changing the design.
- Only use assets you have permission to distribute. Anyone who can open the website can download the delivered geometry and textures. Inspect the final GLB and credits before sharing. Replacing one object does not remove a material, image or mesh still used elsewhere. Never publish the Max source, staging files, private library or raw project folder.
