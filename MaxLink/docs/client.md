# Present a project to a client

[Open the pavilion in presentation mode](https://cptnope.github.io/3DSMAX-Babylon-Pipeline/?project=courtyard#present=1&upright=1&auto=1) · [Export a tour](presentations.md#export-an-entire-tour) · [Quest and phone setup](devices.md)

Select **Present** in the top bar. The model fills the workspace and the audience can walk, orbit, switch views, play the guided tour or open **VR & phone**. **Exit** restores the editing tools. On a phone, open **Options** in the editor to reach the settings below.

## Check sharing rights

Choose the deliverable with the client before exporting. An interactive site includes downloadable assets. Screen sharing, stills and video are useful when the agreement covers those formats. Confirm the permitted audience, design rights and confidentiality requirements for each.

1. Make a delivery copy. Inventory geometry, alternatives, furniture, textures, HDR environments, logos, fonts and linked media. Check the terms for the exact intended delivery, including whether recipients can extract the files. See [Chaos guidance on commercial use](https://support.chaos.com/hc/en-us/articles/4403292893329-Can-I-use-Cosmos-assets-commercially).
2. Remove restricted sources from the delivery copy. Hiding a layer or embedding it in a GLB still leaves the bytes available. Use independently designed replacements, cleared generated assets or a collection whose terms permit redistribution. Check the rights to prompts, references and outputs too.
3. Inspect the final GLB and the entire site folder, including older revisions and unused files. Retain required notices, change descriptions and license links. The [Blueprint credits](../blueprint/credits.txt) apply to that example. Each client project needs its own review.
4. Verify the client link from a separate browser profile. Use host access controls for confidential projects. Recheck every release. The local sync bridge and the browser editor do not perform legal clearance.

## Prepare a branded snapshot

1. Open **Presentation → Camera & branding**. Type the firm name as it should appear in the header. Leave it blank to show MaxLink.
2. Set the camera controls. Choose **Present on website open** to open the published walkthrough in client mode.
3. Pick the design option, visual style and finishes. Use **Present** to review the result. Select **Exit** before exporting.
4. Select **Export tour settings**. Check the names, material choices and viewpoints in the JSON file. Drag it onto **Create Website.cmd** while the same revision is active.
5. Upload only the new [snapshot folder](devices.md#host-only-the-snapshot) to the intended HTTPS host. Test the URL on a separate device before the meeting.

The presentation layout hides controls and local note markers. Anyone with access can exit the layout and download the model, including hidden schemes. Use access controls on the host for confidential work. The firm name is stored in the exported settings. A live preview or a link alone cannot change branding on an existing site.

## Set the camera

- **Two-point perspective** corrects converging verticals without moving the camera. Try the corner of the pavilion, then the entry path. Correction fades at steep angles to avoid extreme distortion and switches off in Plan and device sessions.
- **Auto exposure** samples three upward rays up to 12 m from the camera. Moving under an opaque ceiling adds up to 0.6 EV of fill, gradually. Trees and overhangs can also trigger the adjustment. This is a preview heuristic. It does not measure daylight or read V-Ray exposure.
- **Exposure** adjusts brightness from −2 to +2 EV. The readout includes automatic fill. Plan, inspection tools, sun studies and immersive sessions use only the manual offset.

These choices can travel with the snapshot and the viewpoint link. [Video export](visuals.md#build-a-camera-sequence) uses the active camera settings. The firm header, HTML controls and notes stay outside the recording.

## Retain material choices

With **Keep finishes** off, changing materials restores the previous material. Turn it on to keep several choices at once. For example, choose Walnut for oak, then choose Cast concrete for stone. Use the first swatch to clear one finish, **Reset finishes** to clear all, or uncheck **Keep finishes** to return to single-material comparisons.

The live preview remembers up to 100 choices in this browser, scoped to the preview site, project, origin, title and export scope. A [tracked finish](revisions.md#keep-a-finish-through-a-rename) follows the same Max object assignment through a rename. Other finishes require exact, unique material names. A missing, ambiguous or ineligible material is skipped. Texture choices also require UVs. Save a Max file before relying on recall. Older title-only palettes are left untouched and must be selected again.

Hosted sites start with the exported choices or the ones encoded in a link. Use a new review JSON and snapshot to update the published defaults. The Max file and source GLB are untouched.

## Share a view by QR code

On a hosted snapshot, open the desired view, select **Present** if appropriate and use the QR icon beside **Copy link**. Scan the code or choose **Save QR image** for a meeting slide. Both controls use the same URL. The browser generates the code locally. No QR service receives the link.

The URL includes the page path and a fragment with camera position, active scheme, style, material names, finishes and presentation preferences. Private notes, personal view names and local HDR files stay out. Query parameters are excluded, so use a stable path that opens without a query string. A large set of material overrides can exceed QR capacity. In that case use **Copy link** or publish the choices as snapshot defaults.

A local address such as 127.0.0.1 opens on the device scanning it. Share the hosted HTTPS URL for a phone or Quest.
