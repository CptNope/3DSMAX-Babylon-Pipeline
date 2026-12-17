# Review a revision

[Compare two pavilion designs](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard#compare=1) · [Connect Max](max-vray.md) · [Publish a snapshot](devices.md)

Try **Before** and **After** from the same camera. Switch to **Changes** and choose **Roof inset** in **Locate a change**. The two generated models have one added path slab, one removed bench and 21 modified objects, including the roof inset, table, book and timber fins. On a phone, open **Options** for the revision panel.

## Keep a finish through a rename

1. Save the Max scene. Use unique object and material names. Send the full scene twice to establish a baseline with the current bridge.
2. In the viewer, check **Tracked finishes** in the export report, enable **Keep finishes** and choose a swatch. Save a camera and adjust sunlight.
3. Rename the material in Max on the same objects and sync. The finish stays selected. Try changing a color or roughness in Max and select **Original** to check the latest source value.
4. Close the tab, sync a changed model and revisit the same local address. Check the saved view and lighting. A new Max path or a different export scope opens separate settings.

For single-material mesh nodes, the bridge hashes the sorted set of verified Max owner handles. The override follows that assignment, including a new material substituted on the same owners. Adding or removing a tracked owner creates a different key. Multi-material primitives are excluded from the owner calculation. When no owner can be tracked, the viewer matches unique names instead. Manual GLBs use the filename and title for project identity. Use distinct filenames for unrelated jobs.

The preview stores the palette, personal views, shot list, look, HDR intensity and rotation, glazing setting, sunlight and shadows locally in the browser. A local HDR image must be selected again after reopening. Pins stay revision-specific. New live storage keys keep old title-only settings separate. Export existing reviews before upgrading. A snapshot contains only explicitly exported settings and uses material names. It omits Max handles and assignment keys.

## Verify incremental geometry

1. Open a saved project with the updated bridge and refresh the browser. Keep the same exporter settings and scene scope across revisions.
2. Choose a chair or a roof with a single material. Move vertices without changing its object name, UV channels or material assignments. Sync again.
3. Look for **Geometry updated** in the revision line and check **Updated meshes**, **Geometry transfer** and **Transfer saved** in the export report. Transfer savings compare the two GLB file sizes. They exclude HTTP overhead, Max export time and geometry processing.
4. Verify the new shape, including any instances, in **Compare**. If the viewer reports **Loaded**, it used the complete current GLB. A first visit, changed hierarchy, missed revision or incompatible mesh requires that fallback. A static website always uses the complete snapshot.

On a local copy of Blueprint House, raising the roof ridge by 25 cm sent a 13,232-byte geometry file for a 23,205,792-byte model. The browser retained the original garden geometry and material texture. This example isolates one small mesh. Larger edits, rebaked vertex colors and changes to embedded textures can have very different costs.

## Compare a project

1. Start the local bridge and send a complete GLB. The first accepted revision establishes a baseline.
2. Move one object, change a finish or adjust geometry. Export again with the same project, filename and selection scope.
3. Open **Compare**. Orbit the building and switch between Before, Changes and After. The previous model loads only when you open the comparison. Both versions must fit in memory at once.
4. Select an entry to center the camera on that object. Select **Done** or press Escape to release the earlier model and resume checking for revisions. The bridge continues watching the folder while the browser compares.

| Color | Meaning | What you see |
| --- | --- | --- |
| Green | Added | Current geometry |
| Amber | Modified | Current geometry, with the detected reasons in the list |
| Red | Removed | Translucent geometry from the prior export |

A change behind a wall can be hard to see. Orbit to another side, hide the obstructing layer or switch to Before. Counts include both design alternatives. Select the relevant scheme and make its layer visible before locating an item. Compare in **Materials** with temporary finish overrides cleared when checking source material changes. Comparison uses the Orbit camera. Shadows and sketch outlines pause during comparison.

## Identify objects reliably

The [Max panel](../max/MaxLink.py) matches unique Max node names to unique exported glTF names during each export. For matches it sends the Max node handle and layer in a local report bound to the GLB hash. The bridge uses the handle to recognize the same node after a rename. MaxLink never writes identifiers into the Max scene. The matching uses the [Max node handle](https://help.autodesk.com/cloudhelp/2026/ENU/MAXScript-Help/files/3ds-Max-Objects-and-Interfaces/Interfaces/Node-Interfaces/Node-Interfaces-Documentation/GUID-0BFEF796-5952-48B0-8929-88475F927649.html). Rebuilding a node, merging a scene, changing export scope or changing the project file can invalidate a match.

Manual GLBs and nodes without a matching handle use exact, unique node names. A rename can then look like a removal and an addition. Duplicate or unnamed nodes are excluded from matching. Use stable, unique names, keep the same export settings and compare like scopes. Selection exports compare the exported subsets only. A scope change starts a new history.

The bridge compares static mesh nodes. It checks transforms up the parent chain, vertex attributes and indices, material values, embedded texture data, layer membership and names. These are exported data differences. Welding, triangulation, vertex ordering, unit conversion, or switching processors can register a change even when the design looks identical. Recognized sky bakes exclude their generated vertex colors from the geometry comparison. Animation tracks, skin deformation and arbitrary extension data are outside the comparison.

## Work with layers

Open **Layers** to hide a group or restore it with **Show all layers**. Hidden parts are excluded from picking, collisions, active VR floors, shadow casters and the plan or section tools. Changes are local to the viewer. They do not change the source model.

For manual exports, name a node or parent group `Layer_Furniture__Chairs`, or provide a string in `node.extras.layer`. The Max panel's layer takes precedence, followed by the closest named node or ancestor. Keep Floor and Walkable prefixes on the surface nodes themselves. Place them under a named layer group if needed.

## Automatic updates in Max

Enable **Sync full scene on save** for a saved project. Optionally enable **Also sync after edits settle**. This experimental mode uses [Max's node event system](https://help.autodesk.com/cloudhelp/2021/ENU/3DSMax-MAXScript/files/GUID-7C91D285-5683-4606-9F7C-B8D3A7CA508B.htm) through [Python callbacks](https://help.autodesk.com/cloudhelp/2025/ENU/MAXDEV-Python/files/using_pymxs/MAXDEV_Python_using_pymxs_pymxs_registering_callbacks_html.html). It waits for mouse release, coalesces notifications and schedules one export after a quiet interval. Selection-only changes are ignored. The export runs on the Max UI thread and can pause editing.

Test on a copy. Move a chair, edit a vertex, change a material, then undo. Check each accepted revision. Plug-ins can omit change notifications. Use **Sync now** for an explicit export. Turn off the edit checkbox for save-only updates. Closing the panel or changing projects disarms automatic sync. Live Max and V-Ray verification is still required.

## History and delivery

- **Revision history** keeps up to ten consecutive summary entries for the current project and scope. The preview cache holds only the latest and preceding GLBs. Older entries are summaries. Keep separate source backups for rollback.
- **Export diagnostics** shows size, triangle count, bridge analysis time, matched Max IDs and skipped nodes. Max export time appears when the panel supplies it. Times exclude the folder polling delay, download and browser rendering.
- A normal website snapshot contains only the latest accepted GLB. It omits earlier geometry, the change log, source identifiers and the local report. To publish layer names and node assignments, enable **Include names in website**, export tour settings and create a website using that JSON.
- Visibility is not access control. All layers are still downloadable in the GLB. The public demo deliberately includes a second synthetic model for comparison. Its build never reads the local inbox or revision cache.
