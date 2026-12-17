# First walkthrough

Start with the included Courtyard House. This separates browser setup from Max and V-Ray export issues. All paths below are relative to the **MaxLink** folder.

## 1. Check the prerequisites

| Component | Needed for |
| --- | --- |
| Windows and Python 3.11+ available as `python` | Local preview, file watching and website creation |
| Node.js 22 or 24 and npm | Preparing Babylon.js and fonts in a fresh checkout, plus optional scene processing |
| WebGL2 browser | Desktop 3D preview. Chrome is used by the browser tests. |
| 3ds Max 2027.3 with the Khronos exporter | Optional panel workflow |
| V-Ray for your Max version | Opening and reviewing V-Ray scenes in Max |
| HTTPS hosting accessible to the device | Opening an exported project on Quest or a separate phone |

Check your terminal before troubleshooting a model.

```powershell
python --version
node --version
npm.cmd --version
```

You can first [explore the live pavilion](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard) on any supported device. To process your own static GLBs after upgrading or using a prepared ZIP, run **Enable Processing.cmd** once. See the [processing guide](docs/processing.md).

## 2. Start the local preview

Extract the project into a writable directory if you downloaded a ZIP. Double-click **Start Preview.cmd**. The first launch in a fresh checkout uses npm to prepare local runtime files. A packaged copy that already includes `site/vendor/` skips that step.

Keep the console open. On the same PC, enter `http://127.0.0.1:8765/` in your browser. The first run shows **Courtyard House**, **Watching folder**, and a revision number. Later launches can show the last accepted scene instead.

Select **Editor** above the model to open the [authoring workspace](docs/web-assets.md#full-screen-editor). The live revision button lets you pause or resume updates. A paused, docked timeline can stay open while the next revision loads. Save local object edits before changing model revisions. Run **max/MaxLink.py** inside 3ds Max to enable **Sync full scene on save**, then optionally **Also sync after edits settle**. The latter is experimental. Each export takes time on the Max UI thread. The local server listens on this computer only. Share the preview window in a call for remote review.

**Projects** lists the local preview and [public walkthroughs](../README.md#open-a-project-online). Public examples open in a new tab from the live preview. They never receive your GLB. A fresh clone includes the shareable [Blueprint build](blueprint/README.md).

For manual installation or a different port, open PowerShell in **MaxLink** and use

```powershell
npm.cmd ci --ignore-scripts --omit=dev --no-audit --no-fund
npm.cmd run vendor
python -B bridge.py --no-browser --port 8876
```

For that command enter `http://127.0.0.1:8876/`. Run a single bridge per working folder. Stop it with **Ctrl+C** before switching ports.

## 3. Learn the controls

Choose **Present** for a [client walkthrough](docs/client.md). Select **Exit** to return to editing. In **Camera & branding**, set a firm name, enable two-point perspective or adjust exposure. Enable **Keep finishes** for multiple material overrides on the same project.

Use the style menu beside the title for White model, Clay, Sketch or HDR studio. Choose **Edit camera sequence** in Presentation to order shots and record a video. See [visual styles and recording](docs/visuals.md).

For the [design study](docs/design.md), choose **Across the pool**, switch façade options and select **Sun**. On touch devices use **Options** to find the study, textures and pinned notes. The example uses New York until you edit the site settings.

| Control | Action |
| --- | --- |
| Orbit | Drag to rotate, scroll to zoom, right-drag to pan. On touchscreens, drag and pinch. |
| Walk | Use WASD or arrow keys to move. Shift runs. Drag to look or press F to capture the mouse and Esc to release it. Double-click a horizontal surface to relocate. On touch, use the left thumbstick and drag to look. Standard gamepads use the left stick to walk, right stick to look and A to run. |
| Plan | Pick a level and adjust the cut height. Tap a named floor to walk there. |
| Section | Pick X, Y or Z, move the cut and choose Flip to see the opposite side. |
| Explode | Move the slider to separate parts. [Level names](docs/inspection.md#separate-the-building) control grouping in a prepared model. |
| Measure | Pick two surfaces in 3D, or select Plan first for a horizontal distance. Select Done to leave the tool. |
| Reset camera | Reframe in Orbit or return to an outside view in Walk. |
| Sunlight, Cast shadows, Wireframe | Change the local inspection view. These settings do not edit the GLB. |
| Pause sync | Hold the current browser view while new exports arrive. Resume to load the latest revision. |
| Options | On narrow screens, open presentation settings, scene counts and export review. |
| Play tour | Move between viewpoints. Pause, resume or stop the tour at any time. |
| Finish comparison | Choose a material and color. Select the first swatch to restore the source color. |
| Save current view | Store a viewpoint in the browser. See [how to export a tour](docs/presentations.md). |
| VR & phone | Select a starting point and device mode. See [device setup](docs/devices.md). |

The mesh and triangle counts describe the source GLB. Repeated instances and additional rendering passes can make actual drawing cost higher.

## 4. Prove that updates work

You can [try the public comparison](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard#compare=1) first. For your own GLB, the first export is the baseline. After the second accepted change under the same name, open **Compare**. See [how matching works](docs/revisions.md).

You can do this without Max. In a second PowerShell window in **MaxLink**, create two revisions of a synthetic room in an otherwise empty incoming folder. Use a fresh checkout so you do not interrupt another project's preview.

```powershell
python -B -c "from example import make; make('incoming/Practice.glb')"
```

Wait for **Practice** to appear. Rotate the view and zoom in on the orange book on the coffee table. Move it 40 cm by regenerating the same file.

```powershell
python -B -c "from example import make; make('incoming/Practice.glb', 0.4)"
```

The revision should advance, the book should move, and your camera should stay in place. Repeating the second command should leave the revision unchanged. If the viewer missed a revision it can load a complete replacement. A new title resets the camera.

## 5. Bring in your own model

Export a trusted binary GLB with embedded PNG or JPEG images to **incoming**. Disable Draco, Meshopt and KTX2. The newest modified GLB wins even if another file has a different name. Use separate working copies for separate clients. The panel's **Selected objects only** action replaces the entire preview.

- [Set up the Khronos export and optional MaxLink panel](docs/max-vray.md)
- [Create a website and test Quest or mobile](docs/devices.md)
- [Bake diffuse lighting into a static walkthrough](lightmaps/README.md)
- [Recover from a failed export or blank preview](docs/troubleshooting.md)
