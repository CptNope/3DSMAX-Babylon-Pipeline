# MaxLink · 3ds Max to Babylon.js

Review a building in a browser, walk through it on a phone or headset, and compare design revisions. MaxLink watches a local folder for GLB exports from 3ds Max. Re-export under the same project name to keep your camera position.

## Open a project online

**[Tour Blueprint House](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/)** · [Living room at dusk](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=2&light=evening) · [Portfolio and credits](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/)

[![Blueprint House with a painted porch and a brick path](MaxLink/blueprint/approach.jpg)](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/)

| Try MaxLink | What opens |
| --- | --- |
| [Courtyard House](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/) | The full editor with a generated sample. Choose **Walk** or **Play tour**. |
| [Courtyard House for Quest](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/quest/) | Lighter geometry. Choose **VR & phone** in the headset browser. |
| [Garden study](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/garden/#assets=1) | Place furniture and plants. [Browse materials](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/garden/#assets=materials) to try a finish. |
| [Compare revisions](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/#compare=1) | Switch between Before, Changes and After in Courtyard House. |

Choose **Projects** in the top bar to switch examples. Opening a different project loads a new page. Export any layout you want to keep first.

### Which Blueprint House is this?

The public portfolio is a separate web reconstruction of Jay Osborne’s *American Farmhouse*, with visualization direction by Jeremy Anderson. It uses shareable geometry and furnishings. The floor plan, furniture and lighting can differ from the private 3ds Max export. Updating Max does not change this site. The private Studio, Desktop and Quest editions stay on the author’s workstation. [Credits, changes and license](MaxLink/blueprint/credits.txt) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)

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
