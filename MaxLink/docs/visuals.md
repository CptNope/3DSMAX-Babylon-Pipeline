# Present a concept and record a walkthrough

[Open White model](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard#style=white) · [Try Sketch](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard#style=ink&view=1) · [Try HDR studio](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard#style=hdr)

Use the style selector beside the project title. Changes affect only the browser. Keep the same viewpoint while switching styles to discuss massing before finishes.

| Style | Best use | Behavior |
| --- | --- | --- |
| Materials | Verify an export | Uses the GLB's materials and the active finish comparison. |
| White model | Check volumes and daylight | Opaque geometry gets a neutral matte surface. Transparent surfaces keep a light tint. |
| Clay | Read form and shadows | Uses a warm matte surface and a neutral backdrop. |
| Sketch | Explain a concept | Draws visible creases and boundaries over a light model. |
| HDR studio | Review reflections | Adds image-based lighting and an optional glazing override to the existing materials. |

The three conceptual styles temporarily hide finish controls. Return to **Materials** to recover your previous comparison. The preview keeps MaxLink sky shading on the generated pavilion and recognized sky bakes. Masked foliage, glass and other specialized materials can look different under an override.

Sketch skips additional mesh outlines after 150,000 triangles or 600 meshes to bound processing cost. Plan and Section use their own cut lines. Sketch outlines turn off during a phone or Quest session. For a large export, try the [static processor](processing.md) and test on the target device.

## Compare lighting

Open Blueprint House in [Daylight](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=0&light=day), [Golden hour](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=0&light=golden), [Overcast](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=0&light=cloud) or [Evening](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=2&light=evening). Use the lighting menu in the presentation toolbar to compare the same view. In the editor, look under **Preview → Light**. Select **Materials** or **HDR studio** first.

Daylight restores the project's usual sun and sky. Golden hour lowers the sun and warms the direct light. Overcast softens the direct light and increases the sky contribution. **Sunlight** adjusts the strength within a preset. The viewer remembers the preset for a live project and includes it in copied view links and tour settings.

Evening dims the sun, cools the sky and halves the HDR environment strength. These are artistic presets. For a site, date and time, use the [sun study](design.md). The study temporarily takes control of the lights. Closing it restores the preset. A fixed daylight bake pauses outside Daylight.

### Cinematic and live sunlight

[View the dining bay with low sunlight](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=3&render=cinematic&bearing=70&elevation=24&bounce=100). Open **MaxLink render** and choose **Cinematic** on a desktop with WebGL 2 and support for 4096-pixel textures. This preset uses ACES tone mapping, a subtle vignette, separate exposure adjustments for day and evening, and a 4096-pixel filtered shadow map. In **HDR studio**, contact shading uses 24 samples at full resolution in Walk and Orbit. **Studio** keeps the lighter contact pass in Walk. **Review** is the fallback for Cinematic links on touch and Quest builds. Immersive navigation pauses the heavy effects.

1. With the Daylight preset, turn on **Live sunlight**. Cinematic enables it automatically. Studio also offers it on supported desktops. In Blueprint, WebGL 2 devices can adjust sunlight in Review and share it between phones and desktop browsers. Keep **Cast shadows** on.
2. Adjust **Direction** clockwise from the model’s north (−Z) and **Height** above the horizon. These are artistic angles in degrees. In Blueprint, 70° and 24° put the frame shadow across the dining table. Try changing one angle at a time.
3. For a site-based direction, first set location, date, time and north in **Sun study**. Close the study, then choose **Use last Sun Study position**. This copies the direction to the nearest degree. Below-horizon positions are skipped.
4. In Blueprint, set **Indirect light** to 0% to see the base lighting. Try 100% and move the sun to the opposite side of the house. Watch the ceiling above the table and the sides of the window opening. The slider goes up to 180%. Wait for **Live · two diffuse bounces** after a large change.
5. Copy the link to share the quality, sun and bounce settings, or save an editable project. Use **Save PNG** for a still. Lower the quality if the GPU struggles.

The directional light uses real-time shadow mapping against visible geometry. Opaque frames and furniture block light. Transparent panes and transmission glass pass it without simulating colored refraction. On other projects, check that window openings are modeled and that glass exports with transparency or transmission. The controls are active in Materials or HDR studio with Daylight or Golden hour. Overcast and Evening retain their own lighting. The baked base and fixed highlights stay in place.

Blueprint Cinematic estimates [live reflected light](../blueprint/README.md#cinematic-walkthrough) on top of that base. The sun contributes while Live sunlight is active. Sky and fixture contributions change with the light preset. The result can lag behind the direct shadows as you drag. The browser keeps the standard lighting if the worker is unavailable. Use these views for visual comparison. They cannot measure illuminance or reproduce a V-Ray path trace.

### Architectural stills in Blueprint

Choose [Cinematic in the kitchen](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=3&render=cinematic&room=1&area=100&soft=45). Use **Area lights** for the live disk emitters and **Soft shadows** to widen the penumbra as a shadow travels away from its caster. The baked contribution remains when you turn off the live lamps.

For a consistent series, select **Manual exposure** and start at f/4, 1/60 s, ISO 200. Doubling ISO or exposure time brightens the image by one stop. Switching from f/4 to f/8 reduces exposure by two stops. EV100 is calculated as log₂(aperture² × 100 / (seconds × ISO)). These are relative settings for the web renderer. Existing exposure compensation still applies.

**Architectural still · PNG** temporarily raises resolution and accumulates 64 samples, then restores the walkthrough. For full light transport use [the offline Cycles option](../blueprint/README.md#path-traced-stills). See [lighting and capture limits](../blueprint/README.md#architectural-lighting-and-stills) for both modes.

### A stationary Cinematic view

1. [Open the kitchen](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=3&render=cinematic&room=1&transmit=1&samples=16) on desktop. Under **MaxLink render**, choose **Match Max camera**. Stop moving and wait for **Refined · 16 samples**.
2. Under **Environment lighting**, toggle **Room reflections**. Watch the table finish and the steel appliances. In Cinematic a room capture updates after a pause when materials, lighting, doors or nearby objects change. A second camera reflects the scene in one nearby polished surface.
3. Try the sink nook or primary bath. Switch **Glass transmission** off and on to compare the regular transparent material with the view through a thin sheet of glass. The foreground glass can only sample opaque geometry within the camera view.
4. Choose **Refine still view**. For quick reviews try 8 samples. Use 16 or 32 to smooth railings, window frames and reflection detail. Changing the view starts a new accumulation. **Save PNG** repeats this at the chosen resolution. Reduce the resolution or sample count if memory or rendering time is limited.

The shared link and project file retain these controls. Link parameters are `room=0|1`, `transmit=0|1` and `samples=0|8|16|32`. See [the implementation and limits](../blueprint/README.md#reflections-glass-and-progressive-stills).

### Blueprint House interiors

Compare the [kitchen](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=3&light=evening) and [bedroom](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=6&light=evening). In Evening, click **Evening light** to isolate the cool outdoor light. Click **Live light** to restore the warm fixtures. A copied link carries the lighting preset. Add `&baked=0` to start with the bake off.

This house has a second 2048 × 2048 Cycles lightmap. The viewer downloads it on first use, reuses the daylight UVs and switches the pixels in one GPU texture. The published model hash and UV layout tie both maps to this house. The lamps, stove glow and approximate bounce on furniture switch with the evening bake. If the map cannot load, the viewer keeps the live sky and sun. Other projects get the Evening preset automatically and need their own fixture lighting.

Blueprint House also includes a custom procedural cloud sky, woodland edge, meadow grasses, flowers, porch pots and surface variation. These additions belong to the Blueprint walkthrough. They stay outside the source GLB, camera collision and teleportation geometry. Touch devices use fewer blades and flowers and a smaller sky texture.

## Set up reflections

Choose **HDR studio**. On a phone open **Options** to see **Environment lighting**. Adjust Intensity and Rotation. **Enhance unconverted glazing** temporarily substitutes a low-roughness glass material for transparent PBR surfaces whose mesh or material names contain glass, glazing, window or vitre. Clear it to compare the imported glazing. [Translated glass](materials.md) and materials with active transmission keep their own shading.

The built-in studio is a generated high-dynamic-range panorama with soft lights. It provides lighting and reflections without a visible sky background. To test a specific environment, choose **Open HDR** and select a local Radiance RGBE panorama with a 2:1 aspect ratio, up to 4096 × 2048 and 32 MB. The viewer converts it to 128-pixel cube faces. **Studio** restores the generated environment. Rotation affects the environment independently of the [sun study](design.md#set-the-sun-and-model-orientation).

The browser never uploads your local HDR. **Copy link** includes the style and desktop effects. **Export tour settings** also includes HDR intensity, rotation and the glazing switch. Other browsers start with the generated studio.

### Desktop walkthrough lighting

[Visit the Blueprint House living room](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=2) or [open the kitchen](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=3). Blueprint House enables both effects by default. Choose **Tools → Environment lighting** to compare. For your own project, select **HDR studio → Walk** and turn on the effects individually.

- **Contact shadows** uses nearby depth and surface normals to darken narrow gaps between visible surfaces. Look along the sofa cushions and under the cabinets. The short range avoids shading distant architecture. Off-screen objects cannot cast this effect.
- **Room reflections** in Studio and Review captures six cube faces (512 pixels each in Studio, 256 in Review) from the walking camera after a short pause. It supplies nearby scenery to enhanced windows and polished metals. Studio also includes lightweight panes translated from V-Ray. Their tint and index of refraction remain intact. The capture excludes reflective receivers and preserves authored reflection maps. Changing camera stops refreshes the capture, as does walking 3.5 metres and pausing. Studio also checks for a solid collision surface between the previous and current viewpoints after shorter moves. Toggle the option to refresh after editing furniture. Each capture costs additional rendering time. A single viewpoint approximates the room and can misalign nearby objects.
- **Enhance unconverted glazing** uses a clearer, lightly tinted pane with angle-dependent highlights. Translated glass, transmission materials and registered baked emitters retain their own materials.

Contact shadows and room reflections require desktop WebGL 2. Studio and Review use the walking camera. Blueprint Cinematic also supports Orbit. The effects pause during inspection, sun studies, comparisons and immersive sessions. Touch devices and the Quest build keep the lighter path. If navigation slows, disable contact shadows first. Both options are saved with project lighting preferences. Static links accept `contact=0` and `room=0` in the hash for a lighter comparison.

These controls complement the existing baked-light attachment. For portable ambient shading, use the processor's [sky visibility and color transfer](processing.md#sky-visibility).

## Map or record a walkthrough

Open [Blueprint House](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/) and choose **Video** above the scene.

- The built-in Blueprint tour and a fresh video timeline use cuts between the published views so the camera stays out of walls. Select **Use tour order** to reset a previously saved timeline. Save a project first to keep any custom timing.
- **Map walkthrough** opens the floor plan. Select the level, zoom and tap at least two floor positions in travel order. Add stops at turns and on both sides of doorways. Numbered points show the path and its length. **Undo** removes the last point. **Cancel** keeps the previous shot list.
- **Use route** replaces the shot list and appends personal camera views, up to 40 total views including the published ones. Stops face along the route at 1.65 m above the floor. The initial travel time is based on 1.25 m/s, rounded to half seconds. Check the **Preview** before using **Record video**. The camera moves in straight lines and can pass through obstacles. Use cuts for stairs or blocked segments. To free space, select a personal view in the viewer and remove it.
- **Record as I walk** records your movements at viewer size. Start at a Walk viewpoint, choose a format and move normally. Choose **Stop recording** or press Escape to save the silent clip. Switching tabs ends live recording. Long captures use browser memory. Record short takes and keep the window size fixed.

## Edit on the timeline

Choose **Video → Timeline** for a live view above the camera track. Drag the playhead to scrub, click a shot name to jump to its start or press **Play** to watch from the current time. Scroll sideways for longer sequences.

Each shot starts with a darker hold and ends with a lighter camera move. Drag the right edge of either block to retime it in half-second steps. For exact values, edit **Hold** or **Move** below the track. Change the viewpoint or transition for the active shot. The arrow buttons move it earlier or later. A cut has no travel time. The last shot only holds.

**Back to shots** or Escape restores your original camera. The same sequence is ready to preview, record or export in the tour settings. Use the shot list to add and remove shots. Recording starts at the beginning, regardless of the playhead position.

## Build a camera sequence

1. Choose **Orbit** or **Walk** and use **Save current view** to add any missing camera positions. Place intermediate views along the route, especially at doors and corners.
2. Choose **Video** or **Edit camera sequence** under Presentation. Narrow screens have the same controls under **Options**. A new sequence starts in tour order.
3. Each row is a shot. Pick its **View**, set **Hold** in seconds and choose how to travel to the next view. **Smooth** eases in and out. **Linear** travels at constant speed. **Cut** jumps immediately after the hold. **Move** sets travel time. The last row only holds.
4. Use the arrows to reorder shots or × to remove a shot without deleting its viewpoint. **Add shot** appends the selected viewpoint. You can repeat a view. Use 2–40 shots and 0.5–15 seconds per hold or move.
5. **Preview** plays from the first shot and returns to your starting camera. Cancel or press Escape to stop. Check for walls and furniture along each segment. The camera travels in straight lines between positions without collision avoidance. Use cuts where a continuous route would cross an obstruction.
6. **Record video** saves a silent clip of the 3D canvas. Keep the tab visible until the download starts. Switching tabs cancels recording. The duration shown is the intended sequence time. Encoder startup and frame rate depend on the browser and device.

Choose **Viewer size** for the current canvas, **HD** for 1280 × 720, **Full HD** for 1920 × 1080 or **4K** for 3840 × 2160. Fixed sizes render in 16:9 and fit inside the viewer with bars when needed. Preview first to check framing. Normal canvas sizing returns after playback, cancellation or recording.

The editor lists formats reported by the browser, including WebM and MP4 where available. The encoder targets 30 frames per second. Actual frame rate, supported resolutions and startup delay depend on the device and codec. Try HD or WebM if a larger capture fails. The export excludes menus, notes, branding and HTML overlays. If the button is unavailable, try a desktop browser with canvas capture and MediaRecorder support.

## Save and share

The camera sequence and **Play tour** are independent. **Use tour order** discards the custom sequence. The editor saves edits in browser storage for this site path and GLB hash. Removing a saved view can remove shots that reference it.

Use [Export tour settings](presentations.md#export-an-entire-tour) to carry the sequence and visual style into a new website. The recipient opens **Edit camera sequence → Preview** to play the custom order. The shared URL captures one camera, style, scheme and finish. It excludes the shot list, private notes, local HDR files and recorded video.
