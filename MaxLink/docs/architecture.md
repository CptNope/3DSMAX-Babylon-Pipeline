# Sync architecture

[Quick start](../QUICKSTART.md) · [Max integration](max-vray.md) · [Troubleshooting](troubleshooting.md)

MaxLink is a single-writer, file-based preview. The authoring application sends complete scenes. The Python bridge owns revision history. Each browser independently decides whether it can reuse its existing scene. There is no remote command channel into Max.

## File ownership

All paths start in `MaxLink/`.

| File | Writer | Purpose |
| --- | --- | --- |
| `incoming/*.glb` | Artist, exporter or Max panel | Complete self-contained model. The newest file by modification time is considered. |
| `incoming/MaxLink.json` | Max panel | Optional report matched to `MaxLink.glb` by SHA-256. |
| `state/cache.json` | Python bridge | Latest accepted hash, structure signature, eligible node transforms and per-object fingerprints for the next comparison. |
| `state/<temporary folder>/Courtyard House.glb` | Sample generator | Temporary input for a first run or sample upgrade. Existing imported projects stay in place. |
| `site/<sha256>.glb` | Python bridge | Full model available for a first visit, a missed update or an incompatible patch. |
| `site/<sha256>.mesh.glb` | Python bridge | Current geometry update, only when eligible. Never part of a snapshot. |
| `site/model.json` | Python bridge | Latest accepted revision, metadata, local change summaries, layer assignments and optional transform, finish or geometry update. |
| `site/status.json` | Python bridge | Empty object on success or an error message for a skipped input. |
| `site/vendor/` | npm vendor script | Local Babylon.js runtime, loader, font files and notices. |
| `Website-…/` | Snapshot command | Independent copy for a static host. |

Do not place source code or irreplaceable assets inside generated directories. The bridge prunes older hash-named GLBs in `site/` and normally keeps the current and preceding models. This is a preview cache. Back up the original project separately.

## Revision lifecycle

When enabled, the [static processor](processing.md) runs inside the staged export step. It writes a new GLB and a metrics report. The panel retains the most recent raw input under `state/latest-raw.glb`. Bake outputs are in `state/bakes/`. The bridge uses the processed file digest to match the report. Sky baking can turn a small transform edit into a full reload because world-space shading changes the binary data.

1. The [Max panel](../max/MaxLink.py) can scan source material slots and export to a temporary folder. It replaces the report before the GLB. The report contains title, scope, origin, digest and warnings. It is optional. A manual exporter can deliver just a GLB.
2. The [bridge](../bridge.py) samples the incoming directory every 0.8 seconds. The newest candidate must have the same modification time, byte size and path on two successive scans. A changed file is copied to temporary storage before inspection. An unchanged rejected file is not retried on every poll.
3. The bridge checks the GLB header, JSON and binary lengths, one embedded buffer, buffer views, basic mesh data and triangle count. It rejects external buffer or image URIs and the unsupported compressed formats in the [export settings](max-vray.md#manual-export). This is a structural check. It does not replace a complete glTF validator or a rendering test.
4. The SHA-256 of the complete file identifies the model. A same-stem JSON report is used only if its digest matches. The visible manifest includes up to 80 warnings. Matching model, metadata and an existing target file produce no new revision. A metadata change can advance the revision without changing geometry.
5. The bridge installs the hash-named GLB and writes the cache and manifest by replacing temporary files. A rejected input leaves the last accepted manifest intact. Error status is written separately.
6. The [viewer](../site/viewer.js) polls the manifest and status every 1.5 seconds when live. It stages full loads in a Babylon asset container before retiring the old one. A change of project, title, scope or origin reframes the camera. Otherwise the viewer retains its camera even if the layout changes.

The polling intervals are separate from Max export time, browser loading and GPU setup. Sync on save adds a 750 ms delay in Max. A browser can miss intermediate revisions and still load the latest full file.

## When a patch is safe

The bridge computes a signature from the binary chunk and the glTF structure after extracting node transforms and eligible PBR factors. A patch requires the same project, scope, origin and title, a cache matching the previous revision, an unchanged signature and 1–500 changed nodes and materials combined. Animations, skins, node extensions and node matrices disqualify this path. The supported glTF extensions cover texture transforms, clearcoat, specular, IOR and emissive strength. Changes to their parameters or other declared extensions require a reload.

A live patch contains the previous file hash as `base` and a dictionary keyed by glTF node index. Each value contains translation, quaternion rotation in x/y/z/w order and scale. The following is a shape example with an abbreviated hash.

```json
{
  "base": "previous-sha256",
  "nodes": {
    "12": [[1.25, 0, 2], [0, 0, 0, 1], [1, 1, 1]]
  }
}
```

The browser applies a patch only when the base matches its current model and every target resolves to one Babylon node with a quaternion. It checks all targets before mutating any. Babylon 9.40 exposes these pointers through loader metadata, including an internal field. If this mapping changes, the full load path remains available. Retest this behavior when updating Babylon.

A change to the linear base color, metallic or roughness factors of a uniquely named opaque PBR material can use a `surfacePatch`. It includes the transform fields above and a `materials` dictionary of name to [red, green, blue, metallic, roughness]. Clients without this capability reload the GLB. The viewer checks all matches first and updates the underlying values before reapplying overrides. A texture edit, reordered node graph or missed patch needs a full replacement. Max still exports the full scene and the bridge still reads the full file.

### Geometry updates

The [geometry packer](../mesh_patch.py) uses the revision index's accessor hashes, including generated sky colors, to compare meshes independent of byte offsets. A separate signature covers the node graph, attribute formats, material bindings, embedded image data and scene metadata. Unchanged matrix transforms, unlit materials and transmission materials can remain in the scene. Animated, skinned, sparse, morph-target, unknown extension and incompatible scenes fall back to a full load.

When compatible, the live manifest's `meshPatch` contains the previous GLB hash, a digest-named geometry file, byte count, node indices for each updated mesh, expected vertex and triangle counts, and any companion transform or finish edits. The new file contains complete changed primitives, including their UVs and normals. The packer strips material references and unused bytes from interleaved buffers. Up to 128 changed single-primitive triangle meshes and 500 companion changes are eligible. The packet must fit within 16 MiB and 80% of the full GLB size.

The browser verifies the base revision, filename, size and SHA-256, then stages the new geometry with the same Babylon loader. It resolves all placements, replaces each shared prototype once, refreshes bounds and retains the existing scene objects, materials and camera. Missing or invalid packets and ambiguous targets trigger a full GLB load. The viewer uses the new full revision for comparisons. After an upgrade, establish a new baseline before testing incremental edits.

## Live preview versus a hosted review

The [revision index](../revisions.py) hashes each referenced accessor, includes parent transforms and follows material texture references to their embedded bytes. This comparison is independent of the stricter whole-asset signature used for in-place transform patches. The [comparison overlay](revisions.md) fetches the previous GLB on demand. The browser holds sync while comparing and releases the second container when the review closes.

The [presentation controller](../site/presentation.js) handles guided playback, local viewpoint storage, material color overrides and shared links. It pauses browser polling during playback and when saving a view. The optional snapshot settings file is tied to the GLB digest. Only validated viewpoint records, the chosen material and the finish index enter the public manifest. The Pages build never reads this file.

The built-in server binds to loopback and serves only `site/`. It accepts local host names with the current port. A live browser pauses polling while the device dialog is open, while navigating in immersive modes, or when **Pause sync** is selected. The bridge continues watching files.

A [website snapshot](devices.md) contains one model named `scene.glb`. Its manifest marks the site static and omits the patch and scan warnings. The browser reads this manifest without subsequent polling. The sample generator, Max panel, Python server and IWER test runtime are absent.

## Failure boundaries

A failed structural check preserves the last accepted manifest. A browser can still reject a structurally acceptable model. An already open tab may keep displaying an older scene while a fresh tab fails. Check the console, correct the GLB, export it again and verify the revision in a fresh tab before making a snapshot. See [recovery steps](troubleshooting.md).
