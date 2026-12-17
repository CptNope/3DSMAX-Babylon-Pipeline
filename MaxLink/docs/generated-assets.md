# Concept-to-GLB review workflow

The [Blueprint House build](../blueprint/README.md#furnished-edition) uses eleven local ComfyUI and TRELLIS.2 outputs. The MOSS-Image concept workflow generates a 1024 px product view. A selected image is passed through background removal and the TRELLIS.2 mesh and texture workflow. The web preparation script reduces triangle counts and recompresses the color, normal and material maps. Blueprint keeps its generated assets separate from the CC0 catalog.

Generation runs outside the viewer. MaxLink currently accepts the final GLB through **Web assets → Local GLB**. It does not submit jobs or manage a generation queue.

1. **Write a brief.** Choose an original object, target dimensions in meters, intended room, surface finishes, front direction and budget for the intended device. Start with an object that is easy to measure, such as a side table.
2. **Compare concepts.** Generate a small sheet of distinct silhouettes with a consistent camera, neutral background and soft light. Choose one with a clear outline, readable material boundaries and visible supports. Keep the chosen concept and generation settings in a private job folder.
3. **Generate only when the workstation is available.** Use the chosen image with the installed workflow. Keep a separate output folder per job. Record the workflow version, checkpoint, seed and output ID. Leave other queued work untouched.
4. **Inspect the geometry.** Check the underside, joints, wall thickness, missing backs and floating fragments. Set real dimensions, a base-center pivot and a consistent front. Remove baked-in shadows where possible. Inspect UVs and normals and compare the result with the concept from several angles.
5. **Prepare delivery copies.** Export a static, self-contained GLB with embedded textures. Test the full and reduced models with the [processor](processing.md) and [asset editor](web-assets.md). Check silhouettes at eye level, texture scale, performance and contact with the floor. Render fresh previews from the delivery geometry.
6. **Review sharing rights.** Track the concept source, model and checkpoint terms, texture sources, edits and permitted uses for each output. Keep uncertain assets private. Only include assets eligible for the collection's CC0 terms in the public pack. Keep project files, private paths, prompts and local job metadata outside public builds.
