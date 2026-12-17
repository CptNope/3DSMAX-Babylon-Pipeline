# MaxLink changes

## 0.14.0

- Walk with level WASD movement, mouse capture, a touch thumbstick or a standard gamepad. Quest supports controller teleportation or smooth walking with 30° snap turns.
- Added a [V-Ray tiling tool](MaxLink/docs/materials.md#restore-bitmap-tiling-from-a-vrmat) for restoring base-color UV scale and offset on a single material.
- Added an optional [Cycles diffuse bake](MaxLink/lightmaps/README.md) for compatible static scenes, with geometry checks and a live lighting comparison switch.
- The Pages workflow still builds the generated Courtyard House sample only.

## 0.13.0

[Geometry guide](MaxLink/docs/geometry.md) · [Desktop](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard#performance=1) · [Quest](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/quest/#performance=1)

- Added opt-in distance levels for furniture and planting, plus a Detail_ prefix for small objects that can disappear at a distance.
- Added repeated-shape detection, active triangle counts, browser frame rate, and a ranked list with camera framing.
- Added desktop and Quest website generation from a single preview. The public site includes both builds and their generated previous revisions.
- Run **Enable Processing.cmd** on an existing install to add the pinned meshoptimizer dependency.

## 0.12.0

[Reuse and memory guide](MaxLink/docs/sync-and-memory.md) · [Live demo](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard#view=3&style=hdr)

- Added project-local reuse for verified surface bakes. Object-space finishes can move with the furniture. Planning renders again only for targets that need it.
- Added Quest texture sizing for embedded, recovered and baked images, including a configurable CLI memory target.
- Added texture and geometry estimates to processed exports. Diagnostics-only updates preserve the previous design revision.
- Max integration and physical headset performance still require workstation tests.

## 0.11.0

[Surface baking guide](MaxLink/docs/surface-baking.md) · [Generated marble table](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard#view=3&style=hdr)

- Added an experimental Max workflow that identifies procedural finishes, checks exported UV layouts and lets you confirm the render list before starting V-Ray.
- Added per-object color, glossiness and metalness binding with shared instance isolation, data encoding controls and GLB hash checks.
- Added a command-line dry run and a baked finish report. The public example uses generated maps. Live Max, V-Ray and hardware checks remain outstanding.

## 0.10.0

[Review the finishes](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard#view=3&style=hdr) · [Material guide](MaxLink/docs/materials.md)

- Added channel-level VRayMtl translation with optional direct bitmap recovery, gloss inversion, metal and roughness packing, height and tangent normal conversion, and MikkTSpace tangents for recovered normals.
- Added thin glass options, dielectric reflectance, clearcoat, emission and a per-material report. The Max adapter still needs live testing.
- Added five generated profiles to both versions of the public pavilion. Opaque comparison swatches temporarily replace the base color texture. Original restores it.
- Run **Enable Processing.cmd** when upgrading an existing installation. Texture recovery is off by default.

## 0.9.0

[Compare the pavilion](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard#compare=1) · [Revision guide](MaxLink/docs/revisions.md)

- Added Max node handle matching for uniquely named exported nodes and exact name matching for manual GLBs.
- Added comparison of the last two compatible models, color highlights, object navigation and a ten-entry summary history.
- Added layer controls and export diagnostics. Layer names can be explicitly included in a website review. Earlier models and revision logs stay local.
- Added experimental, opt-in node edit notifications to the Max panel. Each sync still exports a full GLB. Test on a scene copy before using automatic export.

Restart the bridge via **Start Preview.cmd** and reload the optional Max panel. The first export after upgrading establishes a new baseline. Generate a fresh website to use the new viewer.

## 0.8.0

[Client presentation](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard#present=1&upright=1&auto=1) · [Delivery guide](MaxLink/docs/client.md)

- Added a simplified client layout with optional firm-name branding. Snapshots can open directly in this layout.
- Added on-device QR generation for hosted views, two-point perspective and automatic interior fill.
- Added opt-in preservation of several material choices across same-title live revisions and browser reloads.
- Added fixed HD, Full HD and 4K frame sizes and a browser-dependent choice of WebM or MP4.
- Added three Quest rendering profiles with different framebuffer scale requests.

Restart **Start Preview.cmd** to install the updated engine and QR generator. Create a fresh website snapshot to use the new controls. Older tour settings remain supported.

## 0.7.0

[Try Sketch](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard#style=ink) · [Visual styles and recording](MaxLink/docs/visuals.md)

- Added white, clay and architectural sketch previews with reversible material overrides.
- Added a generated HDR studio, local RGBE panorama loading, environment rotation and intensity, and a temporary glazing material.
- Added editable shot order, timed holds, cuts, smooth and linear camera transitions, sequence preview and silent video recording in compatible browsers.
- Added model-specific sequence settings to tour exports and visual styles to shared URLs. Local HDR files stay in the browser.

Restart **Start Preview.cmd** to prepare the updated engine. Rebuild website snapshots to add these controls.

## 0.6.0

[Compare façade options](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard#view=1&scheme=B) · [Design review guide](MaxLink/docs/design.md)

- Added solar direction and a daily playback timeline with manual location, date, UTC offset and north settings.
- Added named geometry alternatives, two façade designs in Courtyard House and UVs for its box geometry. Shared links and tour settings remember the scheme.
- Added three procedural textures and reversible surface previews.
- Added camera-linked local notes with separate import and export for each model revision.
- Grouped sync, export, preview and folder access in the optional Max panel toolbar. Live workstation verification remains open.

Restart **Start Preview.cmd** to refresh the engine and generated example. Existing imported projects retain their files. Export new website folders for the new viewer. Older GLBs can still open without alternative names or texture coordinates.

## 0.5.0

[Explore Courtyard House](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard) · [Architectural review guide](MaxLink/docs/inspection.md)

- Added orthographic floor plans, adjustable cut heights and tap-to-walk on named floor meshes.
- Added reversible X, Y and Z sections, exploded views by height or named level, and point-to-point measurements in metres and decimal feet.
- Replaced the two general Babylon.js scripts with one locally built engine bundle. The uncompressed engine and glTF loader dropped from 9,555,432 to 4,581,236 bytes. Model and texture sizes vary separately.
- Kept device and review controls responsive during status checks. Browser tests now hold a sync request open while opening the device menu.

Restart **Start Preview.cmd** after upgrading. If you build by hand, run `npm ci --ignore-scripts` followed by `npm run vendor` in MaxLink. Rebuild older website snapshots to use the new tools.

## 0.4.0

[Tour the pavilion](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard) · [Presentation guide](MaxLink/docs/presentations.md)

- Added guided playback with five sample stops, manual navigation and reduced-motion support. Walk stops are available as device starting views. Opening the device menu stops playback.
- Viewpoints saved in the browser can be exported to a model-specific JSON file. Drag that file onto Create Website.cmd to include it in a new snapshot. The exporter validates the hash and strips unknown settings.
- Compare base colors on eligible PBR materials without editing the GLB. Hosted snapshots can share the camera pose and active color through a URL fragment.
- Browser tests exercise playback, comparison, local saves, exporting settings, loading the snapshot and opening a shared link.

Restart the bridge after updating. Create a new snapshot to pick up the viewer changes. Existing websites and GLBs remain untouched.

## 0.3.0

[Open the public pavilion](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard) · [Processing guide](MaxLink/docs/processing.md) · [GitHub Pages build](.github/workflows/pages.yml)

- The new optional processor welds identical vertices and shares duplicate data across static meshes. It reports file size, stored positions, node count and placed triangles before and after processing.
- The Max panel can convert basic opaque VRayMtl scalar values. It preserves mapped, refractive and ambiguous materials for manual review.
- A portable CPU bake writes approximate ambient shading into vertex colors. A separate complete-map path embeds a finished PNG on a named UV set with an unlit material.
- The experimental Max adapter requests V-Ray complete maps for selected geometry and performs a full-scene export. Test on a project copy. The queue and color conversion need live renderer verification.
- GitHub Actions generates a clean sample, validates it and deploys to Pages. No artist-side preview folder is published.
- The browser viewer runs Babylon.js. The optional offline sky bake uses Three.js math and a mesh acceleration structure only during processing.

Existing GLB folder workflows remain available. For a local upgrade, close the preview, run **Enable Processing.cmd** and restart the viewer. Update all Max scripts together. Existing hosted snapshots remain independent.

## 0.2.0

Introduced the one-way GLB bridge, revision checks, transform-only patches, optional Max export panel, material diagnostics, desktop walkthrough, WebXR entry, mobile controls, side-by-side preview and static site export.
