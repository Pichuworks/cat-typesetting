# Architecture

Print Imposition Studio is a browser-only static application. Its architecture
must preserve exact physical geometry, keep runtime resources out of saved
documents, and ensure the editor and exporters consume the same validated
layout decisions.

## System invariants

- `ProjectDocument` is the only serializable project authority.
- Persisted geometry is in millimetres in Paper Box coordinates; CSS and
  export pixels are derived.
- Original asset and ICC bytes remain local browser/file resources and are
  never replaced by preview pixels.
- Editor previews and professional export are separate consumers of shared
  domain geometry and `RenderPlan`; the editor is not an export raster source.
- A format adapter may encode pixels and metadata but may not recompute layout,
  placement, crop marks, or pixel boundaries.
- JPEG, PNG, PDF, and TIFF are registered behind one `ExportEncoder` contract.
  The registry owns capability reporting, conservative estimates, and encoding
  dispatch; its verified application extension preserves metadata evidence and
  OPFS cleanup without changing the public Blob-returning boundary.
- Capability or memory failure must produce a structured failure. It must not
  silently reduce bit depth, drop ICC conversion, change physical size, or
  select a different renderer.

## Module boundaries

The planned source tree assigns one responsibility to each module:

| Module         | Responsibility                                                         |
| -------------- | ---------------------------------------------------------------------- |
| `app/`         | composition, commands, shortcuts, stores, and i18n                     |
| `components/`  | reusable controls and panels                                           |
| `editor/`      | SVG viewport, selection, rulers, handles, and snapping                 |
| `domain/`      | Zod schemas and public serializable types                              |
| `geometry/`    | units, rectangles, insets, coordinate transforms, intersections        |
| `layout/`      | pure layout candidates, spacing policy, and diagnostics                |
| `crop-marks/`  | pure vector marks and cut plans                                        |
| `rendering/`   | unified `RenderPlan` construction and renderer contracts               |
| `export/`      | capability checks, estimates, output adapters, and binary verification |
| `metadata/`    | JPEG, TIFF, EXIF, ICC, and PPI parsing/writing                         |
| `workers/`     | Comlink worker entry points, progress, and cancellation                |
| `persistence/` | IndexedDB, JSON, package staging, import, and export                   |
| `presets/`     | papers and editable example print conditions                           |
| `tests/`       | fixtures and cross-module integration helpers                          |

Dependency rules are directional and enforceable:

- `domain` has no React dependency.
- `geometry` has no DOM, Canvas, SVG element, or React dependency.
- `layout` may depend on `domain` and `geometry`, but never on `editor` or UI
  components.
- `crop-marks` is pure geometry and never rasterizes output.
- `rendering` reads a validated `ProjectDocument` plus explicit runtime resource
  accessors; it never reads React or editor state.
- `export` consumes a `RenderPlan`; it never imports editor components or
  implements packing and unit conversion.
- React components issue commands and display results. They do not implement
  geometry, packing, crop-mark generation, colour conversion, or high-resolution
  rendering.
- Production React components consume user-facing Chinese copy from
  `app/i18n`. ESLint rejects direct Chinese string, template, and JSX literals
  in non-test TSX files, keeping future locale replacement mechanical.
- Worker progress events are locale-neutral discriminated data. Only the app
  i18n boundary converts their stage, format, percentage, and item counters into
  visible text.

## Persistent and runtime state

State is split into four non-overlapping categories:

| State                  | Lifetime and contents                                                                                                                                         | Serializable |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| `ProjectDocument`      | validated print condition, millimetre geometry, asset descriptors, products, placements, crop-mark/layout requests, colour configuration, and export settings | Yes          |
| `WorkspaceState`       | selection, viewport zoom, visible layers, panels, guides, interaction mode, and transient drag values                                                         | No           |
| `AssetRuntimeRegistry` | original Blob access, Object URLs, preview proxies, decode status, worker handles, and resource identifiers                                                   | No           |
| `ExportJobState`       | estimate, named-stage progress, cancellation, warnings, and structured failure                                                                                | No           |

`Blob`, `File`, `ImageBitmap`, `HTMLImageElement`, `Worker`,
`FileSystemHandle`, and Object URL values must never enter `ProjectDocument`.
An asset descriptor references stable local resource keys instead. Object URLs
must be revoked when a runtime resource is replaced, the project is replaced,
or the application is disposed. Logical resource deletion retains the runtime
entry and IndexedDB Blob for the current history lifetime so undo is lossless;
the deleted descriptor and all placements are absent from saved projects and
portable packages.

IndexedDB persistence stores the validated project separately from original
asset and ICC blobs. Restoration loads and validates the project first, then
resolves resources; a missing resource becomes an explicit relink state rather
than a partially valid runtime object.
The normal 750 ms trailing autosave is flushed as soon as the document becomes
hidden or receives `pagehide`. These lifecycle events start the IndexedDB write
before browser teardown; they do not claim that an already terminating browser
can be held open until an asynchronous transaction completes.
Missing descriptors are excluded from preview restoration even if an orphaned
preview Blob remains. Relinking uses the same import worker and persistence
transaction with an explicit existing asset ID, then replaces metadata in one
project-history command. Deletion detaches placements and input-profile
assignments before removing the descriptor, preserving schema referential
integrity.

Reusable print-condition profiles have their own `printProfiles` object store.
Only `user-created` and `measured` profiles may be written there; immutable
`factory-preset` records are recreated from versioned application presets and
cannot be shadowed by local writes. Profile JSON import and export cross the
same strict Zod validation boundary as project loading. Applying a profile
copies the validated value into `ProjectDocument`, so project autosave and a
portable package remain self-contained even if the reusable library is later
deleted.

Printer calibration targets are derived artifacts, not project geometry and
not reusable-profile records. A pure millimetre planner reads one validated
profile and emits a full-Paper vector sheet whose boundary, corner references,
crosshairs, rulers, and ticks stay inside Printable Box. The encoder converts
those primitives directly to PDF points and intentionally does not apply the
profile's existing calibration transform. `pdf-lib` is loaded only when the
user requests a target, and the completed PDF is reopened to verify its exact
single-page physical size before delivery.

## Editor and history boundary

The SVG editor derives a view from Paper-global millimetres and maps pointer
coordinates back through the inverse viewport transform. Snapping and
constraints operate in millimetres. A move or resize is one history
transaction: pointer down captures the prior project, pointer movement changes
transient state, pointer up commits one entry, and Escape restores the captured
state.

Canvas rulers are also derived views. `editor/ruler` chooses legible physical
minor and major intervals from the current CSS pixels-per-millimetre scale;
`CanvasRulers` positions those ticks against the Paper Stage, so zooming and
scrolling cannot turn them into arbitrary screen-pixel decoration. Boundary
visibility flags stay in component workspace state. Hiding Printable, quality,
Imposition, item boxes, marks, or guides never mutates the validated document
or RenderPlan.

Product-frame edits change Trim geometry and therefore recalculate Bleed, Safe,
and crop marks. Image-content edits change only crop, zoom, offset, alignment,
fit mode, rotation, or opacity. They must not move Trim, Bleed, Safe, or crop
marks.

Image crop editing keeps normalized source geometry as document authority. The
editor fits a complete source proxy into the selected Trim frame, maps the
stored crop into that source view, and converts handle pointer positions back
to normalized coordinates through pure geometry. The optional crop-ratio lock
preserves the current normalized width/height ratio for handle and numeric
size changes. A crop-window drag derives normalized `x/y` from the gesture's
total Paper-space delta and clamps without accumulating pointermove rounding.
The move hit target is enabled only for a crop smaller than the complete source,
so full-source dragging retains the independent image-offset interaction. Each
pointer gesture is one `image-crop` transaction. Normal
preview rendering resolves the same source rectangle and destination used by
`RenderPlan`, then applies an explicit source-pixel-to-Paper-space SVG matrix
for 0/90/180/270 degree rotation; it never screenshots the editor for export.

Effective-resolution thresholds are validated project state rather than UI
constants. `domain/ppi` owns their strict ordering and legacy defaults;
`geometry/effective-ppi` classifies the weaker image axis, while selected-item
properties and RenderPlan preflight consume the same parsed values. Threshold
edits enter history as one snapshot and therefore travel unchanged through
IndexedDB, lightweight JSON, and complete project packages.

Project identity follows the same boundary. Renaming changes only validated
document metadata and participates in normal history/autosave. New Project is
an explicit replacement operation rather than an undoable edit: the UI first
collects and validates a name, then confirmation creates a fresh document ID,
clears runtime Object URLs and workspace selection, and replaces history as one
new recovery root. Cancelling the dialog performs no document or resource
mutation.

`CropMarkSpec` remains serializable project state and is changed through the
same validated command/history path as other production geometry. The current
generator implements automatic/shared-grid and per-item strategies plus
single-line and Trim/Bleed double-line styles. It deduplicates coincident
physical strokes, evaluates every candidate against Printable Box and all Trim
interiors, and can replace a conflicting per-item treatment with shared marks
only when the stored collision policy requests that fallback. Editor SVG,
layout processing, and RenderPlan all call this same generator. Unsupported
100K or registration-colour requests produce a blocking structured diagnostic;
no renderer may silently reinterpret them. For automatic layouts,
`reserveSpace: automatic` intersects the current Imposition Box with the
Printable Box inset by the exterior bleed and crop-mark footprint. Existing
Imposition safety margins satisfy that footprint before any additional space is
reserved. This changes only the next automatic solve box: it never moves manual
placements or silently scales Trim boxes. `manual` relies on the stored
Imposition insets, while `none` performs no layout reservation; both can still
produce processing diagnostics when marks do not fit.

Project-level Imposition insets are edited against
`getImpositionAvailableBoxMm`: Printable Box after the print profile's reusable
user-safety insets, but before project-specific margins. This intermediate box
is the single source for UI maxima. `getImpositionBoxMm` then applies the
validated project insets, and the resulting rectangle is consumed unchanged by
SVG geometry, fixed/optimized layout, mixed layout, and crop-mark reservation.

Corner resizing is split across the same boundary. `editor/resize-geometry`
is a pure Paper-space millimetre function that fixes the opposite corner,
applies the persisted ratio lock, and enforces a positive minimum size. The SVG
handle only converts pointer coordinates and opens a project-store transaction.
Repeated pointer moves replace the validated item rectangle inside that
transaction; pointer-up records one history entry, while Escape or pointer
cancellation restores the captured project snapshot.

Multi-object alignment and distribution use the pure `editor/alignment`
functions and enter the document only through project commands. Commands map
the selected IDs to immutable Trim rectangles, update position without changing
size, and copy the resulting rectangle to an attached image frame. A locked
member makes the complete command a no-op, so the UI cannot claim equal
spacing after only a subset moved. Each alignment or distribution click is one
history entry.

The same pure layer centres one product or a multi-product selection as a group
against either axis of the current Imposition Box. It derives one Paper-space
delta, preserves relative positions and sizes, and applies the resulting Trim
and image-frame rectangles in one validated history snapshot.

Marquee selection is editor-only Paper-space geometry. The pointer rectangle
is normalized in millimetres and intersected with item Trim Boxes; Shift adds
matches to the captured workspace selection. It never mutates the validated
document or opens a project history transaction, and cancellation restores the
selection captured at pointer down.

Duplication is a validated project command, not an editor-side object clone.
It derives one Paper-space offset for the complete selected group, copies Trim
and image-frame geometry together, generates fresh item IDs, and records one
history entry. Product locking is a separate undoable document command;
workspace selection of locked items remains allowed for inspection and
unlocking.

Bleed and Safe editing is also command-based document geometry. The property
surface commits one complete `InsetsMm` value on blur, optionally linking all
four sides, and never derives these values from the SVG preview. Safe edits are
bounded against the current Trim width/height before entering the store; the
project schema independently enforces the same opposing-side sums. Bleed and
Safe have separate history labels so undo restores the exact previous physical
box without moving Trim or image placement.

Product quarter-turn rotation is one document command. It swaps Trim width and
height around the unchanged centre, rotates the image frame and content angle,
and rotates product-relative Bleed/Safe sides clockwise. Crop marks are then
regenerated from the resulting Trim and Bleed geometry. Four turns return the
complete item exactly, and one history entry covers each turn.

A fixed-size automatic solve crosses the document boundary through one atomic
command. It requires a successful placement for every current item ID, validates
Safe against the solved Trim dimensions, then commits Trim rectangles, the
exact discriminated `layoutRequest`, effective spacing strategy, and uniform
Bleed/Safe in one parsed `ProjectDocument`. History and autosave can therefore
never observe a newly solved geometry paired with stale workflow controls.
If scale-down was explicitly allowed, the command preserves the requested
width and height in `layoutRequest`, records the applied factor in the layout
result, and writes only the solved physical dimensions to each
`ProductItem.trimBoxMm`. Presentation must disclose requested dimensions,
applied percentage, and actual dimensions as separate values. Reopening the
layout panel edits the original request rather than treating an already-scaled
Trim rectangle as user intent.

Snapping remains an editor concern and never rounds persisted geometry to a
screen grid. Candidate axes come from Paper, Printable, Imposition, and
non-moving Trim rectangles in millimetres. A drag stores the initial selection
geometry and resolves each event from total pointer displacement, then applies
only the incremental difference to the open project transaction. This avoids
sticky accumulation after a snapped object leaves the screen-space tolerance.
Resize handles reuse point snapping and only render a guide when the resulting
aspect-constrained Trim edge actually reaches that axis. Snap enablement and
keyboard nudge size are workspace state, outside project serialization and
history.

User-authored guides are different from those transient snap indicators. Each
persistent guide is validated project data with a Paper-global axis and
millimetre position, so it survives package/IndexedDB serialization and joins
project history. The selected guide and guide-layer visibility remain
workspace-only state. Locked guides reject move/delete commands but continue
to act as snap candidates; paper changes clamp guide positions to the new Paper
Box rather than converting them through screen pixels.

Direct image-content editing is also split across this boundary. The active
item ID and content-edit overlay are workspace-only state. Double-click enters
the mode; pointer movement issues incremental Paper-space millimetre deltas to
one project transaction, which updates only `ImagePlacement.offsetX/offsetY`.
The item's Trim rectangle, derived Bleed/Safe rectangles, image frame, and crop
marks are not rewritten. Escape cancels an active gesture and leaves the mode;
pointer-up commits exactly one history entry.

Asset-to-product assignment uses the same content boundary. The resource
library writes only an application-specific asset ID into HTML drag data; the
SVG accepts that MIME on a product hit target and calls the same validated
command as the item-properties resource select. Assigning a first asset creates
a standard full-crop placement. Replacing an asset resets source-specific crop
and transforms while preserving frame policies; clearing deletes only the
placement. None of these commands rewrites product or crop-mark geometry, and
each produces one project-history entry.

Automatic fixed-product optimization is a pure `layout/` concern. The
maximum-quantity and maximum-size modes share one shelf-capacity predicate so
the UI cannot preview one feasibility rule and commit another. The former
enumerates combinations of ordinary and rotated rows; the latter performs a
bounded binary search over physical Trim height while preserving the requested
aspect ratio. The resolved dimensions are document authority, not a hidden
scale operation, so successful optimization always reports `scaleApplied = 1`.
React passes the result through one validated project command that creates the
real item IDs, remaps placements, applies geometry, and persists the matching
Zod layout request in one history snapshot.

Every automatic layout mode resolves production spacing through one command-
layer policy. Automatic mode preserves the existing bleed-aware behavior;
explicit common-cut, white-gap, independent-bleed, and independent-channel
choices use the same physical formula before reaching a solver. Independent
channel spacing is `max(userGap, bleedA + bleedB + cuttingChannel)` and requires
a positive channel. The command stores only the resolved strategy, effective
Trim gap, and channel width, so editor reopening and export cannot reinterpret
the original UI state differently.

Mixed-size layout uses the same `LayoutResult` boundary through a single
`layoutMixedSize` strategy entry point. `cut-efficiency` maintains a
non-overlapping Guillotine partition tree and converts that tree directly to a
`CutPlan`. Zero-gap nodes describe one common cut; nonzero-gap nodes describe
two parallel physical cuts and the exact channel width removed between them.
Splits whose other branch contains only waste are removed from the plan, and
tests verify that every bounded cut segment remains outside all Trim interiors.
`sheet-utilization` uses deterministic
Best Short Side Fit MaxRects free-rectangle splitting and does not invent a
guillotine sequence. Both strategies pack `Trim + gap` footprints inside a
virtual bounds extension so the final Trim rectangles reach the real page edge
without losing the required pairwise gap. A failed heuristic result returns
the specific unplaced IDs and `scaleApplied = 1`; it never falls through to a
smaller physical size. The application command maps pre-project placeholders
to persistent item IDs, records `quantityGroupId`, applies the layout, and
persists the discriminated mixed request in one undo snapshot.

## Rendering boundary

RenderPlan treats the Imposition Box as the document-space geometry boundary.
Every complete Item Bleed Box and every initially generated crop-mark segment
must fit there, including manual placements. Printer calibration is applied
after that check, and calibrated content/marks are independently checked against
Printable Box. This keeps user safety margins authoritative without mistaking
calibration correction for a document edit.

The optional printer quality box is a warning boundary rather than a clipping
or scaling boundary. RenderPlan compares calibrated Bleed Boxes against it,
emits `RENDER_CONTENT_IN_QUALITY_WARNING_AREA`, and exposes affected item IDs in
preflight without changing `processingFit`.
Project schema version 2 requires each quality inset to be at least its matching
feed-relative hard inset. Version-one projects are migrated by raising only the
affected quality insets, preserving Paper, Printable, Trim, and placement
geometry while guaranteeing that Quality Box remains inside Printable Box.
Legacy standalone profile JSON and IndexedDB profile-library records pass
through the same normalization before strict validation; repaired local records
are written back with their original ID and save time.

Crop-mark feasibility has three stages. The crop-mark module resolves document-
space collisions and policies first. RenderPlan then calibrates accepted
segments and Trim rectangles together, repeats Printable/Trim feasibility, and
removes any newly invalid segment before pixel snapping. Finally, RenderPlan
computes the exact integer rectangle that the raster worker will allocate for
every snapped butt-cap stroke. A mark whose minimum one-pixel stroke leaves the
output canvas or intersects a rounded Trim rectangle is removed and reported.
All three stages contribute to `processingFit`; calibration or low-PPI rounding
can never turn an unchecked mark into an output operation.

There is one professional rendering path:

```text
validated ProjectDocument + runtime resources
  -> unified RenderPlan
  -> wasm-vips decode and LittleCMS transforms
  -> high-precision tiled composition
  -> JPEG or TIFF format adapter
  -> binary verification
```

Both professional JPEG and professional 16-bit RGB TIFF use that path. The
adapters diverge only for final colour conversion, sample casting, encoding,
and format metadata. This is the architectural invariant that prevents JPEG
and TIFF from drifting to different physical geometry.

Canvas is allowed for interactive previews and for one explicitly labelled
compatibility JPEG fallback. Compatibility JPEG is not the professional JPEG
path, cannot claim controlled embedded-profile conversion, and can never feed
TIFF output. There is no Canvas TIFF fallback.

## Browser capability gate

The professional worker is dynamically loaded only after checking
cross-origin isolation, `SharedArrayBuffer`, WebAssembly SIMD, WebAssembly
exception handling, and required wasm-vips operations. TIFF additionally needs
a proven 16-bit RGB/Deflate/ICC encode and metadata round trip. OPFS and a
synchronous access handle determine whether a seekable streaming target is
available; their absence is handled by a separately budgeted in-memory target,
not by changing output semantics.

A failed professional capability gate disables professional TIFF and reports
the exact missing capability. Canvas compatibility JPEG may remain available,
but the UI must identify the weaker colour guarantee. Supported-browser labels
must be derived from capability results, not user-agent strings alone.

## Static deployment and privacy

Cloudflare Pages runs `npm run build` and serves `dist` as a static root-path
SPA. The deployment sets COOP/COEP/CORP headers required for the professional
worker, forces HTML revalidation, applies immutable caching only to hashed
assets, and serves fonts, icons, workers, WASM, profiles, and fixtures from the
same origin. A post-build verifier rejects missing headers, fallback routing,
remote entry references, Worker chunks, or the WASM binary. Runtime application
code must not call remote storage, analytics, telemetry, font, or image-processing
services.

Complete `.imposition.zip` packages carry `project.json`, byte-identical
original assets, content-addressed ICC resources, and optional non-authoritative
previews. Package opening is staged and transactional: validation failure must
leave the current project and its resource registry unchanged.
The package reader checks path traversal, duplicate paths, local/central ZIP
header agreement, encryption and ZIP64 exclusions, entry count, declared size,
compression ratio, manifest coverage, resource mappings, and SHA-256 before an
atomic IndexedDB transaction installs any entry.
Package writing runs in a disposable dedicated worker. It reads each source
Blob through `ReadableStream`, hashes and Deflates the chunks incrementally,
and synchronously drains fflate output into an OPFS file, so neither source
bytes nor encoded ZIP chunks queue on the main thread. The manifest is written
last after every resource digest is known, without changing package version 1.
Package export owns an AbortController. Cancellation is checked between source
chunks, hashing, compression, and synchronous OPFS writes through a shared
atomic flag. The worker closes its handle before the client removes the partial
temporary ZIP; the project and IndexedDB resources are never mutated.
Where a worker sync access handle is unavailable, the same streaming core
retains encoded ZIP chunks in memory and falls back to one-resource
`arrayBuffer()` reads only when Blob streams themselves are unavailable.

Lightweight `.imposition.json` files use a separate versioned envelope around
the validated `ProjectDocument`. They never embed image, preview, or ICC bytes
and are bounded to 5 MiB before parsing. Import resolves every stable Blob key
against IndexedDB before replacing the project: available local resources stay
linked, while unavailable descriptors become explicit missing records without
discarding placements or physical geometry.

Missing ICC profiles are restored independently from image resources. The
runtime accepts only an exact binary match for an existing descriptor: file and
declared ICC lengths, `acsp` signature, device colour-space signature, and
SHA-256 are verified before persistence. The stable profile ID and all asset,
input-assignment, and output-profile references remain unchanged. Project state
switches to `linked` only after the Blob write succeeds.

New standalone ICC profiles pass an additional capability gate in a disposable
worker. After fixed-header validation, wasm-vips writes the bytes into its
private Emscripten filesystem, LittleCMS loads the profile, and a one-pixel sRGB
source is transformed through the candidate. Only then is the SHA-256 addressed
Blob persisted and its descriptor added through project history. PNG/TIFF may
select built-in sRGB or a linked RGB project profile; format changes between
those two raster encoders preserve the selected output profile.

## Implementation status

The strict domain, geometry, fixed-size, optimized fixed-product, Guillotine,
and MaxRects layouts, crop-mark and cut-plan layers, SVG editor, IndexedDB asset
recovery, immutable RenderPlan, and unified JPEG/TIFF worker paths are
implemented and covered by unit or browser tests. The TIFF adapter uses
`TargetCustom` callbacks over a dedicated-worker OPFS synchronous access handle,
then validates TIFF fields and ICC bytes through bounded random reads. The
in-memory TIFF fallback is capped by a 512 MiB raw-output estimate.
Transactional `.imposition.zip` packages use incremental fflate compression in
a dedicated worker and stream output to a synchronous OPFS handle. The
compatibility path accumulates only encoded ZIP chunks rather than all source
resources. Package import remains bounded, fully validated, and transactional.
The print-condition editor persists
reusable user/measured profiles independently of the project. Verified 16-bit
PNG, exact-page imposition PDF, and full-sheet vector calibration PDF adapters
are implemented. The validated profile's workflow and output-recipe fields are
consumed by the export preflight to produce an exact downstream instruction;
internal enum IDs never appear as user-facing configuration labels. The
profile command also maps `full-sheet-pdf` to PDF/Paper Box and
`printable-area-raster` to Printable Box in the same validated history entry.
Existing raster formats and linked RGB output profiles are preserved when
compatible, while PPI is invariant across every recipe transition. The
export controls remain user-overridable; `export/recipe-consistency` compares
the resulting `ExportSpec` with the profile recipe and returns structured
actual/expected facts for preflight without mutating either model. The
required manual editor toolkit now includes drag/resize,
quarter-turn rotation, numeric geometry, aspect locking, alignment, centring,
distribution, multi-selection, duplication, deletion, locking, snapping, and
persistent guides. Narrow workspaces retain print-condition and imposition
commands, every production-boundary toggle, snapping, and the physical nudge
control by wrapping both toolbars instead of hiding those controls. Exhaustive
packing search remains an optional algorithmic extension beyond the
deterministic Guillotine and MaxRects implementations; measured printer/driver
output validation remains a release-process gate rather than a browser
architecture feature.
