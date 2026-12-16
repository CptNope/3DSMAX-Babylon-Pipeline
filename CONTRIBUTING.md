# Contributing to MaxLink

[Project overview](README.md) · [Architecture](MaxLink/docs/architecture.md) · [Troubleshooting](MaxLink/docs/troubleshooting.md)

## Set up a development checkout

Use Python 3.11+, Node.js 22 or 24, npm and Chrome. The Python bridge uses the standard library. Only the optional Max panel requires Autodesk's embedded Python modules. Use a disposable working copy for tests involving real models.

From the repository root in PowerShell, run

```powershell
Set-Location MaxLink
npm.cmd ci --ignore-scripts
npm.cmd run vendor
npm.cmd test
npm.cmd run test:process
npm.cmd run test:browser
```

The Windows launcher installs production dependencies only. Run the full installation above before browser tests. The suite uses the installed Chrome executable at `C:/Program Files/Google/Chrome/Application/chrome.exe` by default. Set `CHROME_PATH` to the browser executable when needed. Playwright Core does not install a browser here.

For interactive testing, run `python -B bridge.py --no-browser --port 8765` and open [the local viewer](http://127.0.0.1:8765/). Stop with **Ctrl+C**. Leave source files in place while running the optional [Max panel](MaxLink/docs/max-vray.md#optional-max-panel).

## Where to change things

| Area | Entry points |
| --- | --- |
| Max UI, file handoff and callbacks | [MaxLink.py](MaxLink/max/MaxLink.py) |
| Material graph checks and GLB comparison | [material_review.py](MaxLink/max/material_review.py) |
| Adaptive geometry and paired websites | [Geometry processor](MaxLink/geometry.mjs), [Runtime and dashboard](MaxLink/site/geometry.js), [Guide](MaxLink/docs/geometry.md) |
| Bake reuse and Quest memory | [Cache](MaxLink/max/bake_cache.py), [Texture sizing](MaxLink/texture-budget.mjs), [Guide](MaxLink/docs/sync-and-memory.md) |
| Procedural surface baking | [Planner and queue](MaxLink/max/surface_bake.py), [UV checks and bindings](MaxLink/surface-bakes.mjs), [Guide](MaxLink/docs/surface-baking.md) |
| Material translation and bitmap recovery | [Material logic](MaxLink/materials.mjs), [Image processing](MaxLink/material-maps.mjs), [Generated profiles](MaxLink/sample_finishes.py) |
| Geometry and sky shading | [process.mjs](MaxLink/process.mjs), [sky-bake.mjs](MaxLink/sky-bake.mjs), [Max adapter](MaxLink/max/production.py) |
| Public sample generation | [build_demo.py](MaxLink/build_demo.py) and [Pages workflow](.github/workflows/pages.yml) |
| GLB inspection, patch rules, HTTP preview and snapshot creation | [bridge.py](MaxLink/bridge.py) |
| Synthetic Courtyard House fixture | [example.py](MaxLink/example.py) |
| Viewer, loading, camera and revision controls | [viewer.js](MaxLink/site/viewer.js), [index.html](MaxLink/site/index.html), [style.css](MaxLink/site/style.css) |
| Quest, touch, orientation and stereo cameras | [immersive.js](MaxLink/site/immersive.js) |
| Guided playback, viewpoints, color previews and links | [presentation.js](MaxLink/site/presentation.js) |
| Plans, cuts, exploded geometry and dimensions | [inspection.js](MaxLink/site/inspection.js) |
| Presentation styles, environment and recording | [visual.js](MaxLink/site/visual.js), [film.js](MaxLink/site/film.js) |
| Node matching, per-object hashes, layers and comparison rendering | [revisions.py](MaxLink/revisions.py), [audit.js](MaxLink/site/audit.js) |
| Presentation layout, camera correction, exposure and QR codes | [client.js](MaxLink/site/client.js), [presentation.js](MaxLink/site/presentation.js) |
| Solar direction, alternatives, temporary materials and private notes | [study.js](MaxLink/site/study.js), [textures.js](MaxLink/site/textures.js), [pins.js](MaxLink/site/pins.js) |
| Engine modules, bundling, fonts and notices | [engine-entry.mjs](MaxLink/engine-entry.mjs), [vendor.cjs](MaxLink/vendor.cjs), [package.json](MaxLink/package.json) |

When adding a runtime file, include it in the website snapshot and the isolated browser fixture. Update the snapshot test and test serving under a URL subdirectory. Keep runtime dependencies local and preserve their notices. Pin dependency changes in both package files. Recheck transform patch behavior after Babylon upgrades.

## What the tests establish

| Test | Coverage |
| --- | --- |
| [Bridge unit tests](MaxLink/tests/test_bridge.py) | Duplicate revisions, transform changes, binary replacement, failed input, stale reports, cache retention and snapshots |
| [Revision tests](MaxLink/tests/test_revisions.py) | Handle matching, duplicate names, event filtering, interleaved attributes, textures, parent transforms, history and single-model delivery |
| [Visual styles and recording](MaxLink/tests/visual.cjs) | Opaque surfaces, HDR loading, restoration, linework, shot editing, cancelling and decoding recorded frames |
| [Client delivery](MaxLink/tests/client.cjs) | Vertical alignment and depth, automatic fill, saved finishes, branded snapshot, independent QR decoding with jsQR and reopening the encoded URL |
| [Sun calculations](MaxLink/tests/solar.test.mjs) and [design review](MaxLink/tests/study.cjs) | Seasonal direction, north rotation, leap dates, alternatives, shadow casters, finish restoration and separate note imports |
| [Geometry tests](MaxLink/tests/geometry.test.mjs), [paired site checks](MaxLink/tests/test_variants.py) and [browser check](MaxLink/tests/geometry.cjs) | Validate both models, protected geometry and handoffs. Run `node tests/geometry.cjs http://127.0.0.1:8899/` from MaxLink against the generated paired sample served at that address. |
| [Cache tests](MaxLink/tests/test_bake_cache.py) and [memory tests](MaxLink/tests/budget.test.mjs) | Object and world placement, invalidation, mixed plans, real image rebinding, mip estimates and Quest sizing |
| [Processor tests](MaxLink/tests/processor.test.mjs) and [adapter tests](MaxLink/tests/test_production.py) | Static optimization, GLB validation, material mapping, UV binding, per-instance shading and simulated bake queue cleanup |
| [Material unit tests](MaxLink/tests/test_material_review.py) | Fake Max material trees, duplicate names, bitmap loss, UV overrides, texture indices and synthetic GLB parsing |
| [Browser integration](MaxLink/tests/browser.cjs) | Isolated server and inbox, GLB validation, controls, pause and resume, patch reuse, full replacement, invalid input and camera continuity |
| [Device integration](MaxLink/tests/devices.cjs) | Emulated touch, motion access, stereo spacing, Quest 3 WebXR entry and exit, controller detection and teleport feature initialization |
| [Architectural review](MaxLink/tests/inspection.cjs) | Plan projection, walk placement, both unit systems, section direction, restoring mesh transforms, touch input and opening the device menu during a pending sync check |
| [Presentation integration](MaxLink/tests/presentation.cjs) | Play, pause, handoff to the device dialog, color comparison, saving a viewpoint, exporting settings and opening a new snapshot from a copied link |

The tests use synthetic assets. The device tests use IWER in the test browser only. The suite does not verify that a controller can reach a particular floor on hardware, optical comfort, physical frame rate, V-Ray shading or a live Max save callback.

## Before proposing a change

- Run the relevant tests and state which tests you ran. For viewer work, check at least one narrow layout and one desktop layout.
- For exporter changes, report the exact Max, V-Ray and exporter builds. Try manual export, silent sync, a save, Save As and closing the panel on a disposable scene. Verify no unrelated scene is exported.
- For a device change, state which checks used emulation and which ran on hardware. Test the deployed snapshot, including entry, exit and a second session.
- Keep examples reproducible with generated, shareable geometry. Remove client identifiers from screenshots and logs. Do not commit Max projects, GLBs, texture libraries, vendor bundles, credentials or generated websites.
- Inspect `git status --short`, `git diff --cached --stat` and `git diff --cached --check` before publishing. Ignore rules cover common formats and cannot catch every asset or embedded identifier.

## Issue and pull request notes

State the expected result and observed behavior. Give concise reproduction steps, the smallest synthetic fixture, software versions and the affected revision. For a pull request, summarize the change, test evidence, known gaps and any impact on snapshot compatibility. Do not attach confidential files to public discussions.
