# Review the building in the browser

[Open Courtyard House](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard) · [Quick start](../QUICKSTART.md) · [Prepare a model in Max](max-vray.md)

Try a layout review in the sample. Select **Plan**, then **Measure**. Tap the two sides of the path across the pool. Switch to **Feet** if desired. Select **Measure** again to return to Plan and tap the path to look around from eye level.

The tools use the exported GLB in the local preview and on a hosted website. **Done** or **Escape** clears the inspection. Choosing a viewpoint, starting a tour, opening **VR & phone** or loading a revision also closes it. Pause sync before a long review if the project is still changing. Use **Keep** and save the project to reopen measurements. A viewpoint link does not include your edits.

## Keep review work during live updates

While a measurement is in progress, MaxLink waits to sync. Use **Keep** to retain it or clear the draft to resume. When a revision arrives for the same project, MaxLink keeps your saved measurements, drawing settings, dimension chains and review lights. Opening a different project clears that review state.

Check the positions again when the revision notice appears. Dimensions stay at their original coordinates, so they can miss a wall that moved. If a fixture disappears, its light switches off. Use **Move** to place the light elsewhere. Save a project file before a major design change.

A damaged browser save is skipped so other saves can still open. Importing the same client feedback twice is safe. If an incoming record changes an existing comment or approval under the same ID, MaxLink rejects the batch. Keep both files and compare the records before importing again.

## Recover a session

Open **Save / load project → Automatic backups** to restore or delete a local copy. MaxLink checks for changes every ten seconds and when the tab is hidden or closed. It keeps the three newest readable copies for each project revision in this browser. A return visit offers recovery without applying it. The recovery list shows how many lights, measurements, chains and personal views each copy holds. Use **Back up now** for a checkpoint even when automatic backups are off. **Download selected copy** saves a JSON file without replacing your current edits. **Undo load** returns to the state before restoration. Turn off the checkbox to stop new backups on this device.

Copies include committed project edits and exclude private notes. Simply moving the camera does not trigger a save. Changes since the last successful checkpoint, uncommitted drafts, external HDR files and scene geometry are outside the backup. Playback, VR, sun studies, exploded views and active drags pause checkpoints. Storage can fill up or be cleared. Use **Download JSON** for a portable file and keep the matching model revision.

## Adjust the preview

**MaxLink render → Adaptive resolution** responds to sustained low frame rates while moving. It lowers the drawing buffer in steps to a minimum of 62.5% per side and restores full resolution when the camera stops. Disable it for pixel comparisons. Still exports, recordings and headset sessions use their own sizing.

## Edit saved measurements

In Measure choose Endpoint or Midpoint for strict snapping, or Geometry for the nearest line. A missed strict snap leaves your draft unchanged. A 1 cm grid is available for finer work. **Saved → Edit** changes world coordinates in the measurement's units. The total updates automatically. Choose **Apply** to keep it. Area measurements stay on their plane. This changes the annotation only.

## Test all Blueprint cameras

From MaxLink, serve the generated site on localhost. Substitute the local tour URL below. These checks require Chrome and the repository's npm dependencies.

```sh
npm run test:blueprint-visual -- http://127.0.0.1:8977/blueprint/tour/
node tests/resilience.cjs http://127.0.0.1:8977/blueprint/tour/
node tests/drawings.cjs http://127.0.0.1:8977/blueprint/tour/
```

The camera test reads the entire published camera list. It waits for baked daylight, scene readiness and stable exposure in Review mode at 640 × 360. It checks the rendered canvas for blank frames, compares it against the previous approved set and flags rendering errors. Open `visual-results/report.html` to see the pairs. The folder also contains a JSON report, current images and amplified differences for failed views.

Inspect deliberate visual changes before replacing references. Only a run with `--accept` updates `tests/blueprint-cameras`. Use the public sample for these references. Camera additions, removals and order changes require a reviewed refresh. The dedicated GitHub Actions workflow runs separately from Pages on pull requests and pushes to main.

## Try a design change

- **Material** samples a surface in the model. Change **This part only** on an editable piece or choose **Shared material** to update every use of that finish. Individual overrides win. Choose **Original finish** in the same scope to clear the override. Textured finishes need UV coordinates.
- **Lights** lets you select a fixture or place a free point light or spotlight. Tap a surface to place the first 30 cm from it. Use **Move** to reposition it, or enter world coordinates in metres. Y is height. Compare warm and cool bulbs by changing Kelvin, adjust flux in lumens and use radius to soften highlights. Turn on **Dynamic shadows** for a selected light in WebGL 2. Spotlights use one map. Point lights render six faces, which can cost more on phones. Lights and opaque furniture can move during the preview. Maps pause in VR and revision comparison. The original baked lighting stays in place.
- **Visibility** can hide groups, isolate a layer with **Solo**, or restore everything with **Show all**. Groups depend on the export. Blueprint includes approximate room and storey cuts. Cut planes affect the image only. Leave the cut to walk through the building.
- **?** opens help for the current tool. Use Undo and Redo or Ctrl/Command + Z and Ctrl/Command + Shift + Z for project edits including finishes, lights, layers, kept measurements, objects, notes, views and camera sequence edits. While drawing a measurement, undo works on the current points first. Plan, Section and Explode also have temporary adjustment histories that clear when you leave the tool. Navigation and loading a project are outside this history.
- Save a project to keep your added lights, measurements and visibility settings. The review controls do not edit the source Max scene.

## Aim a fixture

Open **Lights**. Choose a fixture from the list or select **Pick fixture** and tap the fitting. Blueprint exposes 51 named fittings, including ceiling fans with lights. In other static exports the list uses editable object names such as Lamp, Light, Pendant, Downlight or Sconce. The preview source starts at an estimated emitter position based on object bounds. It follows the fitting when it moves. **Move** detaches the source from the fitting. Removing a light removes its preview and leaves the fixture geometry intact.

Choose **Spotlight** and tap **Aim at surface** to pick a target. Pan rotates around the vertical axis, and tilt starts straight down. The beam slider sets the full outer angle from 5° to 120°. Soft edge sets the transition from the dotted inner ring to the outer edge. The guide extends 1.5 metres for reference. Light continues beyond it. The guide is excluded from image and video exports.

Two live preview lights can be on at once alongside the sky and sun. Additional selected fixtures start switched off. Switch a light off before enabling another. Save a project to retain up to 80 preview sources with their settings. Existing emission, baked light and indirect lighting are separate.

## Dimension and print drawings

Open **Drawings** for an orthographic sheet of the current model. Choose a floor and cut height or front, rear, left or right elevation. Front looks toward negative Z. Toggle site and furnishings for supported exports. Blueprint excludes site objects and loose furniture by default. The current layer visibility also applies. Use the zoom buttons or scroll, then drag to pan.

1. Set the paper, orientation, scale, units and project title. Fit selects a scale that leaves room for dimensions.
2. Select horizontal or vertical and choose **New chain**. Pick at least two reference points. Linework snap uses plan intersections and visible projected edges. Use **Cut endpoint** or **Cut midpoint** on a plan section segment, or snap to a 1 cm or 10 cm grid. Choose **Place line** and tap beside the model to locate the chain. Three or more points also show the overall span. Choose **Overall dimensions** for the visible horizontal and vertical extents.
3. Choose **Edit** on a chain. Select a reference and use **Pick on drawing**, or enter its horizontal and vertical coordinates and line position in metres. The orange line previews your edit and the ring marks the selected point. **Apply** recalculates each span. Cancel discards the draft. Printing and SVG export wait until the draft is resolved. Editing an automatic overall dimension converts it to a manual chain. Undo and redo work on the whole change. Save your MaxLink project to keep the drawing settings and chains. Manual references stay at their original coordinates when geometry changes.
4. **Print / PDF** prints one sheet. **Print set** accepts up to 12 selected floors and elevations. Blueprint presets both occupied floors and four elevations. In Chrome choose the matching paper, actual size (100%), no margins and no headers or footers. If the print driver forces one orientation, print portrait and landscape groups separately. Check the scale bar before relying on a printed size.
5. **Save SVG** exports a self-contained sheet. Dimensions, text, borders and plan cut strokes are vectors. Hidden-line surfaces use an embedded raster. These are review drawings derived from exported geometry. Skeletal meshes and thin instances are omitted. Verify dimensions against the source model and drawings before construction.

## Compare designs and collect feedback

1. Frame the room and open **Compare**. Give the current scene a name and choose **Save option**. Return to the scene and change the furniture, finishes, visibility or lighting.
2. Open **Compare** again. Pick a saved **Before** and leave **After** on **Current view**. If you moved, try **Match before camera**. Use the same viewport shape and camera settings for a precise match. Save your proposal under a new name.
3. Compare the captures side by side or use **Wipe** to drag the dividing line when the camera matrices match. **Enlarge** hides the panel. **Swap views** changes which option is under review. Select a saved **After** and choose **Load in 3D** to resume editing it. Use **Undo load** in the project dialog to return.
4. Open **Client review** together or choose **Download review**. The HTML file contains a blank form and the selected images. It includes both views even when the comparison is showing only the proposal. Choose **No comparison** under Before to omit the original. No scene file, existing feedback or private notes are embedded. Check the visible contents before sharing.
5. In a browser, the reviewer enters a name and chooses **Place pin**, then taps the proposal and posts a comment. Replies, requests for changes, approvals and withdrawals are recorded in the history. An approval belongs to that saved After version. Saving another version starts a separate history. Names are self-reported and decisions are informal design feedback.
6. The reviewer chooses **Download feedback** before closing the offline file and sends back the JSON. On the same model revision select that saved After option and choose **Import feedback**. Duplicate entries are ignored. Open **Client review** to see the pins and decisions.

Saved options live in the current browser for this walkthrough and model revision. **Back up designs** downloads the selected versions, project settings, previews and their feedback in a private archive. **Restore archive** can reopen the pair on another device with the same scene. Existing versions are kept. Use **Import feedback** to merge comments. The regular **Project JSON** button exports just the editable configuration. Keep the original model available. Local HDR files must be reopened separately.

## Navigate a plan

**Plan** looks straight down with an orthographic camera. Drag to pan. Pinch or scroll to zoom around your fingers or pointer. The **+** and **−** buttons zoom around the centre. **Fit** recentres the model below the controls. Enter a height between 0.01 and 2.50 m or drag the slider. **Reset** returns the cut to 1.20 m above the selected floor. Geometry below the cut remains visible, including lower storeys through voids.

- Give horizontal meshes names starting with `Floor` or `Walkable`, such as `Floor_Lobby` and `Walkable_Start`. Keep them separate from walls and railings. See [floor naming](max-vray.md#name-walking-surfaces).
- The viewer uses the top of each named mesh's bounding box and groups elevations less than 0.15 m apart. It starts on the level of the largest named surface by horizontal bounding area. Ramps and joined stairs may give misleading elevations. Split them into landings for clearer levels.
- Tap a marked floor to enter Walk at 1.65 m above the hit. Choose a clear spot away from furniture. To continue on a phone or Quest, choose **VR & phone** and **Current walk position**.
- Without named floors you can still inspect a plan relative to the model base and measure in it. Walking from the plan requires a named floor.

## Cut a section

Select **Section**. Choose X or Z for a vertical cut, or Y for a horizontal cut. Drag the slider or enter a world coordinate in metres. Orbit to see the opening or select **Flip** to keep the opposite half. **Reset** centres the cut on the selected axis. Select **Measure** to pick two points on that plane, then select **Measure** again to adjust the cut.

Cut faces remain open. The viewer draws intersection lines on the exposed side, skipping thin instances and materials with alpha below 0.5. If intersecting meshes exceed 300,000 triangles, clipping continues and only the lines calculated within that budget are drawn. Lines are a screen overlay and can appear through foreground objects.

## Separate the building

**Explode** moves separate mesh nodes upward. Drag the slider or enter the overall vertical spread in metres. Enter zero to check the original placement. The default grouping rounds object heights into five bands. Blueprint keeps the individual parts of editable objects together on their storey, including the SUV body, glass and seats. A single merged mesh cannot be separated.

For deliberate storey groups, preserve named parent nodes in the GLB. For example, export this hierarchy.

```text
Level_0_Lobby
  Floor_Lobby
  Glazing
Level_1_Office
  Floor_Office
  Desks
Level_2_Roof
  Canopy
```

With at least two distinct level numbers, each part uses the nearest matching name on itself or an ancestor. Numbers control relative spacing. Untagged parts stay at the lowest group. Keep the Floor or Walkable prefix on walking surfaces by placing the level name on the parent. Check the exported node names if your exporter flattens the hierarchy.

## Check distances, paths and areas

| Mode | What the two picks measure |
| --- | --- |
| **Plan** then **Measure** | Horizontal distance on the selected level, even across empty space |
| **Section** then **Measure** | Distance between points projected onto the active cut plane, even across empty space |
| **Measure** in Orbit or Walk | Straight-line 3D distance between the first pickable surfaces under the two points, including glass |

Drag to move the view between picks. The line follows the camera. **Undo** removes the last point. **Clear** removes both points and a third tap starts another dimension. Choose metres, millimetres, decimal feet or inches.

Verify a known length after export. A 900 mm door opening should measure approximately 0.900 m or 2.95 ft. A large discrepancy can indicate incorrect export scale. For a multi-segment length choose **Path**. **Area** closes the shape from the last pick to the first. Trace the perimeter in order without crossing lines. In 3D the area is horizontal. Use Section for a wall elevation.

Use **Free**, **10 cm grid** or **Geometry**. Geometry looks for a nearby edge or vertex of the hit triangle in 3D, or a nearby cut line in Plan or Section. It may snap to triangulation inside a face and cannot find omitted cut lines. The grid rounds coordinates and can move a point off a surface.

Choose **Keep** to retain a measurement, then **Saved** to review or remove it. Up to 50 measurements of 100 points each can be saved. Marks appear when Measure is open and stay at their world positions when objects move. Use the source model for construction dimensions.
