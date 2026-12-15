# MaxLink · 3ds Max to Babylon.js

Review an architectural model in a browser while you keep working in 3ds Max. Export a GLB, move a chair in Max, then export again. MaxLink updates the scene and keeps your viewing position when the project title stays the same.

**[Start with the sample](MaxLink/QUICKSTART.md)** · [Export from Max](MaxLink/docs/max-vray.md) · [Quest and phones](MaxLink/docs/devices.md) · [Troubleshooting](MaxLink/docs/troubleshooting.md)

![MaxLink showing the included Courtyard House model with orbit, walk, lighting controls and a scene inspection sidebar](MaxLink/docs/images/courtyard.jpg)

*Courtyard House is a generated sample. You can try the entire browser workflow without Autodesk software or a client file.*

## Run it on Windows

Install Python 3.11+ and Node.js 20+ with npm. Use a WebGL2 browser. From PowerShell with Git installed, run

```powershell
git clone https://github.com/CptNope/3DSMAX-Babylon-Pipeline.git
Set-Location .\3DSMAX-Babylon-Pipeline\MaxLink
& ".\Start Preview.cmd"
```

Alternatively, download the [source ZIP](https://github.com/CptNope/3DSMAX-Babylon-Pipeline/archive/refs/heads/main.zip), extract it, and double-click **Start Preview.cmd** inside **MaxLink**. The first launch downloads dependencies through npm. Keep the console open while reviewing.

Open [the local viewer](http://127.0.0.1:8765/) on the same PC. Drop a self-contained, uncompressed GLB into `MaxLink/incoming/`. The most recently modified GLB becomes the preview. Press **Ctrl+C** in the console to stop.

## What you can do in 0.2.0

| Task | How it works | What to expect |
| --- | --- | --- |
| Review a design revision | Re-export under the same name | The bridge skips duplicates. Simple transform edits can update individual nodes. Other changes load a complete replacement. |
| Check V-Ray materials | Run the optional [Max panel](MaxLink/docs/max-vray.md#optional-max-panel) | Flags include bitmap connections that disappeared in export and missing UV channels. Rendering uses Babylon.js preview lighting. |
| Walk or inspect | Use Orbit, Walk, wireframe, sun and shadow controls | Mesh collision checks are included. Desktop walking does not simulate gravity or stairs. |
| Present on a Quest | Host a [website snapshot](MaxLink/docs/devices.md) over HTTPS and select **VR & phone** | WebXR supports controller teleportation on named floor meshes. |
| Present on a phone | Choose handheld or landscape split view | Touch movement, optional orientation input and fixed 64 mm stereo. Phone stereo tracks rotation only. |

## How the pieces fit

```mermaid
flowchart LR
    A[3ds Max and V-Ray] -->|Khronos export| C[GLB folder]
    A -->|Optional MaxLink panel| B[GLB and review report]
    B --> C
    C --> D[Local Python bridge]
    D -->|Revision or replacement| E[Babylon.js preview]
    D -->|Create Website| F[Static snapshot]
    F -->|HTTPS host| G[Desktop, Quest or phone]
```

**The preview is one-way.** The browser never edits the Max scene. Every Max sync writes a complete GLB. The browser can reuse geometry for eligible changes. Website exports are independent snapshots and only change when you deploy a new copy.

**Keep projects private.** The viewer needs the GLB to render it, so anyone with access to the site can download the model. Publish only the reviewed snapshot folder. Use access controls that cover every file for confidential projects. Never publish your working folder.

## Verification and limits

The automated suite covers synthetic GLBs, browser updates, simulated phone input and an emulated Quest 3 session. Live 3ds Max 2027.3 export, V-Ray appearance and physical device performance still require project-specific checks. MaxLink does not bake V-Ray global illumination, optimize proxies or play imported animations.

- [Quick start and controls](MaxLink/QUICKSTART.md)
- [3ds Max settings, materials and sync on save](MaxLink/docs/max-vray.md)
- [Website delivery, Quest and mobile controls](MaxLink/docs/devices.md)
- [Sync protocol, files and failure recovery](MaxLink/docs/architecture.md)
- [Troubleshooting by symptom](MaxLink/docs/troubleshooting.md)
- [Development, tests and contributing](CONTRIBUTING.md)
