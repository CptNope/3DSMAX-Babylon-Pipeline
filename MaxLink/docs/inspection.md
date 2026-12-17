# Review the building in the browser

[Open Courtyard House](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard) · [Quick start](../QUICKSTART.md) · [Prepare a model in Max](max-vray.md)

Try a layout review in the sample. Select **Plan**, then **Measure**. Tap the two sides of the path across the pool. Switch to **Feet** if desired. Select **Measure** again to return to Plan and tap the path to look around from eye level.

The tools use the exported GLB in the local preview and on a hosted website. **Done** or **Escape** clears the inspection. Choosing a viewpoint, starting a tour, opening **VR & phone** or loading a revision also closes it. Pause sync before a long review if the project is still changing. Measurements and temporary geometry stay in the browser and are excluded from saved viewpoints, shared links and website exports.

## Navigate a plan

**Plan** looks straight down with an orthographic camera. Drag to pan and use the wheel or the **+** and **−** buttons to zoom. The cut starts 1.20 m above the selected elevation. Adjust it between 0.01 m and 2.50 m to expose furniture or openings. Geometry below the cut remains visible, including lower storeys through voids.

- Give horizontal meshes names starting with `Floor` or `Walkable`, such as `Floor_Lobby` and `Walkable_Start`. Keep them separate from walls and railings. See [floor naming](max-vray.md#name-walking-surfaces).
- The viewer uses the top of each named mesh's bounding box and groups elevations less than 0.15 m apart. It starts on the level of the largest named surface by horizontal bounding area. Ramps and joined stairs may give misleading elevations. Split them into landings for clearer levels.
- Tap a marked floor to enter Walk at 1.65 m above the hit. Choose a clear spot away from furniture. To continue on a phone or Quest, choose **VR & phone** and **Current walk position**.
- Without named floors you can still inspect a plan relative to the model base and measure in it. Walking from the plan requires a named floor.

## Cut a section

Select **Section**. Choose X or Z for a vertical cut, or Y for a horizontal cut. Move the slider through the full model bounds. The readout gives the world coordinate in metres. Orbit to see the opening or select **Flip** to keep the opposite half.

Cut faces remain open. The viewer draws intersection lines on the exposed side, skipping thin instances and materials with alpha below 0.5. If intersecting meshes exceed 300,000 triangles, clipping continues without the line overlay. Lines are a screen overlay and can appear through foreground objects.

## Separate the building

**Explode** moves separate mesh nodes upward. The slider controls the overall vertical spread in metres. The default grouping rounds mesh centre heights into five bands, so trees and furniture may separate with the structure. A single merged mesh cannot be separated.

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

## Check a distance

| Mode | What the two picks measure |
| --- | --- |
| **Plan** then **Measure** | Horizontal distance on the selected level, even across empty space |
| **Measure** in Orbit or Walk | Straight-line 3D distance between the first pickable surfaces under the two points, including glass |

Drag to move the view between picks. The line follows the camera. **Clear** removes the dimension and a third tap starts another. The unit selector shows metres or decimal feet.

Verify a known length after export. A 900 mm door opening should measure approximately 0.900 m or 2.95 ft. A large discrepancy can indicate incorrect export scale. Picks have no edge or vertex snapping. Use the source model for construction dimensions.
