# Translate V-Ray finishes for Babylon.js

[Review the generated living room](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard#view=3&style=hdr) · [Max setup](max-vray.md) · [Processing and baking](processing.md)

Start with a wall panel, a pane of glass and a brushed metal handle. Give each material a unique name. Save a V-Ray reference still from the same camera at a known exposure. Check the grain direction, highlight width and color of the glazing before exporting a building.

## Automatic catalog matching

[Open the Garden study](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/garden/#assets=materials&material=oak&finish=-1). Choose **Assets → Materials**. Select a material or tap its surface. **Try** previews the suggested finish, **Original** restores the exported finish, and the arrow advances to the next suggestion. **Keep finishes** retains choices as you change targets. Existing manual choices stay in control during sync.

With **Translate V-Ray materials + optimize** enabled, MaxLink matches each uniquely named VRayMtl to its exported material. It looks for a recognizable family in the name, then ranks catalog variations using the diffuse color and reflection roughness. Glossiness is converted to roughness when needed. For an existing base map it can sample the average color of an embedded JPEG or PNG. It uses the same catalog offline and in the viewer.

| Example source | Suggested result | Export behavior |
| --- | --- | --- |
| SmokedOak_02 | Smoked oak | Eligible for automatic fill when untextured and close in color |
| Navy linen | Indigo linen | Preserves an existing fabric map |
| Limestone | Marble alternative | Review only |
| Oak / Marble | No suggestion | Conflicting families |
| Polished brass | No suggestion | Preserves the metal |

**Fill untextured V-Ray finishes from CC0 catalog** is optional and starts off. Enable it in Max and sync to embed matched base-color and normal images in the staged GLB. The processor retains translated roughness and shares repeated catalog images. Clear the checkbox and sync again to undo that export choice. In the viewer, **Original** always means the current GLB.

Automatic fill requires a **High** match to a mapped finish, normals and consistent UVs. It skips existing base, normal, occlusion and metallic-roughness textures, connected or blocked channels, vertex colors, glass, metal, emissive surfaces, ambiguous identities and bake runs. Generated textures, paint and similar alternatives remain manual previews. See **Export review → Material translation** for the result. The CLI equivalent is `node process.mjs input.glb output.glb --materials profiles.json --catalog`.

### Confidence and material memory

**High** means the family matches directly and the name identifies a particular variation or the measured color is close. **Medium** means the family is clear but the variation is uncertain. **Similar** indicates a substitute or a more distant color. These are rule-based estimates. Inspect a reference still before approving the result.

To reuse a choice, preview a finish on a matched material and select **Remember**. **Update** saves a different choice and **Forget** removes it. Up to 250 suggestions are stored locally per browser origin. The key combines a normalized name, approximate original color and surface properties, base-map presence and the initial suggestion. Matching properties can recur across projects. A saved match changes the suggestion only. Select **Try** to preview it or **Keep finishes** to retain applied choices in this project. Shared links carry applied finishes separately and omit the memory library.

### Physical texture scale and UV checks

MaxLink measures the world-space distance covered by one U and V repeat, including parent and instance scales. It adjusts the color and normal maps together. For example, a single UV square on a 3.66 × 1.83 m panel receives two oak repeats across and one up. The viewer and processor use the same [Poly Haven texture dimensions](https://blog.polyhaven.com/dev-log-09/) from the [listed assets](../collection.txt).

| Photo map | Meters per tile |
| --- | --- |
| Oak veneer | 1.830 × 1.830 |
| Floorboards | 1.942 × 1.942 |
| Linen | 0.271 × 0.271 |
| Marble | 1.500 × 1.500 |
| Brick | 3.000 × 3.000 |
| Grass | 2.510 × 2.510 |

On untextured static panels with missing UVs, optional catalog fill can generate a planar map in the staged GLB. Existing UVs stay intact. The processor skips fill when scales conflict, UVs collapse, the projection is too skewed, or a target exceeds 250,000 triangles across instances. A manual preview can still use existing UVs at their original scale. For a **Review in Max** message, inspect map channel 1 and separate differently scaled objects if needed. The checks measure density and distortion. They cannot detect every overlapping island or decide grain direction.

Matching runs locally. Bitmap recovery can additionally supply recognized words from an approved diffuse filename. Source paths and filenames are excluded from the match report. Ordinary snapshots omit that private report and can still suggest from the exported material names and properties. The [CC0 terms](../collection.txt) cover the catalog assets. A match leaves other embedded images and model rights unchanged. Verify those separately before publishing.

## Restore bitmap tiling from a VRMAT

If a fabric shows giant individual stitches, check the V-Ray bitmap's repeat settings before increasing texture resolution. For an existing GLB with a correctly embedded image and missing repeat settings, run this command from MaxLink before publishing a new snapshot.

```powershell
python -B vrmat_uv.py input.glb corrected.glb --vrmat finish.vrmat --texture "/linen_diff" --material "Linen"
```

Use the exact texture asset URL in your local XML material and the unique material name in the GLB. The tool follows that texture's UVW generator, converts the V offset for glTF, and adds a `KHR_texture_transform` to the base-color slot. It keeps existing images, geometry, and other slots intact. It refuses to overwrite a file or stack transforms. Verify that the target UVs have not already been scaled in the mesh.

Supported mappings use Max channel 1, glTF UV0, repeat wrapping, positive axis-aligned scales and offsets. Bake complex maps, cropping and rotated UVs separately. Check matching normal or roughness maps independently. Keep the VRMAT and original images local.

## In 3ds Max

1. Run **Enable Processing.cmd** in the MaxLink folder after installing or upgrading. Start **Start Preview.cmd**. Open a trusted scene copy, run **max/MaxLink.py** and try **Export with options** once with processing off. Use a static GLB with embedded textures.
2. Turn on **Translate V-Ray materials + optimize**. Choose **Sync now**. Existing base color, metallic-roughness, normal and emissive textures take priority in their slots. The processor can still update other channels. It works on a staged GLB and leaves the Max material graph intact.
3. If the exporter omitted bitmaps, turn on **Recover missing maps from local PNG/JPEG files** and sync again. This permission is separate because MaxLink reads files referenced by the scene. During export it copies eligible images into a temporary folder under `state`. Only needed map slots are embedded. A website recipient can extract any embedded image.
4. Keep **Use transmission glass** off for a first phone or Quest test. Try it on desktop with **HDR studio**. The glazing override leaves translated glass and existing transmission intact. In Studio quality, Room reflections can light translated thin panes from a capture at your current position. Rotate the lighting to check Fresnel reflections, coat and metal. A bright environment is important for reflective materials.
5. Open **Export review → Material translation** in the local viewer. On a phone first open **Options**. Each entry lists applied channels, retained slots and review notes. The complete report is in `incoming/MaxLink.json` under `processing.materials`. A website snapshot omits that report. The public demo carries its own generated example report.

Use **Sync now** with automatic updates off until you know how long an export takes. If a material goes wrong, switch off translation and export again. The most recent unprocessed panel input is also saved at `state/latest-raw.glb` after processing succeeds.

For procedural color, glossiness or metalness, use [Plan surface bakes](surface-baking.md) to check the exported UVs and reconnect individual maps. Use the complete-map path for a fixed lit appearance.

## What carries over

| V-Ray input | Browser approximation | What to check |
| --- | --- | --- |
| Diffuse | Linear base color or an sRGB image at full weight | The panel normalizes Max color components by 255. Verify your color pipeline against a neutral swatch. |
| Reflection glossiness or roughness | One minus glossiness or direct roughness | Data maps use linear red-channel samples. Roughness goes into green and metalness into blue in a single glTF texture. |
| Metalness | Scalar or data map | Use the HDR environment to assess reflected color. Older, reflection-only metals need manual review. |
| Fresnel IOR and reflection color | IOR and dielectric specular factor and tint, or a full-weight sRGB reflection bitmap | A locked IOR uses the refraction value. Review non-Fresnel reflections and fully metallic reflection maps manually. |
| Fabric sheen | Color × amount, with roughness or inverted glossiness. Supports tint and width bitmaps. | Use opaque, nonmetallic fabrics. Existing glTF sheen is preserved. |
| Clearcoat | Coat amount and inverted coat glossiness, each from a scalar or a linear grayscale map | Match the mapping of both bitmaps. Tinted, bumped and optically layered coats need a separate check. |
| Height and normal | A direct bump image becomes a wrapped height gradient. A simple tangent normal wrapper uses the green-channel convention of its source. | Inspect a recessed joint under grazing light. The processor generates missing tangents for recovered maps with MikkTSpace. |
| Self-illumination | Emissive factor, strength and optional image | The surface glows without lighting nearby geometry. Bake indirect light when it matters. |
| Thin refractive glazing | Tinted, double-sided alpha blend by default, or glTF transmission with IOR | The quick mode leaves 12% opacity at full transmission. The transmission mode costs extra GPU work. Both use the rougher of reflection and refraction for the common lobe. |

The processor matches assigned materials after trimming whitespace and ignoring case. Keep names unique across both files. It preserves ambiguous matches, masked surfaces, unsupported material extensions, complex glass, fog volumes and unknown map connections for review. An existing transmission extension is preserved in either mode. A textured glass shader is left with the exporter. Full V-Ray BRDFs, OpenPBR graphs, OCIO transforms, volumetric absorption, procedural maps and displacement need a separate workflow. See [complete-map baking](processing.md#v-ray-complete-maps) for fixed lighting on opaque geometry.

### Direct bitmap recovery

- The panel looks for enabled BitmapTexture, VRayBitmap or VRayHDRI references with readable standard UV coordinates. It expects absolute PNG or JPEG files, explicit Max channel 1, repeat wrapping, positive repeats up to 1024 (including fractions), and optional U and V offsets. The panel converts Max offsets to glTF space before writing the per-slot texture transform. Manual profiles accept an optional two-number `offset` in glTF coordinates. Packed metallic and roughness maps must agree on UV set, repeats and offsets. Bake rotation, cropping, mirrors or real-world scale. Check VRayBitmap placement and color transforms manually. A map wrapper or property missing from your V-Ray version can prevent recovery.
- Color, reflection, gloss, metal, coat, sheen and emission slots require 100% map amount. Direct grayscale bump uses the amount as a scale. Single tangent Normal_Bump and VRayNormalMap wrappers assume DirectX input, honor green inversion and skip combined bump layers. Exporting baked maps manually gives more control.
- Recovered images have a 2,048 px longest-edge limit by default. Alpha is discarded for recovered RGB bitmaps. Supply opacity through the exporter. Roughness and metalness must share mapping. The processor resamples to a common resolution and reuses identical output textures. Every primitive sharing the material needs the target UV set.
- Recovered images are encoded as PNG. Use sRGB source images for color and emission, raw linear grayscale images for data, and raw RGB tangent normals. Use upright, single images up to 64 MiB and 8,192² pixels. The size limit does not shrink textures already embedded by the exporter.

## Reproduce a translation without Max

Run from the MaxLink directory after installing the processor. Choose a fresh trial directory on each run.

```powershell
New-Item -ItemType Directory -Path state/finishes
python -B -c "from pathlib import Path; import example, sample_finishes; p=Path('state/finishes'); example.make(p/'House.glb'); sample_finishes.finishes(p)"
node process.mjs state/finishes/House.glb state/finishes/Review.glb --materials state/finishes/finishes.json --glass light --texture-size 1024
Copy-Item state/finishes/Review.glb incoming/FinishReview.glb
```

The CLI prints the report. Only panel exports and the generated public sample attach it to the viewer. The [generated profiles](../sample_finishes.py) exercise cedar, coated oak, bronze, limestone and glass. To try desktop glass, choose a different output name and `--glass transmission`. Texture limits can be 512, 1024, 2048 or 4096.

For a manual profile, put the JSON array and its images beside each other. Use plain filenames without subdirectories or links. A missing image preserves the corresponding exporter slot. Use zero-based glTF UV indices. Match tiling to exported UVs to avoid applying it twice.

```json
[
  {
    "name": "oak",
    "linearRGB": [0.46, 0.18, 0.06],
    "glossiness": 0.7,
    "useRoughness": false,
    "metalness": 0,
    "ior": 1.48,
    "coat": {"amount": 0.25, "roughness": 0.32},
    "maps": {
      "baseColor": {"file": "oak.png", "uv": 0, "tile": [2, 1]},
      "glossiness": {"file": "oak-gloss.png", "tile": [2, 1]},
      "normal": {"file": "oak-dx.png", "flipY": true, "scale": 0.7, "tile": [2, 1]}
    }
  }
]
```

Use either `roughness` or `glossiness` and either `height` or `normal`. Other supported map keys include `metalness`, `emissive`, `specularColor`, `coatAmount` and `coatGlossiness`. Set `flipY` for a DirectX normal map. Use linear RGB triples for `specular` and `emission`, with optional emission `intensity`. For plain glass set metalness to zero, supply IOR and add a `glass` object with `transmission`, `roughness` and RGB `tint`.

### Varnish and reflection maps

With bitmap recovery enabled, MaxLink checks the VRayMtl slots `texmap_reflection`, `texmap_coat_amount` and `texmap_coat_glossiness`. In a manual profile you can add these entries inside `maps` while keeping the scalar `coat` object above.

```json
{
  "specularColor": {"file": "reflection.png", "tile": [1, 1]},
  "coatAmount": {"file": "varnish-mask.png", "tile": [2, 1]},
  "coatGlossiness": {"file": "varnish-gloss.png", "tile": [2, 1]}
}
```

A full-weight image replaces the constant in that channel. Reflection color uses `KHR_materials_specular` with its own UV transform. The coat uses one linear texture with amount in red and one minus glossiness in green. The processor resizes the masks to a common resolution. Supplying only one mask keeps the other scalar. The report counts the packed coat as one added texture and names each applied channel.

The exporter’s existing glTF layers take priority. Missing images, unsupported map strengths or incompatible coat UVs leave that layer alone and add a review warning. Check mask polarity, color space and the width of highlights against the source. Use only cleared or replacement images in public builds. Recovering a local bitmap does not grant permission to distribute it.

### Fabric sheen maps

For a woven fabric, enable direct bitmap recovery and supply an sRGB color map in the V-Ray sheen color slot. For the width of the highlight, use one linear grayscale map in the sheen roughness or glossiness slot. Set the map multipliers to 100%. The separate sheen amount stays a uniform value. Bake complex blends, mapped amounts and nonstandard UVs first.

A manual profile can supply a `sheen` object such as `{"color":[0.3,0.3,0.3],"roughness":0.7}` alongside `maps`. Use the keys `sheenColor` and either `sheenRoughness` or `sheenGlossiness` in `maps`. With mapped color, the three factors scale the RGB tint. The Max adapter sets them to the scalar fibre amount. A missing optional channel keeps its scalar. The processor packs color and linear roughness into RGB and alpha of one PNG for `KHR_materials_sheen`. A gloss map is inverted. Both maps need the same UV channel, repeats and offsets. A failed read or a mismatch flags the layer for review. Check the result at a grazing angle under HDR light.

## Reference checks

The Max adapter is experimental. Automated tests use simulated Max objects, generated images and GLBs. Validate your installed renderer and exporter against a V-Ray still. Compare under similar lighting and record color management, texture scale, Max and V-Ray versions, export time, GLB size and target-device frame rate.

See Chaos's [VRayMtl parameters](https://docs-chaos.atlassian.net/wiki/spaces/VMAX/pages/113586760/VRayMtl) and [normal mapping conventions](https://documentation.chaos.com/space/THEORY/116719716/Bump%20and%20Normal%20Mapping%20in%20V-Ray), Autodesk's [UV generator](https://help.autodesk.com/cloudhelp/2015/ENU/MAXScript-Help/files/GUID-BD6C5537-7314-4A1B-940C-32E471045621.htm) and [Normal Bump](https://help.autodesk.com/cloudhelp/2019/ENU/3DSMax-MAXScript/files/GUID-60B37B83-ACBD-40A7-83A3-C1EC7400326F.htm), and Khronos's [transmission](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_materials_transmission/README.md) and [specular](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_materials_specular/README.md) specifications.
