# Troubleshooting MaxLink

[Quick start](../QUICKSTART.md) · [Export guide](max-vray.md) · [Device guide](devices.md) · [Sync internals](architecture.md)

Begin with the [two-revision practice test](../QUICKSTART.md#4-prove-that-updates-work) in a separate copy. If that works, test a single object from the problem scene before trying a furnished building.

## Launch and local files

| Symptom | Check and recovery |
| --- | --- |
| A command is missing | Run `python --version`, `node --version` and `npm.cmd --version` in a new PowerShell window. Use Python 3.11+ and Node.js 22 or 24. npm.cmd also works when the PowerShell npm script is blocked. |
| Browser cannot connect | Keep the preview console open. Use its printed URL and port on the same PC. If the port is occupied, stop your earlier instance or use [a separate preview copy and another port](../QUICKSTART.md#2-start-the-local-preview). |
| Blank canvas or missing Babylon.js | Open the browser console. Check WebGL2 support. In MaxLink run `npm.cmd ci --ignore-scripts` and `npm.cmd run vendor`. Reload the served URL. An HTML file opened from disk cannot reliably fetch the GLB. |
| An old project appears on launch | Check the most recently modified GLB in incoming. The working folder retains its last accepted manifest even when incoming is empty. Start a new project in a separate copy. |
| The viewer says Snapshot | This is a static export. Start Preview.cmd opens the live working copy. Changes to incoming cannot update a deployed snapshot. |

## Export and sync

| Symptom | Check and recovery |
| --- | --- |
| Khronos exporter was not identified | Confirm that the Khronos option exists under File → Export. Use a manual binary GLB export. Record the exporter names reported by the Max panel if automatic discovery fails. |
| Generated file is .gltf or comes with a .bin file | Select **Export with options**, choose binary GLB and embed all resources. Renaming a .gltf file does not convert it. |
| Save hook does nothing | Check that the scene was saved, full-scene sync is enabled, the panel is still open and the bound filename matches. Re-enable after Save As. Check Sync now first. |
| Only one chair remains | Selection export replaces the full model. Turn off selection mode and export the complete scene again. |
| Watching folder but no change | Resume sync, close the device dialog and exit immersive mode. Verify the newest GLB is in this copy's incoming folder. An identical file normally creates no revision. Re-export with a new modification time. |
| Check export | Read the message and bridge console. Fix truncated data, missing embedded resources or unsupported compression, then rewrite the GLB. Keep the source file separate from the watched output. |
| Retrying, while another tab still shows a room | Test the latest file in a fresh tab. A browser load can fail after the bridge accepted the container. Restore a known-good export to incoming and verify a new revision before creating a website. |
| Loaded instead of Transforms updated | Check the [patch conditions](architecture.md#when-a-patch-is-safe). A complete replacement is expected for many valid exports. |
| Camera is inside a wall after an edit | Same-title updates retain the camera. Select Orbit and reset the camera, or pick a new starting floor. |
| V-Ray appearance changed | Compare the simple test material, UV sets and scale with a reference still. The viewer supplies its own lighting. Follow the [material checks](max-vray.md#interpret-the-material-report). |

## Device review

| Symptom | Check and recovery |
| --- | --- |
| Phone cannot open the PC link | A loopback address points to the phone itself. Open the actual HTTPS snapshot URL. |
| Enter VR stays disabled | Open a top-level HTTPS page in Quest Browser. Check WebXR support and permissions. A desktop browser with no headset can still use Orbit and Walk. |
| No teleport destinations | Check the VR floors count. Name separate walkable meshes with Floor or Walkable prefixes. Re-export and check that the exporter retained the mesh names. |
| The starting position is empty or blocked | Select another floor or a current Walk position. Split the intended landing into an unobstructed rectangle named Walkable_Start. |
| Motion does not respond | Use HTTPS, check the motion permission, and try Explore again. Use drag when access is unavailable. Some mobile browsers cannot supply all orientation angles. |
| Phone headset view looks doubled | Use handheld mode. Split view has fixed separation and no viewer-specific optical calibration. |
| Device performance is poor | Test a smaller region. Simplify furniture, scatter, vegetation and large textures. Compare on the same device. Source triangle counts do not measure final rendering cost. |
| Hosted page shows the wrong model | Inspect the deployed model.json and scene.glb together. Publish a complete snapshot to a new path and test from a fresh tab. |

## Reporting a reproducible issue

Include the commit, platform and versions, exact action, visible revision, error text and whether the sample reproduces it. State whether this was an emulator or physical hardware. Redact local paths, client names and private URLs. See the [contribution guide](../../CONTRIBUTING.md) before attaching anything to a public issue.
