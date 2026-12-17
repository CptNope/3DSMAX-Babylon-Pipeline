# Publish a walkthrough for Quest and phones

[Quick start](../QUICKSTART.md) · [Floor naming](max-vray.md#name-walking-surfaces) · [Troubleshooting](troubleshooting.md)

Before publishing, try [Optimize textures for Quest](sync-and-memory.md#quest-texture-profile) on the Max panel or process the GLB with `--quest`. Review the texture estimate on the authoring PC. Check the headset under typical viewing conditions.

For two builds from the same model, use [Create Device Websites.cmd](geometry.md#publish-both-versions). Host the full result and share the root URL for desktop or the `quest/` URL for the headset.

One exported folder serves desktop, handheld and headset modes. Your workstation can go offline after you upload that folder to a suitable host. The hosted experience stays at the exported revision until you replace it.

Try the [public sample](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard) first. Its [Pages workflow](../../.github/workflows/pages.yml) builds the generated pavilion on main-branch changes to MaxLink or the workflow. It can also run manually from Actions. Keep Pages set to **GitHub Actions**. The public build deliberately ignores local snapshots and the incoming directory. Host client work separately.

## Build a clean snapshot

1. Resume sync. Confirm the project title, revision and visible geometry. Resolve **Check export** or **Retrying** before proceeding.
2. Run **Create Website.cmd** from the MaxLink directory. It creates a new folder named `Website-…`. To choose a path instead, run the following from the same folder with a destination that does not exist.

   ```powershell
   python -B bridge.py --snapshot ".\Website-lobby-r01"
   ```

3. Check the output. The folder should contain the following files.

   ```text
   Website-lobby-r01/
     index.html
     viewer.js
     presentation.js
     inspection.js
     study.js
     pins.js
     textures.js
     visual.js
     film.js
     objects.js
     library.js
     asset-rules.js
     geometry.js
     projects.js
     workspace.js
     editor.js
     client.js
     audit.js
     immersive.js
     style.css
     model.json
     status.json
     scene.glb
     vendor/
   ```

4. Test the exact folder on your PC before uploading it.

   ```powershell
   python -m http.server 8090 --bind 127.0.0.1 --directory ".\Website-lobby-r01"
   ```

   On the same PC enter `http://127.0.0.1:8090/` in your browser. Confirm **Snapshot** appears and the expected room opens. Stop the test server with **Ctrl+C**. Double-clicking the HTML file will not reliably load the model.

**Which revision is included?** The export uses the bridge's latest accepted manifest. Pausing the browser or turning off shadows does not freeze the bridge or change the export. Include saved viewpoints and a finish by explicitly [exporting tour settings](presentations.md#export-an-entire-tour). The output excludes earlier GLBs, live monitoring and scan notes. It retains the project title, revision, timestamp, asset hash, counts and full model.

## Host only the snapshot

Website exports omit earlier revisions and change reports. Layer names and assignments are opt-in through [tour settings](revisions.md#history-and-delivery). The generated public example also has a synthetic `previous.glb` so you can test comparison.

Upload the **contents of the snapshot folder** to a static HTTPS host. Keep all filenames, relative paths and the vendor directory intact. A subfolder such as `/reviews/lobby-r01/` works when the URL resolves to its index document. Check that the host returns the GLB and JSON files instead of an HTML fallback. Use a fresh path per revision or refresh cached files together.

**Protect client work.** A visitor can download the GLB, including embedded textures, object names and metadata. Check rights for all included assets. Use access control covering the entire snapshot, including direct asset requests. Test signed-out access to both the page and `scene.glb`. A private-looking URL does not restrict access. Never upload the repository root, `site/`, `incoming/`, `state/`, a Max file or a client report to a public host.

The local address `127.0.0.1` always points to the device opening the link. Use the deployed HTTPS URL on a phone or Quest. The preview server intentionally listens only on your PC. No port forwarding or workstation access is needed for a hosted snapshot.

## Quest

Under **VR & phone**, choose **Quest quality** before entering VR. Balanced requests 85% of the standard framebuffer width and height. Performance requests 70% and turns off antialiasing. Full detail requests 100%. The browser and headset determine the actual resolution. Start with Balanced and try Performance if a large scene struggles. All profiles suppress real-time cast shadows and sketch edges during immersive use. Two-point correction and automatic interior fill are suspended to preserve the device camera.

To choose a starting point visually, open [Plan](inspection.md) in the browser and tap a named walkable floor. Open **VR & phone** and select **Current walk position**. The review tools close when you open the device menu.

Open the URL directly in Quest Browser. Select **VR & phone**, choose a starting view and wait for the WebXR capability check. **Enter VR** becomes available when the browser reports immersive VR support and Babylon finishes initializing. Accept the browser's prompt.

Choose **Quest movement** before entering VR. **Teleport** uses the controller to target meshes with names starting with `Floor` or `Walkable`. **Walk** uses the left stick for level, head-relative movement and the right stick for 30° snap turns. Release the stick between turns. Walking replaces teleportation for that session. If the model has no named floors, only Walk is available. Use teleportation or saved views to change levels.

Exit through the headset's session controls to return to Walk. The viewer uses controller inputs without loading remote hand or controller models. Hand tracking is disabled.

If a browser cannot start the session, check the HTTPS connection, browser support and permissions. Test a direct top-level page before embedding a viewer. See [Meta's browser overview](https://developers.meta.com/vr/documentation/web/) and [WebXR session permissions](https://developer.mozilla.org/en-US/docs/Web/API/WebXR_Device_API/Permissions_and_security).

## Handheld phone

1. Open **VR & phone** and select a starting position.
2. Enable **Use phone motion to look around** if available. Choose **Explore** and grant motion access if prompted. To use drag controls, leave motion off.
3. Drag the left thumbstick to move or strafe. Look around by rotating your phone or dragging with your other thumb. If orientation readings do not arrive, drag controls take over.
4. Select **Recenter** to align the view with the starting heading. **Exit** returns to Walk.

Some browsers require a secure context and an explicit user gesture for [orientation permission](https://developer.mozilla.org/en-US/docs/Web/API/DeviceOrientationEvent/requestPermission_static). Fullscreen behavior varies. The viewer fills the available page when native fullscreen is unavailable.

## Phone headset preview

![Left and right eye views of the generated sample in a landscape mobile browser](images/stereo.jpg)

Rotate the phone to landscape, choose the viewing position, and select **Split view**. Use motion for looking around. Tap to reveal the controls after they hide. Rotating back to portrait exits this mode.

This is a seated stereo preview with a fixed 64 mm separation, parallel views and no lens-specific distortion correction. It supports rotational input only. It has no spatial tracking, movement pad or controller teleportation. Use handheld mode if the images do not align comfortably in your viewer.

## Before a client review

- Load the hosted URL on the target device from a fresh tab and check download time.
- Verify that the entrance is clear, the floor height feels correct and the model is at real-world scale.
- In Quest, check controller aiming, several teleport destinations, exit and re-entry. On a phone, test both permission outcomes and landscape rotation.
- Check glass, fine railings, lighting and frame pacing in the busiest room. Reduce repeated high-detail geometry or texture sizes if needed.
- Test the fallback desktop walkthrough. Keep the previous reviewed snapshot available for rollback.

The automated suites simulate mobile input and WebXR sessions. Physical hardware checks remain necessary for optical alignment, tracking quality, navigation comfort and performance.
