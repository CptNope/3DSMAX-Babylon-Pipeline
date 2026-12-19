# Blueprint House

[Open the walkthrough](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/) · [Design, asset credits and license](credits.txt)

If the 3D view is slow to start, try [lighter graphics](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/?start=light#render=review&cast=0&beams=0&room=0&contact=0&samples=0) or [watch the video](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/overview/tour.mp4). Lighter graphics disables live shadows and desktop effects. It still downloads the same 45 MB house. The hosted viewer shows download progress while loading its scripts, checks the model size, and offers a retry if the transfer fails or stalls for 45 seconds. Run `node tests/startup.cjs <tour-url>` against the built tour to check recovery.

The published example follows the measured 3ds Max adaptation of Jay Osborne’s *American Farmhouse*. The build reconstructs walls, openings, millwork, stairs, roofs and the fence from dimensions and planar sections. It uses the positions and sizes of furniture to fit original generated models, CC0 assets and new procedural geometry. Objects without a replacement can be omitted. V-Ray shaders, vendor textures and furniture meshes remain on the authoring workstation.

## Furnished edition

The public entry point opens this house. [Courtyard House](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard) retains the revision comparison. This is a new GLB revision. Browser layouts and saved project files are tied to the model hash.

The [prop schedule](props/catalog.json) lists approved source hashes and placement rows. Each row gives the editor label, east and north coordinates, base elevation, width, depth and height in inches, then yaw in degrees. The two CC0 decor models come from the vendored collection. The library also includes 37 generated models. The upstairs guest room uses its own modeled platform bed and black swing-arm fixtures in place of three generated placements. The other guest room retains the sage bed. The range and refrigerator include rebuilt metal panels and separately editable hardware. The same assemblies are available in the library downloads. Eight fitted curtains have separate cloth and rod finishes. The sofas have a separate finish for their loose accent cushions. The primary duvet uses a shaped fabric surface over the measured bed. They can be moved, duplicated, hidden and refinished through the hierarchy.

After validating the base snapshot, [furnish.mjs](furnish.mjs) replaces the original placeholders, compacts their vertex batches and shares repeated meshes. [details.mjs](details.mjs) builds the custom furniture and joinery, including a recessed basin and angled window frames from [measured spans](corner.json). The build validates the new GLB and compares every baked receiver’s transform, triangle indices, positions and normals before reusing the lightmaps. [Clapboard fitting](clapboard.mjs) trims 43 straight opening panels to the wall edges and sets 34 jambs slightly proud of the siding. The build checks those counts and the receiver layout, then blends up to five texels on either side of the former overlaps in the published daylight and evening maps. It preserves the source bakes. Lighting baked into fixed surfaces does not follow moved furniture. The stove surround and flue are approximations of the latest saved project.

[Exterior repairs](roof.mjs) wrap the sunroom window aprons and heads with continuous clapboard. The corner boards cover the splayed frame edges. The garage and sunroom meet at a sloping end board with folded flashing. Twelve garage wall caps stop inside the zinc roof. These small adjustments retain the existing lightmap charts and vertex order. The sunroom courses share the siding material and use the neutral lightmap sample. The gutters use sloped offsets at eight downspouts.

Run `node tests/exterior.mjs <built-tour-directory>` to check the exported geometry. It tests the sunroom window openings, siding alignment, roof junction, gutter clearance and both slopes of the garage.

To prepare a newly reviewed textured model, run `node blueprint/prepare-prop.mjs INPUT.glb NAME OUTPUT.glb 5000 512`. Check the result from several sides and in the actual room. Update the source hash and schedule only after checking provenance and scale. This step is separate from publishing.

## Rendering and cameras

Open **MaxLink render** in the review panel or the full-screen inspector. **Studio** applies a highlight roll-off and contrast adjustment and increases the desktop room probe to 512 pixels. Choose **Walk** and turn on HDR studio and room reflections for the probe. The Blueprint build adds soft contact shadows. During Walk, the contact pass reconstructs each surface from its depth and the camera projection, including the tilt used to keep verticals straight. This keeps flat walls from shadowing themselves as you turn or look up. Run `node tests/contact-shadows.cjs <tour-url>` to check a plain wall from five angles and verify that an adjoining wall still casts a contact shadow. Studio defaults on for Blueprint on desktop WebGL 2. Studio and Cinematic apply edge filtering with or without contact shadows. The sky reflection uses progressively smaller texture levels, and fine bark detail fades at a distance. A short camera move across a wall or pane updates the room reflection at the next pause. A single room probe still approximates reflections on curved surfaces and at grazing angles. **Review** keeps the standard response. Use **Save PNG** for a clean canvas at up to 3× the current pixel dimensions, limited by device capabilities, 4096 pixels on the long edge and 9.4 megapixels.

Select a named stop, then **Match Max camera** to recall the measured viewpoint and field of view. The normal walkthrough adjusts some stops for navigation. Vertical correction, framing on narrow displays, display color, glass and generated finishes can differ from offline renders. Quality and sun angles are saved in editable projects and shared view links. Matching a recorded lens is a session override.

[profiles.py](profiles.py) selects 30 reviewed mappings and 13 camera records from a private capture. Run `python -B blueprint/profiles.py CAPTURE OUTPUT.json` outside the publishing folder and review the numeric result. [translation.mjs](translation.mjs) uses the shared V-Ray translator for color, roughness or glossiness, metalness, IOR, specular response, clearcoat and lightweight glass. Existing approved maps take precedence. The SUV clearcoat mask is derived from the generated body paint. The public export contains no proprietary texture trees or vendor geometry. The 48 light positions and powers are a lighting design for the reconstruction, not an extraction of every V-Ray light or exposure setting.

[finishes.mjs](finishes.mjs) adds web-authored detail on top of the reviewed values. The zinc profile uses an estimated 16-inch pan width, with the folds aligned down each pitch. The maple tabletop uses the approved oak veneer as a grain source, with variation in stain and roughness. A generated aggregate pattern ties the quartz counters together. These are visual approximations. The public build does not import private V-Ray bitmaps.

### Daylight and surface review

The Blueprint Studio and Cinematic defaults use a sun bearing of 157.5° clockwise from north and elevation of 40°. The other sample projects keep their original lighting. The direction controls, shared links, project settings and site study still take precedence. On desktop the porch gets less automatic exposure compensation than an interior. Exposure changes continuously when walking through the entrance. Turn off adaptation or use manual exposure to evaluate fixed lighting.

- In the daylight aerial, orbit around the eaves. The folded zinc map varies roughness across the pans. A sky reflection responds to the viewing angle and sun direction in Studio and Cinematic with baked lighting. It approximates the sky without a second scene capture.
- Inspect the garage apron at walking height. [Site finishes](site-finishes.mjs) creates repeating color and normal maps for grass, asphalt and concrete plus roughness maps for paving. The material scale is in metres. The editable drive and apron retain their original geometry.
- At the guest bedroom stop, match the camera to check the low walnut platform, cotton bedding, black articulated wall lamps and the sunlight from the window. The bed and both lamps have separate hierarchy rows. The original lamp remains in the downloadable library.
- In Evening, check the garage doors. A warm light pattern stands in for the three bell lights outside the interactive bounce grid. The effect stays at the surveyed locations. The area slider modulates the additional Cinematic contribution.
- The build writes a fitted disk schedule and its SHA-256 hash for the worker, Studio probes and Cycles. Original fixed lightmaps are retained. The render-only sky and grass effects leave the movement and teleportation geometry unchanged. Touch and immersive sessions use simpler lighting.

The GLB hash changes with these new finishes and parts. Retain an older snapshot alongside any projects bound to its original model hash.

### Landscape, hearths and furniture

Use **Match Max camera** in the site overview, living room and rear elevation to inspect the following details.

- The 32 editable trees retain the origins, widths and heights in [the orchard survey](orchard.json). Each species has a shared branch and crown mesh. Broadleaf crowns use several leaders and a species-specific outline. Conifers carry sprays from the trunk to the tips. A shared texture contains the cutouts, with additional lighting on desktop.
- [The masonry generator](masonry.mjs) gives the two fireplace surrounds an independent running bond. Nominal courses measure 8 × 2⅔ inches, with 8 × 4 inch pavers on horizontal surfaces. The modeled wedges keep their own radial joints. These dimensions are visual estimates. The rest of the brickwork retains its earlier finish.
- [Vehicle translation](translation.mjs) derives paint, trim and rubber from the generated SUV’s original maps. [The cabin builder](automotive.mjs) splits the curved shell at the side windows, windshield and hatch. The front and darker privacy glass use separate finishes and preserve their tint in HDR. Simplified seats, headrests and a dashboard are visible through the panes. Studio and Cinematic add sky reflections. The clipping planes and finish masks fit this specific source asset. The library GLB carries the same assembly.
- The chair angle, dining seat spacing, sofa cushions and five-piece ceramic group are visual adjustments based on the rendered views. The dresser accessories move together. The original generated trio remains in the download library.

Run `node tests/exterior.mjs PATH_TO_TOUR` and `node tests/interiors.mjs PATH_TO_TOUR` on a completed export to check tree locations, vehicle finish channels, arch backing and cabinet contacts. The new GLB has a new hash. Keep the previous snapshot to reopen layouts bound to that version.

### Cinematic walkthrough

[Open the sunlit dining room](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=3&render=cinematic&bearing=70&elevation=24&bounce=100). In **MaxLink render**, select **Match Max camera** and move the sun from 70° to 110°. Look for the changing pattern on the table and between the chair legs. The warm highlight in the table finish includes a separate reflection of the bay. [Lighting controls and limitations](../docs/visuals.md#cinematic-and-live-sunlight) covers the site study and sharing.

**Indirect light** controls a second, live layer of lighting. Set it to 0% to isolate the original Cinematic lighting, then return to 100% and swing the sun from east to west. The color and strength of the reflected light follow the surfaces the sun reaches. Switch to Evening for warm spill from the reconstructed fixtures.

[The browser adapter](indirect.js) takes a local snapshot of the visible house, door leaves and selected furnishings. It excludes glazing and uses boxes for dense props. [A worker](transport.js) traces 32 directions at each of 78,336 points. The worker reuses visibility until the tracked geometry or finish changes. It projects a 512 × 512 depth map for the current sun, checks openings to the sky and nearby [fixtures](fixtures.json), and propagates two diffuse bounces. The shader reads the resulting color and dominant direction in world space. A fourth texture strip stores the distance to solid surfaces along each grid axis. At those boundaries, the shader uses light from the same side of the wall or floor. It keeps smooth interpolation across clear links such as open doors. A fifth strip records a vertical plane where a diagonal partition intersects two edges of a grid square. The shader excludes probes across this plane and redistributes their weights among the probes on the visible side. It can represent one such partition per square. Run `node tests/lighting-boundaries.cjs` to check a wall, a doorway, a lintel and two slopes with thin paired faces. Rapid changes share one pending calculation. Still capture waits for an updated result.

The original lightmaps supply the base. The new layer includes artistic compensation for bright windows, pale plaster, brick and foliage. It approximates reflectance from material factors and typical texture colors. The 25 cm grid can miss thin trim, and fixed fixture positions do not follow edited lamp meshes. Large changes to the architecture still require new bakes. The worker runs on supported desktops in Cinematic only. This is specific to Blueprint's dimensions and materials.

### Architectural lighting and stills

Open [the kitchen in Cinematic](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=3&render=cinematic&area=100&soft=45&room=1) and choose **Match Max camera**. In **MaxLink render** use the following controls.

- **Area lights** adjusts the live contribution from the fixture schedule. The two Cycles bakes use 48 downward-facing disk emitters. The worker integrates 12 equal-area samples on each nearby disk with emitter cosine, inverse-square falloff and visibility through the grid. A third strip in the live texture stores the signed irradiance vector. The material projects it onto its surface normal. This local approximation fades between 2.5 and 3 m and uses a display gain. The fixed bake, emissive shades and accent lights remain at zero.
- **Soft shadows** varies the search and filter radius of the sun's contact-hardening shadows. Zero switches back to percentage-closer filtering. These shadows depend on the gap between the caster and receiver.
- **Manual exposure** pauses adaptation. Aperture, shutter duration and ISO set exposure relative to f/4, 1/60 s, ISO 200. EV compensation remains active. The controls affect brightness only. They do not simulate focus blur or shutter motion.
- **Architectural still · PNG** renders the current composition and edits at up to 3,840 pixels on the long edge with a 9.4 megapixel budget. Leave the camera still through 64 samples. The viewer returns to its previous resolution afterwards. **Save PNG** retains the regular resolution and sample choices. Desktop WebGL 2 and half-float rendering are required for the full preset.

### Reflections, glass and progressive stills

[Compare the view through the sink window](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=7&render=cinematic&room=1&transmit=1&samples=16). Choose **Match Max camera**, then change one control at a time.

- **Room reflections** in HDR studio enables a 512-pixel cube per face for glass, selected metals and polished finishes. After a pause, changes to the sun, exposure, bounce field, door leaves, material factors and object transforms refresh the capture. Moving more than 60 cm also relocates it. A separate reflected camera covers one visible horizontal plane, preferring the nearby maple dining table or quartz counter over the wood floor. It complements the existing bay highlights. The camera excludes the receiving finish to avoid recursive reflections.
- **Glass transmission** uses a separate opaque scene capture, capped at 2,048 pixels on its long edge. [The material shader](radiance.js) computes a ray offset through a parallel sheet, tint absorption and angle-dependent reflection using the material IOR. The shader computes separate Fresnel responses for the two polarizations, including internal reflections at both faces. With live room reflections and transmission enabled, Cinematic picks one visible glazing plane after the camera stops and renders the reflected view at up to 1,024 pixels. Matching panes share this view. Other angles and panes use the room or environment reflection. The assumed optical thicknesses are 6 mm for glazing and 10 mm for the shower. While moving, the regular transparent material stays visible. Thin sheets, layered transparency and objects outside the capture remain approximations.
- **Refine still view** combines 8, 16 or 32 subpixel samples in a half-float history buffer. [The controller](optics.js) sets the projection just before drawing, varies polished reflection samples and weights frame N by 1/N. It discards history when the view, resolution, lighting or tracked surfaces change. The default is 16. Choose Off to avoid the history buffers. The interactive editor suspends accumulation, and **Save PNG** waits for convergence at export resolution.

This is temporal supersampling of a rasterized image. It smooths thin edges and highlights but cannot resolve missing geometry, recursive reflections or caustics. Tour and video playback use the moving view. The additional captures and accumulation are disabled in XR.

The public model uses a generated atlas of broad leaves, narrow leaves, pine needles and dogwood sprays. Tapered roots and forks share the trunk mesh. Studio adds bark variation, backlit leaves and varied lawn color. The meadow uses 106 measured clumps of grass. The south approach is open lawn. These details leave the gates, floor geometry and teleport targets alone.

The soft contact pass follows the low vertices of open furniture frames. It clusters points within 25 mm of each mesh base, places a small contact under each foot and keeps a wider, lighter shadow beneath the whole piece. These are approximate floor contacts. The layer does not solve occlusion against arbitrary shelves or sloped surfaces.

### Comparing with the measured views

Select **Site overview** and **Match Max camera** to see the full fence and roof in the aerial projection. **Restore view** brings back the previous two-point perspective setting. The ground-level views keep the user’s vertical correction choice.

The two porch lights use custom bronze frames, tapered panes and emissive bulbs. Each light remains one editable object with separate finishes. The original generated lantern is available in the asset library. The siding profile, ceiling grooves, corner window and distant canopy shading are desktop approximations for this house. The east horizon opens behind the surveyed redbuds. Tree shadows beyond the main shadow map use soft footprints projected along the live sun direction.

### Checking the light in Blueprint

The automatic meter eases across the porch, stair hall, upstairs bedroom and recessed sink. With Cinematic enabled the open garden receives more exposure at dusk than the sheltered porch. The Exposure slider adds compensation. Manual photographic mode bypasses both the meter and its preset offsets. Try f/4, 1/60 s and ISO 200 as a starting point.

In Cinematic the second diffuse pass weights the first pass by the incoming light direction and receiving normal. A ceiling facing a sunlit floor receives more return than its reverse. This uses the existing probe grid and retains the wall visibility tests. Studio uses the fixed atlas with a warmer response for the stair hall and guest alcove. Both treatments approximate indirect illumination.

On desktop with the baked lighting layer active, the zinc and vehicle sample the visible sky texture using the reflected ray. Surface roughness spreads the sample. The sky contribution supplements the existing material and room reflections, so it cannot reproduce every nearby occluder. Tree bases and the vehicle also cast soft ground contact on grass and paving. A shared 512 px map follows their transforms and visibility. Its soft footprints approximate contact independently of the sun shadow map.

### How Studio lights the furnished house

At the kitchen stop, move sideways to see the bay reflected in the table. Studio projects the reflected view toward three fixed window rectangles. Surface roughness and distance soften the highlights. They fade in the evening and switch off with the Studio lighting grid. This shortcut adds no reflection cameras and cannot account for an object blocking a window. If the bay changes, update the rectangle positions in [radiance.js](radiance.js).

Blueprint adds a world-space light grid on desktop WebGL 2. Choose **MaxLink render → Studio** with baked daylight or evening enabled. Walk from the fireplace to the dining bay or move a chair between them. The material samples its current position, so the light changes as it moves. **Review** keeps the basic lighting. The extra texture is omitted on coarse-pointer devices and the effect is disabled during XR.

During the web build, [probes.mjs](probes.mjs) samples the fixed house at 78,336 points spaced 25 cm apart. It traces 40 directions per point and tests visibility to nearby lights among 48 reconstructed fixtures. Two passes reuse the surface hits to estimate diffuse color transfer using each finish’s average diffuse reflectance. A separate channel carries bounced lamp energy into the evening view.

[radiance.js](radiance.js) reads both fields from `bounce.png`, a 96 × 1,632 atlas. The left half stores openness, sky visibility, lamp strength and a first estimate of reflected daylight. The right half stores the square root of the RGB daylight transfer and a scalar lamp transfer. Both alpha channels use bytes 64–255 to retain color precision when decoding. Studio interpolates between adjacent height slices. This fixed Studio layer is specific to the house. Moving a lamp or a wall calls for a rebuild. Furniture samples the field but cannot change the stored atlas.

At the living room chair, look for the woven thread pattern. It follows the object when moved and fades at distance. Weave size, sheen, the bands on the bed throw and the drape of the duvet were designed for this reconstruction. At the bathroom, pause in Walk with HDR and **Room reflections** on. The glazing keeps its translated index of refraction. A view-dependent approximation adjusts how much of the captured room appears on the panes. The shower also uses a fixed window highlight. A single room capture cannot exactly align reflections on every surface.

[surfaces.mjs](surfaces.mjs) generates the ivory hexagonal mosaic for six floor areas, reuses the linen normal map on upholstery, and separates countertop, tabletop and flooring finishes. The public package contains the reconstructed assets and generated lighting data. Camera comparisons use private reference images on the workstation.

Run `node tests/interiors.mjs ../pages-output/blueprint/tour` to check appliance clearance, the downloadable hardware, pendant height, curtain finishes, stair rail slope, contact between books, table and rug, dresser parts and the new coverlet.

### Sun shadows on phones and Quest

Blueprint Review links retain the live sunlight switch, direction, height and shadow setting on desktop and mobile. For example, [inspect the west windows](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#mode=walk&pose=-6.5,4.4,-8,-2.3,5,-8&upright=0&render=review&beams=1&cast=1&bearing=157.5&elevation=40) and toggle **Cast shadows** before copying the link.

Blueprint starts with **Cast shadows** on WebGL 2 phones. In **MaxLink render**, enable direct sun and adjust the bearing and elevation in Daylight or Golden hour. The handheld view uses a 1024 px map. Split view shares a 768 px map across both eyes. In Quest, Balanced uses 1024 px and Full detail uses 1536 px. Choose Performance to skip the sun shadow pass. Baked light remains available in every mode.

The shadow map stays fixed to the house as you walk. Moving the sun or opening a door refreshes it. The portable modes prioritize the building, doors and larger furniture. The fence and nearby trees cast into the same map. Distant orchard rows and small props can lack individual shadows. Fixture shadow maps pause during immersive viewing.

Run `node tests/lighting.cjs http://127.0.0.1:8090/blueprint/tour/` against the built site to check the probe channels, finish maps, daylight and evening switching, Review, touch, handheld and split view. Run `node tests/blueprint-xr.cjs` with the same URL to check the three quality settings in headset emulation.

## Path-traced stills

After building the static site, use Blender 4.2 with the bundled glTF importer. From MaxLink run the following command, choosing a new PNG path.

```powershell
blender --background --factory-startup --threads 8 --python-exit-code 1 --python blueprint/still.py -- ../pages-output/blueprint/tour ../living.png --view 2 --width 1920 --samples 64
```

Add `--architectural` for at least 3840 px and 128 path-traced samples. Add `--gpu` to request OptiX on compatible NVIDIA hardware. Blender runs this job in the current background session and uses the CPU when no OptiX device is detected. The renderer separates overlapping cabinet and casing faces by 0.15 mm on its temporary copy to avoid black seams in Cycles. Set `--aperture 4 --shutter 60 --iso 200` to use the default exposure offsets. The shutter argument is the denominator in seconds. The renderer reads the published GLB and one measured camera (0–12). It bypasses the walking lightmaps and excludes unsaved browser edits. Preserve [credits and terms](credits.txt) when sharing this adaptation.

### Camera survey

Render the 13 measured cameras and a second aerial at blue hour with one command from MaxLink. This writes 14 separate 1600 × 1000 PNGs at 48 samples, one Blender job at a time. Use a new destination for each run. If a frame already exists the batch stops before launching Blender.

```powershell
python blueprint/survey.py ../pages-output/blueprint/tour ../camera-review --gpu
```

Use `--blender "C:\Program Files\Blender Foundation\Blender 4.2\blender.exe"` if Blender is outside PATH. The batch accepts `--architectural` and `--site-only` too. It uses f/4, 1/60 second and ISO 200 for orbit cameras or 260 for walk cameras. For example, reproduce the porch using the single-still command above with `--view 1 --iso 260 --evening --width 1600 --samples 48`.

| Cameras | Setup |
| --- | --- |
| 0, 1, 8, 10 | Garden approach, covered porch, rear and front elevations at blue hour |
| 2–7, 11, 12 | Daylight rooms and stair hall |
| 9 | Site overview in daylight and at blue hour |

**Projection.** Eye-level cameras keep their exported location and horizontal field of view. The lens shifts vertically to retain the center sightline with upright verticals. The aerial keeps its pitch. Pass `--perspective` to the single-still command to inspect the original pitch.

**Light.** The daylight rig uses a south-southeast sun at 40° elevation and a Nishita sky. The `--evening` rig uses a procedural pink-to-blue gradient for the background, reflections and diffuse fill. Both include 48 practical lights. Disks below the bell shades illuminate the garage. The still renderer meters the porch outdoors and applies individual exposure offsets before the aperture, shutter and ISO adjustment. The numbers are tuned for the shareable reconstruction. The original V-Ray sky and color grading are not bundled.

**Render-only changes.** Cycles adjusts the stair header joint, textiles, rug and lamp output on import. The distant tree line uses linked copies of the orchard meshes to soften the site boundary. These extra trees are illustrative. Choose `--site-only` for the surveyed planting alone. These changes leave the public GLB, navigation, head tracking and interactive lights intact. No V-Ray reference images are required for rendering.

## Asset library

[Explore the generated model gallery](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/gallery/) for four angles on 72 designs. The 37 walkthrough models link to the existing library files and placement tools. The other 35 designs have image previews only. Each entry has a shareable address such as [the oak rocker](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/gallery/#model=rocker).

The public gallery uses [models.json](gallery/models.json) as its allowlist. For each ID, provide a WebP sheet with four equal views in a two-by-two grid, with the overhead view last. Use a camera index in `view` only for a published Blueprint library model. For a study, provide `name` and `category`. The build checks the list against the published library, then copies the listed sheets. Keep the local batch folder, job files and unapproved meshes outside the site. Run `node tests/gallery.cjs http://127.0.0.1:8000/` against a served sample root to check the gallery and overview links.

[Open the library](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/library/) to search 47 downloadable models and 30 finish choices. Blueprint House also includes four starter shapes in **Assets**. Use **Place in scene**, then click a floor. Imported assets and other projects retain their own terms. Blueprint-specific layout IDs need the hosted Blueprint catalog. Import the downloadable GLBs for other projects.

[grounds.mjs](grounds.mjs) uses the 32 measured planting positions and shared procedural meshes. [planting.mjs](planting.mjs) grows six shared shrub meshes from the 44 measured positions in [shrubs.json](shrubs.json). Each plant has its own editor row and belongs to the Landscape layer. The leaves and clustered flowers share a generated cutout texture. The eight wall lights use texture masks to illuminate only the diffusers. Low-profile barn lights sit below the garage eave. The blue SUV follows the graded drive. [The garage](carriage.mjs) has four individually editable leaves with recessed solid panels and raised X braces. These leaves are static and are separate from the interactive swing doors.

[The primary bath](wetroom.mjs) uses two frameless panes, a low tray with a flush drain cover, a hand spray and a towel draped over a nickel ring. The hall bath retains its towel bar. The eight fans, nine downlights and two reading lamps use emission masks for their light sources. In desktop Studio mode with HDR lighting, the nearest visible bathroom mirror within 2.8 metres uses a shared 512 px reflection. Touch, XR and Review mode use the lighter metal finish. The stair handrail follows the measured 7.5-inch rise per 10 inches of run. [finishing.mjs](finishing.mjs) also supplies three original landscape prints and a repeating mulch texture. Both dressers have eight fitted drawer fronts. The primary bed has a separately editable coverlet. The web edition exposes 212 editable entries, including extra groups for custom joinery.

## Exterior checks

After building the site, run `node tests/exterior.mjs ../pages-output/blueprint/tour`. This checks the actual GLB for the slanted kitchen wall, thin bay glazing, continuous brick paths, grass at the south gate, concrete behind the garage and the extended lightmap. Inspect the outside of the sink nook, both sides of the dining bay, steps and gates in daylight and evening. Walk the route after a change in elevation.

[windows.py](windows.py) measures the individual widths, depths and bearings of 209 parts across eleven windows. Run `python -B blueprint/windows.py "$capture" "$work/windows.json"` on the matching local capture. Compare that schedule against [windows.json](windows.json) before updating the frozen base. The kitchen windows have their own [corner schedule](corner.json).

The generated walkway uses an original 8 by 4 inch clay paving pattern. The garage walk and stoop use the concrete finish. The grass south of the brick walk follows the saved project. [roof.mjs](roof.mjs) corrects the frozen west hip, fits the rear end panel and crown under the zinc, closes the porch returns and adds raked soffits. The steel flue, collar and supported cap follow the surveyed profile. The web plants use original meshes and measured positions. No vendor foliage geometry is distributed. The web-only rows of flowers outside the south gate have been removed.

## Navigate

Blueprint House opens in review mode. Use **Plan**, **Section**, **Explode** and **Measure** above the model. Choose **Material** to sample a surface, **Lights** to place a point light or **Visibility** to isolate a layer, floor or room. **?** opens help for the active tool. [Read the review guide](../docs/inspection.md) for snapping, areas and saving your edits. Open **Assets** for furniture and finishes. On narrow screens, choose **Options** for sun studies, notes and lighting.

To check the review controls after a build, serve the output on localhost and run `node tests/review.cjs http://127.0.0.1:8000/blueprint/tour/` from MaxLink using Chrome and the port of your server. Repeat with `tests/review-touch.cjs` for simulated phone layouts and `tests/alternatives.cjs` to check the standalone client file, annotations, approval, archive and feedback import. Run `tests/drawings.cjs` with the same tour URL for fixture picking, light cones, dimension chains, SVG, print sets and project restore.

Choose **Present** for a clean view and **Show tools** to return. [Open directly in presentation mode](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#present=1). This example contains one design revision. [Compare revisions in Courtyard House](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard#compare=1).

Choose **Walk** and approach a hinged door or a garden gate from either side. Moving panels swing away and stay open while you cross. Stationary frames, walls and fence sections keep their collisions. The laundry closet ends at the washer. The front and east steps use height ramps in Walk and handheld mode. Arrow keys work in Walk with the editor timeline docked and paused. Use the view selector to jump between levels.

| Stop | Link | Stop | Link |
| --- | --- | --- | --- |
| Garden approach | [Open](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=0) | Covered porch | [Open](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=1) |
| Living room | [Open](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=2) | Kitchen and dining | [Open](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=3) |
| Family room | [Open](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=4) | Stair hall | [Open](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=5) |
| Primary bedroom | [Open](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=6) | Sink nook | [Open](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=7) |
| Rear elevation | [Open](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=8) | Site overview | [Open](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=9) |
| Front elevation | [Open](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=10) | Primary bath | [Open](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=11) |
| Guest bedroom | [Open](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/blueprint/tour/#view=12) | | |

## Build the checked-in example

From `MaxLink`, run `npm ci --ignore-scripts`, `npm run vendor`, then `python -B build_demo.py ../pages-output` with a new destination folder. [publish.py](publish.py) verifies the approved model digest, rejects external buffers and images, checks lightmap inputs and copies a specific file list. Pages uses these public files only. The original Max project is unnecessary.

Serve the output directory with `python -m http.server 8090 --bind 127.0.0.1 --directory ../pages-output`. In a second terminal in MaxLink run `node tests/blueprint.cjs http://127.0.0.1:8090/blueprint/tour/` with Chrome installed. This checks 27 doorways and three gates, tests solid barriers, and watches two leaves swing.

## Refresh from a local capture

This importer is specific to the Blueprint naming conventions, inch units and camera order. A normal GLB sync does not publish anything. Keep the private capture, Studio review and working directory outside the repository. Use an empty working directory and a full clone with the approved CC0 seed revision. Set the PowerShell variables `$capture`, `$studio` and `$work` to the local capture directory, Studio model.json and working directory respectively.

```powershell
python -B -c "import pathlib,subprocess,sys; pathlib.Path(sys.argv[1]).write_bytes(subprocess.check_output(['git','show','880663c:MaxLink/blueprint/model.gz']))" "$work/seed.gz"
python -B blueprint/measure.py "$capture" "$work/plan.json"
node blueprint/rebuild.mjs "$work" "$studio"
foreach ($pass in "day","evening") {
    blender --background --factory-startup --threads 4 --python-exit-code 1 --python lightmaps/bake.py -- "$work/$pass.json"
    if ($LASTEXITCODE -ne 0) { throw "Bake failed" }
}
node blueprint/lighting.mjs "$work"
```

[measure.py](measure.py) expects the local node inventory, mesh index and binary capture. It skips all furniture geometry. [rebuild.mjs](rebuild.mjs) takes the first 13 named Studio views in the original order and maps them to web stops. Confirm the schedule, replacements, attribution and source permissions before each release. Treat the result above as the base. Check its geometry, `model.gz`, `model.json`, `objects.json` and SHA-256 in [publish.py](publish.py) together.

The published lightmaps use a second pass on the furnished geometry with both the siding infills and porch in place. To refresh lighting, use a private copy of the built tour in a fresh directory. Run `node blueprint/relight.mjs "$work" "$tourCopy"` using the base day and evening configurations, then repeat the Blender loop and `lighting.mjs` above with the copy as the working directory. After review, update `light.png`, `light-uv.bin`, `evening.webp`, `atlas.json` and the receiver list, vertex total and both image sizes in `model.json` together. Keep the base hash until the publisher computes the final GLB digest. The publisher checks each file digest, then checks the positions, indices and vertex order of every receiving surface in the finished GLB. An old atlas cannot be reused on changed receivers. Never copy the capture or working folder to Pages.
