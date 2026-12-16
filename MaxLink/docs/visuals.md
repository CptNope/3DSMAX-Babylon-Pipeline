# Present a concept and record a walkthrough

[Open White model](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/#style=white) · [Try Sketch](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/#style=ink&view=1) · [Try HDR studio](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/#style=hdr)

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

## Set up reflections

Choose **HDR studio**. On a phone open **Options** to see **Environment lighting**. Adjust Intensity and Rotation. **Enhance unconverted glazing** temporarily substitutes a low-roughness glass material for transparent PBR surfaces whose mesh or material names contain glass, glazing, window or vitre. Clear it to compare the imported glazing. [Translated glass](materials.md) and materials with active transmission keep their own shading.

The built-in studio is a generated high-dynamic-range panorama with soft lights. It provides lighting and reflections without a visible sky background. To test a specific environment, choose **Open HDR** and select a local Radiance RGBE panorama with a 2:1 aspect ratio, up to 4096 × 2048 and 32 MB. The viewer converts it to 128-pixel cube faces. **Studio** restores the generated environment. Rotation affects the environment independently of the [sun study](design.md#set-the-sun-and-model-orientation).

The browser never uploads your local HDR. **Copy link** includes the style. **Export tour settings** also includes HDR intensity, rotation and the glazing switch. Other browsers start with the generated studio. Environment reflections approximate the surroundings. They do not include a live reflection of nearby rooms.

## Build a camera sequence

1. Choose **Orbit** or **Walk** and use **Save current view** to add any missing camera positions. Place intermediate views along the route, especially at doors and corners.
2. Choose **Edit camera sequence** under Presentation. Narrow screens have the same controls under **Options**. A new sequence starts in tour order.
3. Each row is a shot. Pick its **View**, set **Hold** in seconds and choose how to travel to the next view. **Smooth** eases in and out. **Linear** travels at constant speed. **Cut** jumps immediately after the hold. **Move** sets travel time. The last row only holds.
4. Use the arrows to reorder shots or × to remove a shot without deleting its viewpoint. **Add shot** appends the selected viewpoint. You can repeat a view. Use 2–40 shots and 0.5–15 seconds per hold or move.
5. **Preview** plays from the first shot and returns to your starting camera. Cancel or press Escape to stop. Check for walls and furniture along each segment. The camera travels in straight lines between positions without collision avoidance. Use cuts where a continuous route would cross an obstruction.
6. **Record video** saves a silent clip of the 3D canvas. Keep the tab visible until the download starts. Switching tabs cancels recording. The duration shown is the intended sequence time. Encoder startup and frame rate depend on the browser and device.

Choose **Viewer size** for the current canvas, **HD** for 1280 × 720, **Full HD** for 1920 × 1080 or **4K** for 3840 × 2160. Fixed sizes render in 16:9 and fit inside the viewer with bars when needed. Preview first to check framing. Normal canvas sizing returns after playback, cancellation or recording.

The editor lists formats reported by the browser, including WebM and MP4 where available. The encoder targets 30 frames per second. Actual frame rate, supported resolutions and startup delay depend on the device and codec. Try HD or WebM if a larger capture fails. The export excludes menus, notes, branding and HTML overlays. If the button is unavailable, try a desktop browser with canvas capture and MediaRecorder support.

## Save and share

The camera sequence and **Play tour** are independent. **Use tour order** discards the custom sequence. The editor saves edits in browser storage for this site path and GLB hash. Removing a saved view can remove shots that reference it.

Use [Export tour settings](presentations.md#export-an-entire-tour) to carry the sequence and visual style into a new website. The recipient opens **Edit camera sequence → Preview** to play the custom order. The shared URL captures one camera, style, scheme and finish. It excludes the shot list, private notes, local HDR files and recorded video.
