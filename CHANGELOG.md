# MaxLink changes

## 0.3.0

[Open the public pavilion](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/) · [Processing guide](MaxLink/docs/processing.md) · [GitHub Pages build](.github/workflows/pages.yml)

- The new optional processor welds identical vertices and shares duplicate data across static meshes. It reports file size, stored positions, node count and placed triangles before and after processing.
- The Max panel can convert basic opaque VRayMtl scalar values. It preserves mapped, refractive and ambiguous materials for manual review.
- A portable CPU bake writes approximate ambient shading into vertex colors. A separate complete-map path embeds a finished PNG on a named UV set with an unlit material.
- The experimental Max adapter requests V-Ray complete maps for selected geometry and performs a full-scene export. Test on a project copy. The queue and color conversion need live renderer verification.
- GitHub Actions generates a clean sample, validates it and deploys to Pages. No artist-side preview folder is published.
- The browser viewer runs Babylon.js. The optional offline sky bake uses Three.js math and a mesh acceleration structure only during processing.

Existing GLB folder workflows remain available. For a local upgrade, close the preview, run **Enable Processing.cmd** and restart the viewer. Update all Max scripts together. Existing hosted snapshots remain independent.

## 0.2.0

Introduced the one-way GLB bridge, revision checks, transform-only patches, optional Max export panel, material diagnostics, desktop walkthrough, WebXR entry, mobile controls, side-by-side preview and static site export.
