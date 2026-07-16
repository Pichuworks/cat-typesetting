# Print Imposition Studio

Current release candidate: `0.9.0-beta.1`.

Print Imposition Studio is being built as a browser-only, local-first tool for
laying out print products at exact physical sizes. The production target is a
static Cloudflare Pages site: there is no application server, account system,
telemetry service, remote database, or remote image-processing API.

## Current status

The browser-only Beta workflow is implemented and covered by automated domain
and browser tests. The remaining 1.0 release gate is a requirement-by-
requirement audit plus measured output trials on the supported printer/driver
conditions; automated browser evidence cannot prove feed accuracy or driver
scaling. The repository contains the strict React, TypeScript, and Vite
application, validated project and print-condition schemas, millimetre
geometry, editable example print profiles, and a browser capability proof for
the professional imaging path. The application can now
run libvips in a dedicated worker, perform a LittleCMS transform, encode a
16-bit RGB Deflate TIFF, and independently reparse its 600 PPI and embedded ICC
metadata. The domain layer also provides deterministic fixed-size shelf layout,
explicit scale suggestions, mixed orientation for small quantities, and trim
spacing policies without silent scaling. Crop marks are generated as
independent vector geometry with Printable Box/Trim collision diagnostics,
explicit shortening policy, and a deterministic common-cut grid plan. The
generator supports shared exterior marks, independent per-item corner marks,
and Trim/Bleed double lines. A conflicting per-item treatment can switch to
shared marks by explicit policy. The page properties edit enablement, strategy,
physical length, offset, clearance, stroke width, and collision policy in
millimetres. These edits are undoable and autosaved. The current deterministic
renderer supports neutral-black marks; imported 100K or registration-colour
requests fail preflight instead of being silently downgraded. Double lines use
the actual per-side bleed value, and explicitly warn when a zero-bleed side
collapses onto its Trim line. Automatic space reservation currently reports
processing feasibility only and does not move or scale products. Image
placement resolves contain, cover, explicit stretch, 100% pixel,
and embedded-physical-size modes through a shared rotation-aware transform;
the item properties expose fit, Bleed/Trim clipping, alignment, zoom, offsets,
quarter-turn rotation, opacity, and normalized source cropping without moving
Trim or crop-mark geometry. Effective PPI uses the visible source pixels and
placed millimetres. Its high/normal/low boundaries are validated project data,
editable in the export dialog, and shared by the selected-item label and the
RenderPlan low-resolution preflight. Older version-one projects receive the
documented 600/300/200 PPI defaults when opened. A physical size request without usable embedded PPI fails
explicitly, while an image that does not cover declared bleed is reported as
a processing error. These foundations
also include a transactional Zustand project store: drag updates coalesce into
one validated snapshot, undo/redo is capped at 100 entries, and workspace-only
selection, zoom, and export progress stay outside project history. Versioned
IndexedDB stores persist validated project JSON separately from original image,
ICC, preview, and staging Blobs; recovery marks missing resources for relinking.
Autosave uses a 750 ms trailing queue with explicit flush and cancellation.
Pending edits are flushed early when the document becomes hidden or the page is
left, reducing the unload window in which the browser could discard a debounced
IndexedDB write.
Local JPEG, PNG, and TIFF import now runs through a disposable wasm-vips
worker, records bit depth, colour model, embedded PPI and ICC metadata, creates
an sRGB WebP proxy, stores originals before project metadata, and keeps Object
URLs outside the serializable document with explicit revocation.
The application runtime connects these repositories to the editor: imports
show real metadata and preview proxies, project mutations autosave, and a page
reload restores the project plus its runtime-only preview URLs. A missing
original remains an explicit relink state. The SVG item preview consumes those
runtime URLs while the serializable project remains free of Object URLs.
The resource library now supports undoable logical deletion and explicit local
relinking. Deletion detaches every affected placement and input ICC assignment
but retains the session Blob so undo can restore the image without data loss.
Relinking runs the normal decode/ICC/preview pipeline with the original stable
asset ID, restoring existing placements without rewriting product geometry.
Missing assets never display stale previews.
The application now opens directly into the Rina Precision desktop shell:
a light cool-grey title and status surface, compact project toolbar, local
asset library, physical page workspace, page/item/export properties, and
responsive side drawers. At narrow widths the project and canvas toolbars wrap
instead of hiding print-condition, imposition, production-boundary, snapping,
or physical-nudge controls. User-facing copy is centralized in the Simplified
Chinese locale module. Production React components are linted against direct
Chinese string, template, and JSX literals so new UI copy must enter through
that locale boundary. Professional render workers also emit structured progress
facts rather than localized strings; the UI translates them at the same
boundary. The existing 16-bit TIFF and ICC browser proof remains
available from the properties panel.
The toolbar help command now opens a compact, responsive print reference with
the verified workflow, keyboard operations, supported import/export formats,
the float XYZ D50 to RGB ICC raster path, the current PDF colour boundary, and
complete local project-package behavior. It supports Escape and backdrop
closing, focuses the close command on entry, and remains inside a 360 x 800 px
viewport.
The paper and print-condition command now opens a complete profile editor.
Factory examples remain immutable; the first edit creates a user-owned copy.
Users can edit paper/feed conditions, feed-relative hard and quality margins,
page-relative safety margins, calibration, downstream workflow, and output
recipe while seeing the derived page margins and Printable Box. User-created
and explicitly measured profiles are validated and stored in a separate
IndexedDB library, with strict JSON import/export. Saving a measured profile
also applies it to the project, where normal project autosave preserves the
selection across reloads.
Page properties now show the active profile as read-only data and provide an
explicit edit command that opens this same profile editor. The former
single-option select has been removed, so the panel no longer presents a
non-functional choice. The example-value notice is derived from the active
profile and disappears after a measured profile is saved.
The page properties also edit project-level Imposition Box insets as linked or
asymmetric millimetre values. Their limits are derived from Printable Box after
the reusable print-profile safety margins, so an edit cannot exhaust the
available area. The same geometry helper drives the SVG boundary and every
automatic layout mode; changes are undoable, autosaved, and restored locally.
Manual documents and exports now consume that boundary too: complete Bleed
Boxes and initial crop marks outside Imposition fail preflight even when they
remain inside Printable. The bottom status reports live geometric and processing
fit rather than a fixed success label.
The configured quality-warning margins also enter export preflight. Calibrated
Bleed inside Printable but outside the quality box is counted and diagnosed as
a warning without silently moving, scaling, or blocking the job.
The calibration section now generates a lazy-loaded, full-sheet vector PDF
from the current validated paper and Printable Box. It deliberately omits the
existing offset/scale correction, keeps every mark inside Printable Box, and
provides corner references plus horizontal and vertical measurement rulers.
P708 A4 produces two exact 100 mm references on a 210 x 297 mm PDF page. The
browser reparses page geometry before download, and users print at 100% actual
size before entering the measured correction into the reusable profile.
The central workspace now renders Paper, quality, Printable, Imposition,
Bleed, Trim, Safe and shared crop-mark layers as independent SVG geometry
derived from the validated millimetre document. The ruler is generated from
Paper-space millimetres rather than a fixed CSS pattern: minor and labelled
major intervals adapt to zoom while remaining aligned with the scrolling Paper
Stage. Printable, quality, Imposition, Trim, Bleed, Safe, crop-mark, and guide
visibility are independent workspace controls and never change project or
export geometry. A starter 100 x 148 mm product
can be selected and dragged in one undoable transaction, nudged by 0.1 mm (or
1 mm with Shift), deleted, and edited numerically. Product width/height edits
can preserve the stored aspect ratio, the ratio lock is an undoable project
setting, and a product can be rotated by 90 degrees without conflating product
geometry with image-content controls. The same command rotates asymmetric
product-relative Bleed and Safe sides (`top <- left`, `right <- top`) so the
physical edge treatment follows the product rather than staying attached to
the page. A single unlocked product also exposes
four SVG corner handles: dragging resizes its Trim Box in Paper-space
millimetres around the opposite fixed corner, respects the stored aspect-ratio
lock, clamps at a 1 mm minimum, and commits the whole gesture as one undoable
transaction. Escape or pointer cancellation restores the pre-drag snapshot.
The properties and status
surfaces read the same live Zustand project state, including exact output
pixels and raw-memory estimates. Locked products reject destructive geometry
commands.
Selected-product properties now edit Bleed and Safe as four authoritative
millimetre insets. Uniform values start with four-side linking enabled; users
can unlink them for asymmetric production geometry. Each blur is one undoable
project command, impossible Safe sums are rejected rather than clamped or
silently changing Trim, and locked products disable both editors. The live SVG
and IndexedDB recovery consume the same validated values.
Multi-selection now exposes a compact icon toolbar for left/center/right and
top/middle/bottom alignment plus horizontal/vertical equal Trim-gap
distribution. These commands operate on Paper-space millimetre rectangles,
move image frames with their products, preserve dimensions, and create one
undo entry per command. Distribution requires at least three products; a
selection containing a locked product disables the complete arrangement group
instead of partially moving it.
One or more selected products can also be centred as a single group on either
axis of the live Imposition Box. This preserves internal spacing, moves image
frames with their products, and remains one undoable command per axis.
Dragging on empty paper now draws a Paper-space marquee and selects every
intersecting Trim Box. Shift preserves the existing selection and appends
matches; Escape or pointer cancellation restores the selection captured at
gesture start. Workspace selection remains outside project history.
Selected products can be duplicated from the properties panel or with
Ctrl/Cmd+D. One duplicate command offsets the complete unlocked selection by
5 mm without changing its internal arrangement, image frames move with their
Trim Boxes, and the new copies become the active selection. Product geometry
locking is editable and undoable from the same panel.
Dragging or corner-resizing an unlocked product now snaps Trim edges and
centres to Paper, Printable, Imposition, and other-product Trim axes. The
six-screen-pixel tolerance is converted to millimetres at the active canvas
scale, transient full-paper guide lines show the chosen axes, and Alt bypasses
snapping for the active movement. Snapping can be disabled from the canvas
toolbar. The keyboard nudge step is workspace-configurable, defaults to
0.1 mm, and Shift applies exactly ten times that value.
Paper-space persistent guides can now be added vertically or horizontally,
positioned by pointer or exact millimetre input, locked, hidden, and deleted.
Guide changes participate in project undo/redo and IndexedDB recovery, while a
complete drag or numeric edit produces one history entry. Product move and
resize snapping includes unlocked and locked project guides without changing
Trim, Bleed, Safe, or crop-mark geometry.
The toolbar's fit-page command measures the live canvas viewport and fits the
complete Paper Box inside its ruler and stage insets. The calculation is a pure
editor-space transform, respects portrait or landscape paper dimensions, and
clamps to the same 25%-400% range as manual zoom without touching project
history or export geometry.
Double-clicking a placed image now enters a direct image-content mode. Dragging
updates only the placement's millimetre offsets in one undoable transaction;
Trim, Bleed, Safe, and crop-mark geometry remain fixed. The editor shows a
separate content frame, suppresses product resize handles while active, lets
the configured arrow-key step nudge image content, and exits with Escape or an
empty-paper click. Product geometry locking does not block content adjustment.
The same mode now shows the complete source proxy and its normalized crop
window with four draggable corner handles. A drag is one `image-crop` history
transaction, may preserve the current crop ratio, and is clamped to the source
bounds. Once the crop is smaller than the full source, its interior can be
dragged to move the complete window without changing size; a full-source drag
continues to pan image content. Exact percentage fields use the same geometry helper, expose a
persistent ratio lock, and can reset to the complete source. The ordinary SVG
preview maps the resolved source rectangle, quarter-turn rotation, and
millimetre destination through a deterministic matrix matching `RenderPlan`,
instead of relying on browser `slice` approximation. None of these operations
move Trim, Bleed, Safe, or crop marks.
Imported resources can now be assigned independently of layout creation. A
linked asset can be dragged from the resource library onto any SVG product, or
selected/cleared from the keyboard-accessible item properties. Replacement
preserves fit, bleed, alignment, and opacity policy while resetting the old
image's crop, zoom, offset, and content rotation. The command is undoable and
autosaved, and it never changes Trim, Bleed, Safe, or crop-mark geometry.
The fixed-size workflow now creates an exact quantity of products with an
explicit blank-or-cycle asset-shortage policy and runs the deterministic layout
engine against real project item IDs. It keeps geometric and crop-processing
fit separate: two full-size A5 products remain unchanged and report the 97.14%
suggestion, while three 100 x 148 mm postcards produce the tested 203 x 251 mm
mixed-rotation arrangement and report any exterior crop-mark shortfall. Bleed
automatically enforces the minimum sum of adjacent bleed edges and displays the
effective Trim gap.
When the user explicitly permits uniform scale-down, the result summary keeps
the requested Trim size separate from the applied percentage and actual Trim
size. The exact request remains in `layoutRequest`, while solved
`ProductItem.trimBoxMm` rectangles carry the physical output dimensions; reload
therefore restores both facts without turning a scaled result into a new request.
Fixed, optimized, and mixed workflows now expose the same spacing strategy
control: automatic, common cut, white gap, independent bleed, or an explicitly
requested independent cutting channel. The channel path computes the physical
Trim gap as the greater of the user's requested gap and both facing bleed edges
plus the positive channel width. Invalid common-cut/white-gap combinations with
declared bleed are blocked with text diagnostics. The resolved strategy and
channel survive undo, autosave, JSON, and complete project packages.
Re-running that fixed-size solve is one atomic project command: the accepted
Trim placements, exact request, effective spacing strategy, and current
uniform Bleed/Safe values are validated and saved together. One undo restores
all prior values, and IndexedDB recovery reopens the controls with the same
parameters that produced the visible geometry. The first-delivery browser test
also completes the two-image P708 postcard workflow, exports the real 4819 x
6874 pixel JPEG, and independently verifies matching 600 PPI JFIF and EXIF
density fields before testing recovery.
Automatic crop-mark reservation now reduces the solve box for subsequent
automatic layouts by the exterior bleed and mark footprint. Existing
Imposition safety margins count toward that space, so they are not deducted
twice. Manual placement is never moved, `manual` relies on the configured
Imposition margin, and `none` keeps the full solve box while retaining
processing diagnostics.
The same workflow now also supports fixed-size maximum-quantity and
fixed-quantity maximum-size targets. Maximum quantity enumerates ordinary and
quarter-turned shelf rows, including mixed row orientations. Maximum size uses
the same exact-count feasibility predicate while binary-searching the largest
physical Trim dimensions at the requested aspect ratio. Both paths keep
`scaleApplied` at `1`, create and place the resolved products as one undoable
project mutation, persist the corresponding validated layout request, and
restore it from IndexedDB after refresh.
Arbitrary mixed-size imposition is now available from the same dialog. Users
can add and remove named size groups, set each quantity and rotation policy,
and choose deterministic Guillotine cut-efficiency or MaxRects sheet-
utilization packing. Both strategies reserve the requested Trim gap in
millimetres and reject an incomplete original-size packing without scaling.
Guillotine produces a visible common-cut sequence when the Trim gap is zero;
nonzero gaps produce two-cut instructions that remove the exact reserved
channel without crossing a Trim interior. One command creates group-linked products, assigns assets,
applies placement, records the validated mixed request, and restores it after a
reload. These first-stage heuristics are deterministic and tested, but they do
not claim a globally optimal packing for every possible item set.
The shared immutable `RenderPlan` builder is now implemented. It validates a
project snapshot, independently rounds millimetre boundaries into output
pixels, resolves image source/destination/clip rectangles in stable order,
applies measured printer calibration, selects input and output ICC resources,
blocks untagged CMYK, reports effective-PPI and Printable Box preflight facts,
snaps vector crop marks, and produces conservative peak-memory estimates.
Crop marks are checked in document geometry, after calibration, and once more
against their exact snapped pixel rectangles. An offset, scale correction, or
minimum one-pixel stroke cannot silently push a mark outside the output canvas
or through a calibrated and independently rounded Trim Box.
The JPEG metadata layer can now replace conflicting source density values,
write matching JFIF and EXIF inch-based PPI, preserve unrelated metadata and
compressed scan bytes, and reject output that fails independent binary reread.
The export dialog now drives a disposable Comlink worker that decodes original
resources with wasm-vips, converts through LittleCMS into float XYZ D50,
composites placements and crop marks, and encodes verified 8-bit sRGB JPEG,
verified 16-bit RGB Deflate PNG/TIFF, or an exact-size PDF page containing an
8-bit sRGB lossless raster. All four adapters consume the same
`RenderPlan`; input and output transforms use the project rendering intent and
black-point compensation setting. Cancellation terminates the worker without
mutating project data. The export dialog and public encoder boundary both reject
a RenderPlan whose processing preflight fails, so clipped Bleed content or
removed crop marks cannot be downloaded as a production-ready result. Browser
tests reparse downloaded dimensions, PPI, sample depth, compression, ICC
metadata, and PDF page geometry. The export dialog lets
the user choose Printable Box or full Paper Box; the tested A4 PDF is exactly
210 x 297 mm. Its downstream-print summary is derived from the active profile's
application/controller, paper, orientation, border mode, output canvas, and
scaling recipe; it does not assume every job is A4 through Epson Print Layout.
Applying a profile also applies that output canvas atomically: full-sheet PDF
selects PDF/Paper Box, while printable-area raster selects Printable Box and
preserves an existing JPEG, PNG, or TIFF choice. PPI and raster ICC selection
survive every compatible transition.
Users may still override format or range in the export dialog. Preflight then
compares the actual `ExportSpec` with the active profile recipe and shows both
values as a warning instead of silently presenting the override as compliant.
Format selection, browser support checks, memory estimates, and encoding now
enter through one `ExportEncoder` registry. The public encoder boundary returns
a Blob, while the application extension retains independent verification,
progress, cancellation, and OPFS cleanup without adding format branches to the
React dialog.
The Open and Save project commands now round-trip complete `.imposition.zip`
packages. A versioned manifest records every project, original image, ICC, and
optional preview entry with byte length, MIME type, resource mapping, and
SHA-256. Package opening validates ZIP paths, duplicate names, entry and total
sizes, compression ratios, local/central header agreement, manifest coverage,
resource mappings, and digests before one IndexedDB transaction installs the
package and replaces the current project. A browser test clears IndexedDB and
restores the full project from the downloaded package.
Package creation now reads each source Blob as bounded chunks in a dedicated
worker, updates SHA-256 incrementally, and streams fflate output directly into
a synchronous OPFS file. The UI reports that storage path explicitly. Browsers
without a worker sync access handle retain a compatibility path that holds only
the encoded ZIP plus at most one source resource at a time.
Long-running package saves expose a cancel command. Cancellation propagates
through chunk reads, hashing, compression, and OPFS writes, then removes the
partial temporary ZIP without changing project data or stored resources.
The toolbar also exports and opens bounded, versioned `.imposition.json`
metadata files. These lightweight files contain validated layout and resource
descriptors but no image or ICC bytes. Opening one resolves stable Blob keys
against the current browser; unavailable originals remain explicit relink
records while product geometry and placements are preserved. `Ctrl/Cmd+S`
saves the complete package rather than the lightweight file.
Project names are editable validated document data and drive downloaded file
names. Renaming is undoable and autosaved. The New command now opens a named,
destructive-action confirmation instead of immediately replacing the current
autosave; cancelling preserves the complete project, while confirming starts a
fresh project ID, clears workspace selection/history, and becomes the new local
recovery document.
Selected products can be deleted from the canvas selection toolbar or with
Delete/Backspace. Locked selections are preserved, deletion is undoable, and
Ctrl/Cmd+Z plus Ctrl/Cmd+Shift+Z work throughout the non-editing workspace as
well as on the SVG canvas.
The export properties list every project ICC resource and expose exact
relinking for missing profiles. A replacement must match the recorded byte
length, ICC `acsp` header, device colour space, and SHA-256 before it is written
to IndexedDB; successful relinking is one undoable project command and survives
local recovery.
Independent ICC files can now be added through a disposable wasm-vips worker.
The worker writes the candidate into its private virtual filesystem, asks
LittleCMS to load it, and executes a one-pixel profile transform before the
content-addressed Blob and descriptor enter the project. The PNG/TIFF export
dialog allows built-in sRGB or any linked RGB project profile; Gray, CMYK, and
missing profiles remain visible resources but cannot be selected as RGB output.
For source images without an embedded profile, the asset library exposes a
per-resource input ICC assignment. It only offers linked profiles whose colour
space matches the decoded image. Untagged CMYK TIFF remains blocked until a
CMYK profile is explicitly assigned; the assignment is persisted and undoable.

16-bit TIFF now writes through a seekable OPFS target when synchronous access
handles are available. Metadata and ICC bytes are verified with bounded random
reads instead of copying the complete output back into memory. Browsers without
that API use an in-memory target only below a 512 MiB raw-output limit. OPFS
reduces encoded-output copies but does not remove source-decode, colour-transform,
or libvips tile/cache limits. Complete project packages use the same OPFS
principle independently of the imaging renderer. Exhaustive mixed-size search
remains a later algorithm upgrade.

The implemented first delivery is a working vertical slice in which a user can
create or restore a project, use an editable Epson P708 A4 example condition,
import local JPEG/PNG/TIFF resources, arrange fixed-size products in
millimetres, inspect production geometry and effective PPI, export verified
JPEG, 16-bit PNG/TIFF, or exact-page PDF output, and save a complete
`.imposition.zip` package.
The Epson values are examples to measure and edit, not universal printer
margins.

## Privacy boundary

The runtime privacy invariant is: project data, original images, ICC profiles,
previews, and rendered output stay inside the user's browser or in files the
user explicitly opens or saves. The delivered application does not transmit
them over the network. Persistence uses local IndexedDB; portable packages
contain the validated project plus byte-identical original assets and
referenced ICC profiles.

Installing dependencies can contact the npm registry, and deploying the
compiled static files can contact Cloudflare. Those development and deployment
operations are outside the product's runtime data path.

## Commands

Use the pinned dependency graph from `package-lock.json`:

```powershell
npm ci
```

The repository commands are:

```powershell
npm run dev
npm run lint
npm run format
npm run test
npm run test:watch
npm run build
npm run preview
```

`npm run test:e2e` runs local asset recovery, reusable print-profile recovery,
project-package recovery, professional JPEG/PNG/TIFF/PDF export, and the
browser imaging capability proof. Install the
Playwright Chromium runtime once with `npx playwright install chromium`. A
locally installed Chromium channel can be selected without changing source,
for example in PowerShell:

```powershell
$env:PLAYWRIGHT_CHANNEL = "msedge"
npm run test:e2e
```

`npm run lint`, `npm run test`, and `npm run build` are the non-interactive
verification commands.

## Cloudflare Pages

Use these Cloudflare Pages settings:

- build command: `npm run build`;
- build output directory: `dist`;
- application type: root-path static SPA with no server runtime.

Development and Vite preview send cross-origin isolation headers. Cloudflare
Pages receives matching `public/_headers`, the root SPA fallback in
`public/_redirects`, explicit HTML revalidation, immutable caching for hashed
assets, and `nosniff`/referrer/permissions hardening. Vite emits the worker and
WASM as separate lazy-loaded production assets. The build command finishes by
verifying these deployment files, local entry references, Worker chunks, and
the WASM binary in `dist`; a broken static delivery contract fails the build.
Rolldown separates
the initial React/Zustand framework, Zod validation, and icon modules from the
application entry; the current minified application chunk remains below the
500 kB warning threshold.

## Architecture

- [Architecture](docs/ARCHITECTURE.md)
- [Geometry model](docs/GEOMETRY_MODEL.md)
- [Export pipeline](docs/EXPORT_PIPELINE.md)
- [Implementation plan summary](docs/IMPLEMENTATION_PLAN.md)

The foundational invariant is that persisted layout geometry is authoritative
in millimetres. CSS pixels and export pixels are derived representations and
must never become project authority.
