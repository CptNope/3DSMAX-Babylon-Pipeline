# MaxLink · 3ds Max to Babylon.js

**[Explore the MaxLink overview](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/overview/)** · [Review tools](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/overview/#tools) · [Possible expansions](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/overview/#future)

Review a building in a browser, walk through it on a phone or headset, and compare design revisions. MaxLink watches a local folder for GLB exports from 3ds Max. Re-export under the same project name to keep your camera position.

**[Live review](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/overview/#live)** follows exports from a current Max project on the design computer. [Client sharing](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/overview/#sharing) explains when to present on a call, send rendered views or publish a separately cleared 3D snapshot.

[Search the asset library](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/library/) · [See the new driveway](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=8) · [Studio and path-traced stills](MaxLink/blueprint/README.md#rendering-and-cameras)

## Open a project online

**[Walk through Blueprint House](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/)** · [Kitchen](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=3) · [Living room at dusk](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=2&light=evening)

| Try MaxLink | What opens |
| --- | --- |
| [Courtyard House](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard) | The full editor with a generated sample. Choose **Walk** or **Play tour**. |
| [Courtyard House for Quest](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/quest/) | Lighter geometry. Choose **VR & phone** in the headset browser. |
| [Garden study](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/garden/#assets=1) | Place furniture and plants. [Browse materials](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/garden/#assets=materials) to try a finish. |
| [Compare revisions](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard#compare=1) | Switch between Before, Changes and After in Courtyard House. |

The public site opens Blueprint House by default. Choose **Projects** in the top bar to switch examples or open **MaxLink overview**. Opening a different project loads a new page. Export any layout you want to keep first.

### Full-screen editor and live review

[Edit Blueprint House](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#editor=1&view=2) · [Edit Garden study](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/garden/#editor=1) · [Shortcuts and timeline](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/overview/#editor)

Use **Editor** to keep the hierarchy and inspector beside the model. Delete editable original furniture or new assets, restore removed originals and use History to undo or redo changes. Choose Timeline to dock the camera track. [Live review](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/overview/#live) follows GLB exports on the design computer. Published examples are snapshots.

## Save an editable project

[Open the Garden editor](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/garden/#assets=edit), search the hierarchy for `Chair` and choose **All**. Move the pair together using **Snapping**. Choose **Projects → Save / load project** to keep named versions locally or [download and reopen the configuration](MaxLink/docs/web-assets.md#save-and-load-an-editable-project) on the same model revision.

### Blueprint House

[Edit the living room](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=2&assets=edit) to try [3D handles, copies and per-object finishes](MaxLink/docs/web-assets.md#edit-existing-objects). Choose **Done → Video → Timeline** to [scrub and retime the camera path](MaxLink/docs/visuals.md#edit-on-the-timeline).

The web build uses architectural measurements, furniture placements and 13 cameras from the 3ds Max scene. It generates the house and substitutes shareable furniture and materials. Choose **Walk** and approach a door or garden gate to open it. [How the rebuild works](MaxLink/blueprint/README.md)

Adapted from Jay Osborne’s *American Farmhouse*. Visualization direction by Jeremy Anderson. [Credits and changes](MaxLink/blueprint/credits.txt) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)

## Preview your own model on Windows

1. Install Python 3.11+ and Node.js 22 or 24 with npm. Use a WebGL2 browser.
2. [Download the project ZIP](https://github.com/CptNope/3DSMAX-Babylon-Pipeline/archive/refs/heads/main.zip), extract it and open **MaxLink → Start Preview.cmd**. The first start downloads dependencies. Keep the console open.
3. Put a self-contained, uncompressed GLB in `MaxLink/incoming/`. MaxLink opens the most recently modified GLB. Press **Ctrl+C** in the console to stop.

The preview address `http://127.0.0.1:8765/` works on the PC running the preview. For a phone, headset or client, use one of the public examples above or [publish a reviewed snapshot](MaxLink/docs/devices.md) over HTTPS. Anyone with access to a hosted walkthrough can download its assets.

## Find a guide

| I want to… | Read |
| --- | --- |
| Get started or fix a blank preview | [Quick start](MaxLink/QUICKSTART.md) · [Troubleshooting](MaxLink/docs/troubleshooting.md) |
| Export from Max and keep revisions | [Max panel and V-Ray](MaxLink/docs/max-vray.md) · [Revision history](MaxLink/docs/revisions.md) |
| Improve finishes and lighting | [Material translation](MaxLink/docs/materials.md) · [Lighting](MaxLink/docs/visuals.md) · [Baking](MaxLink/lightmaps/README.md) |
| Place furniture or generate assets | [Asset library](MaxLink/docs/web-assets.md) · [Generated assets](MaxLink/docs/generated-assets.md) |
| Share with clients | [Presentations](MaxLink/docs/presentations.md) · [Client delivery](MaxLink/docs/client.md) · [Quest and phone](MaxLink/docs/devices.md) |
| Explore the pipeline | [Feature guide](FEATURES.md) · [Architecture](MaxLink/docs/architecture.md) · [Processing](MaxLink/docs/processing.md) |

[Release notes](CHANGELOG.md) · [Development and tests](CONTRIBUTING.md)
