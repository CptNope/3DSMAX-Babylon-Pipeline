# Present a design

[Open the pavilion](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard) · [Try the living room in walnut](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard#view=3&material=oak&finish=1) · [Quick start](../QUICKSTART.md)

## Run a review

For a separate timed camera path, use [Edit camera sequence](visuals.md#build-a-camera-sequence). Export tour settings to include your custom order, timing and style in a snapshot. The standard guided tour keeps its own order.

1. Select **Play tour**. The sample moves from the overview to the pool, along the entrance path, into the living room and back toward the garden. Use **Pause**, **Resume**, or **End** to control the presentation. With reduced motion enabled on your device, the tour cuts between stops.
2. Choose **Living room** in the viewpoint list below the canvas. Select **oak** in the material list. Toggle between the walnut and pale ash colors to compare the same surfaces from a fixed position.
3. Switch to Walk and position the camera where a client would stand. Select **Save current view** and name the stop. On a narrow display open **Options** for the save and export controls.
4. Open **VR & phone** to stop the automated camera. Select a Walk stop or a named floor as the starting position. You control all movement in the device session. Orbit viewpoints may be above the building, so the device menu lists only Walk views and floor starts.

## Where viewpoints come from

The generated pavilion includes five curated viewpoints. A different GLB starts with an overview and uses perspective cameras from the exported file, if available. The viewer reads their world position and look direction with its own field of view. Without cameras it creates two additional angles from the scene bounds. A presentation supplied at snapshot creation takes precedence over these defaults.

Personal views are appended in the order you save them. Up to 40 stops fit in one tour, including the starting views. Select a personal stop and choose **Remove saved view** to remove it from this browser. This does not edit the Max project or an already deployed website.

Camera paths interpolate between positions. Check the route after moving walls or furniture. The guided path does not calculate a walkable route. Place intermediate stops along corridors and on both sides of doorways. Drag the scene, use the movement keys or press Escape to take control. Model updates wait for the tour to stop.

## Compare colors

Turn on [Keep finishes](client.md#retain-material-choices) to hold several choices at once. The single-material behavior below applies with that setting off.

Each swatch changes the base color of one uniquely named, eligible Babylon PBR material. All surfaces sharing that material change together. On opaque finishes a solid swatch temporarily replaces the base color texture. Normal and roughness maps, vertex colors, UVs and lighting stay active. The Original control restores the texture. The choices represent approximate colors, not new wood grain, reflectivity or physical samples.

The first swatch restores the source color. On desktop, **Original** and **Show option** toggle the comparison without moving your camera. Choosing another material restores the previous one. Transparent, refractive, unlit and duplicate-name materials are excluded. The panel is hidden when there are no eligible materials.

## Share one view

Select the [QR icon](client.md#share-a-view-by-qr-code) alongside **Copy link** to open the same view on a phone. Both URLs include the site path and view fragment and omit query parameters. Review any material names before sharing.

The [texture library and design alternatives](design.md) also work in shared views. The link includes the current scheme code and finish choice. Notes and site coordinates remain separate.

On a hosted snapshot, **Copy link** includes your camera position and target, navigation mode and finish in the URL fragment. The recipient needs access to the same deployed site. A link to a personal viewpoint does not transfer its name or your stored list. Screen proportions can change the framing.

Do not put confidential material names in a link you intend to share publicly. The link grants no access to a private host. A snapshot saved on localhost still requires HTTPS deployment before a different device can open it.

## Export an entire tour

Live saved stops and shot lists use the same browser, preview address, project and export scope. They survive a changed GLB even if the tab was closed. Snapshots retain revision-specific storage. After a layout change, check that saved cameras still have a clear sightline. If storage is unavailable, export before leaving the tab. Saving a view does not publish it.

1. Resume sync and verify the model. Select **Export tour settings** to download `maxlink-review.json`. It includes all viewpoint names and poses, the active finish, the selected scheme when available and the model hash. It contains no model geometry.
2. Review the file for private names. Drag it onto **Create Website.cmd** in the same MaxLink working directory. Alternatively run the following PowerShell command with your actual file path and a new destination.

   ```powershell
   python -B bridge.py --snapshot Website-review --review "$env:USERPROFILE\Downloads\maxlink-review.json"
   ```

3. Test the new folder using the [website checklist](devices.md#build-a-clean-snapshot). The snapshot opens at the first stop with the selected finish. The other stops appear in the viewpoint menu. The original GLB is unchanged.

If the bridge detects another GLB hash, it rejects the file before creating the output directory. Review the updated scene, then export fresh settings. Running **Create Website.cmd** without a file omits your private browser settings. The public GitHub Pages workflow always generates a clean sample.

For a client-specific sequence, edit a copy of the JSON, reorder or remove entries from `views`, then test the result. Keep the version and hash unchanged. Each view needs a short name, mode `orbit` or `walk`, and distinct three-number `eye` and `target` arrays in the viewer's right-handed, Y-up world coordinates. Use the exported positions instead of copying Max's Z-up coordinates directly.
