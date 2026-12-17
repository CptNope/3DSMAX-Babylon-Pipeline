# Reuse surface bakes and size textures for Quest

[Inspect the demo](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard#view=3&style=hdr) · [First bake](surface-baking.md) · [Material translation](materials.md) · [Device setup](devices.md)

## Try a furniture revision

1. Save a copy of your Max scene. Run **Enable Processing.cmd** once after upgrading, start the preview and run **max/MaxLink.py**. Keep **Reuse verified surface bakes on sync** checked.
2. Select two uniquely named objects with eligible materials. Choose **Plan surface bakes**. Inspect the proposed targets and confirm the first render. The panel records successful matches under **state/bakes**. An older bake without a cache record needs a fresh render.
3. Move one chair without changing its object-space wood grain or UVs. Choose **Sync now**. Look for **Bakes reused** in Scene details. The chair should move with its grain intact. A world-coordinate pattern may need a new bake after a move.
4. Edit just one procedural finish. A normal sync skips the stale maps and shows the current export with a warning. Choose **Plan surface bakes** to see what needs rendering. The list shows how many objects can reuse maps and the pixels in the new render. Confirm to refresh only the affected objects. Valid bakes outside the selected group also remain on the full scene.
5. To force a fresh render, clear **Reuse verified surface bakes on sync** and plan the selected targets again. Turn reuse back on afterward. With reuse off, ordinary sync bypasses the cache. It does not delete the saved images.

The render unit is one object's planned set of surface maps. Changing a shared material can queue several objects. A change to one channel can require both roughness and metalness because they share a texture. **Sync now**, save sync and edit sync never launch V-Ray. Each still exports a full GLB. A cache hit avoids rendering the surface maps. MaxLink still checks and processes the export, including any requested sky bake.

## What qualifies for reuse

Each saved project has a separate local index. Matching uses the project path, a unique object name and Max node handle, mesh attributes and indices, exported material, readable Max material and map parameters, renderer class, time, requested channels, resolution and data encoding. The processor checks the saved PNG bytes and binds the verified images to the new GLB hash. A cache result alone does not create a design revision.

- The move test distinguishes [Max object and world coordinates](https://help.autodesk.com/cloudhelp/2022/ENU/MAXScript-Help/files/3ds-Max-Objects-and-Interfaces/TextureMap-Material/TextureMap-Shared-Classes/GUID-2EAE44D1-43CF-4170-A9F2-C2C60404B6BA.html). Local placement changes can reuse the material. Detected world mapping includes parent and object transforms in the match.
- The adapter reads [exposed Max properties](https://help.autodesk.com/cloudhelp/2024/ENU/MAXScript-Help/files/3ds-Max-Objects-and-Interfaces/Identifying-and-Accessing/GUID-879ECFAD-7928-44B3-BCD7-276D53C89B52.html). Unreadable inputs, certain scene-dependent nodes such as VRayDirt, missing handles and unsaved scenes prevent reuse. A supported file-backed bitmap requires enabled translation and bitmap recovery in a trusted scene so MaxLink can verify its bytes.
- Changes to plug-in internals, external dependencies, renderer settings or color management may be invisible. Force a new bake after these changes. Review a V-Ray still before relying on a production finish. Complete maps contain fixed lighting and stay outside the surface cache.
- A canceled or failed export leaves the prior index intact. Missing or altered maps are skipped. The working folder contains the images, material names and local index. Keep **state/** private. Older render folders remain available for manual cleanup. Removing a referenced image makes a new bake necessary.

## Quest texture profile

Enable **Optimize textures for Quest** in the Max panel before syncing. The processor limits the longest edge of each output image to **1,024 px** and aims for **96 MiB** of texture storage. These are MaxLink defaults for a first review. They do not represent a headset memory limit or a performance guarantee.

The pass runs after material translation and baking. It includes embedded exporter images, recovered bitmaps and baked maps. It preserves aspect ratio and alpha, normalizes resized tangent normals, and never enlarges an image. If the total still exceeds the target it halves the longest edge of the largest remaining allocation until it fits or all images reach 128 px or less. If the target remains out of reach, the report flags it. The source GLB, original bitmaps and full-resolution cached bakes remain intact.

To prepare a separate headset version from a **static**, self-contained GLB, choose an unused output name and run from MaxLink.

```powershell
node process.mjs Room.glb Room-Quest.glb --quest
node process.mjs Room.glb Room-Compact.glb --quest --texture-size 512 --texture-budget 48
```

The second command uses a 512 px cap and a 48 MiB target. The CLI accepts integer targets from 1 through 2048 MiB. The browser's VR render-scale settings control the headset framebuffer separately. To share the optimized model, load the resulting GLB into the local viewer, then create a website snapshot.

## Read the estimate

Open **Scene details** for estimated GPU memory and **Export review → Quest texture budget** for the breakdown. On a phone open **Options** first. Desktop processing reports the same estimate without applying the Quest profile. The [Quest demo](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/quest/#view=3&style=hdr) already fits at about **4.8 MiB** of combined textures and mesh data.

The estimate counts one RGBA8 allocation with a complete mip chain per embedded image, plus unique mesh vertex and index buffers. The budget applies to textures only. Disk compression and decoded memory are different. In a [controlled test](../tests/budget.test.mjs), a 2048 × 1024 color image and 1024 × 1024 normal map occupy 16 MiB by this calculation. A 1 MiB test target reduces them to 512 × 256 and 256 × 256.

This is an estimate for one processed revision. Driver allocations, additional GPU copies, shaders, HDR environments, render targets, stereo buffers and browser overhead are excluded. Comparing two revisions can load both. The private processing report is omitted from normal client snapshots. Test frame rate and stability on the physical headset before a client review.
