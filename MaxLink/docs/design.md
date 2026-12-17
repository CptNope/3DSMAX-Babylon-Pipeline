# Run a design study

[Open the pavilion](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard) · [See the bronze alternative](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard#view=1&scheme=B) · [Review plans and sections](inspection.md)

Start with **Across the pool**. Select **Sun**, set the time to late afternoon, then switch between **A · Timber fins** and **B · Bronze louvers**. Watch the front of the pavilion without moving the camera. Use **Options** to reach the design controls on a phone or tablet.

## Prepare design alternatives

Export one GLB with common geometry and one set of mutually exclusive options. Give each alternative a code and a label in the Max node name. For example, use these two parent nodes with their own children.

```text
Floor_Common
Scheme_A_Timber_fins__Facade
  Timber screen
  Floor_DeckA
Scheme_B_Bronze_louvers__Facade
  Louver frame
  Floor_DeckB
```

Use the prefix `Scheme_`, a code of 1–16 letters or digits, an underscore, a label up to 60 characters, then two underscores and an optional part name. Underscores in labels become spaces. The first label for a given code wins. Use distinct codes and keep option groups separate from each other. The viewer sorts codes alphabetically and shows the selector when it finds at least two. Put a prefix on each mesh if the exporter flattens parent groups. Name walkable floors under a scheme parent so they retain their [floor prefixes](max-vray.md#name-walking-surfaces).

Switching replaces the visible parts, updates shadow casters and refreshes the list of usable floors. It keeps your camera in place, so start at a point shared by both layouts. Switch schemes before entering a device session. The [sky bake](processing.md) uses only common geometry to block ambient light. Its shading stays fixed as you switch.

**All alternatives are in the GLB.** Hiding one doesn't remove it from the download. Export separate models if recipients should see different confidential options. The file statistics count all alternatives.

## Set the sun and model orientation

1. Select **Sun**. Drag the timeline in five-minute steps or play a day. The gold curve shows the sun's height through the day. The readout shows local time, altitude and azimuth measured clockwise from true north.
2. Select the site and date on the timeline. The example starts in New York on June 21, 2026 with UTC−4. The viewer never requests your device location.
3. Enter a date, signed latitude and longitude in degrees, and the UTC offset in hours for that date. South and west are negative. For daylight saving changes, adjust the offset yourself. A study uses one offset for the entire day.
4. Enter true north clockwise from the top of Plan. Use 0° for north at the top (−Z), 90° for north to the right (+X). Apply, then adjust **Sunlight** and **Cast shadows** under Preview as needed.

For small models the study enables shadows automatically. For larger projects check **Cast shadows** explicitly. Closing the study restores your previous shadow setting. Tours, inspection tools, device entry and revision changes end the study. Coordinates and solar settings stay out of links, notes and tour files.

The viewer approximates the sun direction using [NOAA's general solar position equations](https://gml.noaa.gov/grad/solcalc/solareqns.PDF). Direct light turns off below the geometric horizon. Preview sky brightness is illustrative. Baked lighting stays fixed. Use a calibrated analysis tool for daylight, energy or regulatory calculations.

## Try a textured surface

[Open the material catalog](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/garden/#assets=materials) or choose **Assets → Materials**. Tap an exported surface or choose its name in **Apply to**. This affects all objects sharing that material. Search by name, type or keyword. Try `linen`, `floor` or `green`. Tap a swatch to preview it and **Original** to restore the source.

The 30 choices include five paint colors, three generated textures and twenty-two finish variations derived from six sets of base-color and normal maps. Tints and roughness distinguish the variations. The [collection credits](../collection.txt) travel with each build. Run `npm run vendor` after updating a local checkout to expand the self-hosted CC0 pack into `site/vendor`.

The material must be eligible for [finish comparison](presentations.md#compare-colors). Textures require glTF TEXCOORD_0 on every mesh sharing the material, usually Max map channel 1. Check UV scale and seams in Max. Without UVs you can still preview paint. To edit a newly placed model's materials, include it in the processed export first.

Enable **Keep finishes** to retain choices while switching targets. Copied view links and exported tour settings carry the finish IDs. A static site starts from the published settings or shared link on reload. The separate layout JSON stores models and replacement rules. Previewing a finish leaves your source materials in Max unchanged.

## Collect feedback

Select **Add pin** and tap a surface. Write up to 500 characters and choose **Save note**. Tap a marker to reopen it, or expand **Notes on this device** and choose an entry. Opening a note restores its camera and scheme. Markers project onto the screen and can show through an intervening wall. They are hidden during inspection, tours and phone sessions.

- The browser stores up to 80 notes per site path and exact GLB revision. A different model hash opens a separate list. Save a notes file before changing revisions or clearing browser data.
- **Export notes** downloads `maxlink-notes.json` with text, model hash, positions, camera views and scheme codes. Treat it as project information. Send the file separately to a reviewer who has the same GLB.
- **Import** merges matching notes, skips exact duplicates and rejects files for other revisions. Editing a note on two devices can create two entries when merged. There is no live multi-user sync.
- Comments stay out of the website, shared URLs and tour settings. Anyone using the same browser profile can access locally stored notes.
