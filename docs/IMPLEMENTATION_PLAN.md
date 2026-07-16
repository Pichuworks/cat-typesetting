# Implementation Plan

This document is the repository-local implementation roadmap. Architecture and
geometry decisions are defined by the adjacent documents and enforced by code
tests; development does not depend on an external skill workflow.

## Current position

Foundation tasks 1 through 11 are complete. The strict scaffold, schemas,
millimetre geometry, editable example profiles, and professional browser
imaging capability gate have automated evidence. Deterministic fixed-size
layout now covers explicit scale diagnostics, mixed small-quantity rotations,
trim spacing rules, and the no-silent-scaling invariant. The first-delivery
summary now distinguishes requested Trim dimensions, the explicitly applied
scale percentage, and actual solved dimensions; diagnostics carry the same
machine-readable values, and browser recovery proves the original request is
not replaced by the scaled result. The first-delivery
crop-mark layer now emits unique exterior coordinate ticks, validates
Printable Box and Trim collisions, separates geometric from processing fit,
and creates a basic common-cut guillotine sequence. The same deterministic
generator now emits per-item corner marks and Trim/Bleed double lines, with an
explicit per-item-to-shared fallback policy. The image placement resolver
now covers five explicit fit modes, quarter-turn
source-crop mapping, nine-point alignment, immutable content panning, and
effective PPI quality thresholds. Item properties expose these controls plus
Bleed/Trim clipping, zoom, offsets, opacity, and normalized crop bounds. The
600/300/200 defaults are now user-configurable validated project settings.
The export dialog edits them with an ordered constraint, while item labels and
RenderPlan low-PPI preflight consume the same values; history, IndexedDB, JSON,
and complete packages preserve the setting, and older version-one projects are
migrated to the defaults.
SVG preview and professional renderer derive the same Bleed-aware frame while
Trim, Safe, and crop-mark geometry remain unchanged. Uncovered declared bleed
is a structured processing failure. The immutable `RenderPlan` builder now fixes
calibrated output pixel boundaries, image source/destination/clip rectangles,
ICC resource selection, crop-mark snapping, draw order, PPI/containment
preflight, and peak-memory estimates before a worker starts. Crop marks now
receive a second feasibility pass after calibration; invalid post-calibration
segments are removed before snapping and block processing even when item Bleed
remains contained. A regression isolates this case with an X offset that moves
only the exterior marks past Printable Box. RenderPlan and the worker now share
the exact integer bounds allocated for snapped butt-cap strokes. A third
feasibility pass removes and diagnoses marks whose minimum pixel stroke leaves
the output canvas or enters an independently rounded Trim rectangle at low PPI.
The disposable production worker
and unified verified JPEG/16-bit PNG/TIFF plus exact-page PDF adapters are complete;
complete validated project packages are also implemented. TIFF output now uses
a seekable OPFS target with a capped in-memory fallback.
The JPEG metadata adapter now replaces conflicting JFIF/EXIF density fields,
preserves unrelated APP segments and scan bytes, and independently verifies
that both representations match the requested integer PPI.
Transactional Zustand history now stores only validated
project snapshots, coalesces pointer interactions, supports required project
commands, caps undo at 100 entries, and keeps workspace state separate.
Versioned IndexedDB repositories now store validated projects and resource
Blobs separately, detect missing asset/ICC keys during recovery, and provide a
750 ms debounced autosave whose flush waits for active writes. Document hiding
and `pagehide` start pending writes before browser teardown.
The complete print-condition editor now manages immutable factory examples and
independently persisted user/measured profiles. It edits all feed, media,
mechanical inset, safety, calibration, workflow, and output-recipe fields,
shows the live page-relative mapping and Printable Box, and supports strict
JSON import/export. Browser coverage proves a measured leading-edge change is
applied, autosaved with the project, retained in the reusable profile library,
and restored after refresh.
Page properties now expose the active profile name plus a real edit command
that opens the shared editor. They no longer render a single-option no-op
select, and the example warning follows `exampleValueNotice` so a saved
measured profile is never mislabeled as factory example data. Component and
browser tests cover both entry points and the warning transition.
Page properties now edit linked or asymmetric project Imposition insets in
millimetres. A centralized pre-inset geometry box accounts for Printable and
print-profile safety boundaries, prevents exhaustion, and feeds both the live
SVG and every automatic layout strategy. Component and browser tests cover
invalid input, exact layout bounds, undo/redo, and IndexedDB restoration.
The same editor now generates an uncorrected full-sheet vector calibration PDF
on demand. Its pure millimetre plan keeps all marks inside Printable Box,
labels the expected paper-edge reference coordinate, selects equal rulers that
fit both axes, and gives P708 A4 exact 100 mm horizontal and vertical baselines.
Unit tests validate geometry and page orientation; browser coverage reparses
the downloaded A4 PDF dimensions and metadata.
Local JPEG, PNG, and TIFF import now performs signature validation, decodes in
a disposable wasm-vips worker, extracts source precision and embedded colour
metadata, writes an sRGB WebP proxy, persists the original first, and owns
runtime-only Object URLs through a revoking registry. Asset metadata and its
ICC resource enter project history as one undoable operation.
The application runtime now restores the current project and preview proxies
from IndexedDB, autosaves project changes, reports lifecycle/import failures,
supports import cancellation, and revokes runtime URLs on cleanup. A browser
test proves local import, placement preview, autosave, reload, and recovery.
The resource library now deletes assets through one undoable logical command,
detaching placements and input ICC assignments while retaining local bytes for
lossless undo. Explicit relinking reuses the import worker with the stable
asset ID, suppresses stale previews for missing originals, restores existing
placements, and survives autosave/reload. Unit, component, history, and browser
tests cover the complete lifecycle.
The Rina Precision application shell is now the default screen, with a compact
project toolbar, resource library, physical page workspace, property tabs,
light title/status surfaces, centralized Simplified Chinese copy, and inert
off-canvas drawers below 900 px. The professional imaging proof remains
available as an expandable property tool rather than occupying the editor.
Remaining component-level Chinese literals have now moved into the locale
module, and ESLint prevents new direct literals in production TSX files.
Professional export progress is also locale-neutral structured data; image
counters, format names, percentages, verification, and delivery stages are
localized only after reaching the application boundary.
The former no-op help icon now opens an accessible, responsive print reference.
Its centralized Chinese copy records the actual workflow and format support,
distinguishes the colour-managed 16-bit raster path from the current 8-bit
sRGB PDF boundary, and explains complete local project packages without
claiming unsupported OutputIntent behavior. Component and narrow-viewport
browser tests cover open, focus-safe close, Escape, and containment.
The workspace now renders Paper, quality, Printable, Imposition, Bleed, Trim,
Safe, selection, and shared crop marks as independent SVG groups from live
project data. Pointer coordinates map through a reversible CSS-to-millimetre
transform; each drag is one transaction, keyboard nudges use 0.1/1 mm steps,
and toolbar undo/redo restores the entire gesture. The former fixed-pixel ruler
decoration is now a Paper-aligned millimetre ruler whose minor and labelled
major steps adapt to zoom. Printable, quality, Imposition, Trim, Bleed, Safe,
mark, and guide groups have independent workspace-only visibility controls;
component and browser tests prove that the controls do not enter project
history or persistence. Selected-product numeric
resizing now honors an explicit persisted aspect-ratio lock, and product
rotation is separate from image-content rotation. Single-selection SVG corner
handles now resize the Trim Box directly in Paper-space millimetres, preserve
the opposite corner and optional aspect ratio, and coalesce the complete
pointer gesture into one undo entry with Escape cancellation. Page and selected-product
properties plus export pixel/memory status are live rather than static.
The status bar now derives geometric and processing fit from shared preflight.
RenderPlan enforces Imposition containment for manual Bleed and initial crop
marks, followed by the existing calibrated Printable and pixel checks.
Quality-warning margins now produce non-blocking calibrated Bleed diagnostics
and an export-summary count. The SVG and RenderPlan crop-mark sets share the
same Imposition boundary.
Project schema version 2 constrains Quality Box to Printable Box and migrates
version-one quality insets without changing product geometry.
Legacy standalone profile JSON and reusable IndexedDB profile records reuse the
same quality-inset migration; repaired library entries are persisted in place.
Selected-product properties now provide linked or asymmetric four-side Bleed
and Safe millimetre editors. Each accepted blur creates one validated history
entry; Safe input is bounded by opposing Trim dimensions, locked products are
read-only, and invalid values revert without a silent clamp. Unit, component,
history, and browser coverage prove independent geometry, SVG updates,
undo/redo, and IndexedDB restoration.
Product rotation now treats Trim, image frame/content, Bleed, and Safe as one
physical object. A shared geometry function rotates asymmetric sides clockwise;
four-turn unit coverage proves reversibility, while Edge coverage proves the
side values, one-step undo/redo, and IndexedDB recovery.
The toolbar fit-page command now measures the live canvas viewport, accounts
for ruler and paper-stage insets, and resolves the largest complete-paper zoom
inside the existing 25%-400% editor range. It uses the same centralized CSS
pixels-per-millimetre constant as the stage, remains workspace-only, and is
covered by pure geometry, component, and browser containment tests.
Multi-selection now exposes six alignment and two equal-gap distribution
commands in the canvas toolbar. They preserve millimetre dimensions, keep
image frames synchronized, reject partially locked selections, and are covered
through command, history, component, and browser tests.
The same toolbar now centres one or more products as a group on either axis of
the current Imposition Box. The command preserves internal spacing, keeps image
frames synchronized, rejects locked selections, and participates in undo/redo,
autosave, and IndexedDB recovery.
Paper-space marquee selection now intersects Trim Boxes independently of
screen pixels, supports Shift-add and Escape rollback, and remains outside the
project history. Unit and browser tests cover the selection gesture.
The editor now duplicates selected products through one project command from
the properties panel or Ctrl/Cmd+D, selects the fresh IDs, keeps image frames
synchronized, and exposes an undoable product-geometry lock control.
The selection toolbar now exposes a discoverable delete command in addition to
Delete/Backspace. Locked selections disable the command; successful deletion
clears workspace selection and remains one undoable project edit. Undo and redo
shortcuts are available outside the SVG whenever focus is not editing text and
no modal dialog is open, while canvas-handled shortcuts are consumed exactly
once.
Move and corner-resize gestures now snap to Paper, Printable, Imposition, and
other Trim edges/centres using a zoom-independent screen tolerance. The SVG
shows transient full-paper snap guides, the canvas exposes an enable switch,
and the workspace stores a user-configurable 0.1 mm keyboard nudge step with a
tenfold Shift multiplier.
Persistent vertical and horizontal guides are now validated Paper-space
project data. The canvas supports exact millimetre entry, pointer dragging,
keyboard nudging, locking, deletion, visibility control, and snapping. Guide
gestures coalesce into single undo transactions, survive IndexedDB recovery,
and are clamped when a paper change reduces the available axis length.
Placed images now support direct content editing from the SVG canvas.
Double-click enters a workspace-only edit mode, pointer dragging changes only
the placement's millimetre offsets inside one undoable transaction, and Escape
exits or rolls back the active gesture. A dedicated overlay replaces product
resize handles while the mode is active; Trim and crop-mark geometry remain
unchanged and are asserted by unit and browser tests.
The overlay now includes a complete-source proxy, the normalized crop window,
and four corner handles. Pure crop geometry supports bounded free resizing and
a persisted current-ratio lock shared by handle and percentage edits; reset
restores the full source. A reduced crop can also be translated as one bounded
transaction from total pointer displacement, while the full-source state leaves
the existing image-content pan target available. The normal SVG preview also consumes the same resolved
source rectangle and destination as RenderPlan through tested rotation-aware
matrices. History tests prove pointer updates coalesce, and browser coverage
drags and undoes a crop while Trim and crop marks remain byte-for-byte stable.
The resource library now assigns linked images directly to existing products by
HTML drag/drop, with a keyboard-equivalent resource select in item properties.
The shared command supports first assignment, replacement, clearing, undo/redo,
autosave, and recovery. Replacement resets source-specific crop/offset state but
does not move Trim, Bleed, Safe, the image frame, or crop marks; browser coverage
compares the SVG geometry before and after every content change.
The fixed-size workflow now replaces products as one undoable command, assigns
available assets under explicit blank/cycle policy, preserves real item IDs in
layout results, and applies only geometrically feasible layouts. UI diagnostics
prove the no-silent-scaling A5 case and distinguish it from the geometrically
valid three-postcard layout whose default exterior crop marks do not all fit.
Independent bleed raises the effective Trim gap to at least both adjacent bleed
edges and reports that adjustment in the workflow.
All fixed and mixed automatic modes now share an explicit production-spacing
selector. Common cut, white gap, independent bleed, and independent cutting
channel resolve through one command-layer policy; the channel formula includes
both facing bleed edges and a required positive channel width. Invalid
bleed/common-cut combinations are diagnosed before layout, while the effective
gap, strategy, and channel are stored in the validated request and restored
from IndexedDB. Unit, component, and browser tests measure the resulting 7 mm
Trim gap for 2 + 2 mm bleed and a 3 mm channel.
Applying a later fixed-size solve now commits its placements and the complete
solve specification atomically. The validated layout request, spacing policy,
uniform Bleed, and uniform Safe values therefore cannot drift from the visible
Trim geometry; one history entry undoes or redoes the complete change. Browser
coverage changes a two-postcard gap, verifies the geometry changed, exports and
reparses a 600 PPI P708 JPEG, then reloads the assets, placements, previews, and
saved gap from IndexedDB.
The page properties now expose the implemented crop-mark controls: enablement,
automatic/shared/per-item strategy, physical length, offset, clearance, line
width, collision policy, and reserve-space policy. Changes use validated
Zustand history and IndexedDB autosave. Per-item marks and Trim/Bleed double
lines are enabled and consumed by the same SVG, layout, and RenderPlan geometry.
Zero-bleed line coincidence is reported explicitly. 100K and registration
colour remain disabled in the UI, while imported requests for those modes fail
processing preflight. Automatic reservation intersects the current Imposition
Box with the Printable Box inset by bleed and the exterior mark footprint for
all automatic-layout modes. It accounts for existing safety margins, reports
the resulting solve box, and returns a structured failure when no space remains.
Manual placements are not moved; `manual` and `none` retain explicit user
control.
Fixed-size maximum-quantity and fixed-quantity maximum-size modes are now
implemented through a shared shelf-capacity solver. Mixed rotated rows are
enumerated for quantity optimization; maximum-size optimization binary-searches
the largest authoritative Trim dimensions at the requested ratio without
reporting a scale operation. Both modes atomically create real products, apply
placements, persist their discriminated Zod request, participate in undo/redo,
and restore from IndexedDB. Unit, component, history, and browser tests cover
the 3-postcard maximum and the approximately 143.77 x 204 mm two-up A5-ratio
result.
Arbitrary mixed-size imposition now expands validated named quantity groups and
routes them through one deterministic strategy interface. Cut-efficiency uses
a non-overlapping Guillotine partition and exposes its zero-gap common-cut tree
as a numbered cut plan. Sheet-utilization uses Best Short Side Fit MaxRects
with free-rectangle pruning. Both reserve physical gaps, allow rotation only
per group, keep `scaleApplied = 1`, and return explicit unplaced-item failures.
The dialog supports group add/remove/edit, both strategy targets, common
bleed/safe/gap controls, asset shortage policy, live diagnostics, and cut-plan
display. The project command maps temporary IDs to real group-linked products
and persists the mixed Zod request in one undoable snapshot; browser coverage
proves undo/redo and IndexedDB restoration. Nonzero gaps now produce explicit
two-cut channel sequences whose bounded strokes are verified against every Trim
interior. Exhaustive global optimization remains later algorithm work.
The export dialog now exposes format and PPI commands, physical/pixel output
facts, low-PPI and containment diagnostics, peak-memory risk, named progress,
cancellation, and verified download delivery. Browser tests exercise a real
local image through float XYZ D50 into JPEG, 16-bit PNG, 16-bit TIFF, and an
exact-size PDF page and reparse the output metadata/page geometry.
Processing feasibility is now a hard delivery gate in both the dialog and the
public encoder contract; failed Bleed or crop-mark preflight cannot be bypassed
by a later caller.
All four formats now enter that pipeline through a single `ExportEncoder`
registry. Its public contract returns Blob output and exposes support plus
RenderPlan-derived estimates; the verified application extension retains
parsed metadata, cancellation, progress, and OPFS cleanup. The export dialog no
longer selects a worker path directly.
The export dialog now exposes Printable Box/Paper Box range selection, with a
browser-tested 210 x 297 mm full-paper A4 PDF.
The Open/Save commands now round-trip `.imposition.zip` files containing the
validated project, byte-identical originals, ICC profiles, and available WebP
previews. Import rejects unsafe ZIP paths, duplicate or undeclared entries,
size/compression anomalies, mapping mismatches, and digest failures before one
transaction installs the project. Browser coverage clears IndexedDB and
reopens the downloaded package.
Package creation now shares one incremental writer between its OPFS and memory
targets. A dedicated worker streams each Blob through SHA-256 and fflate into a
synchronous OPFS handle; the compatibility target retains only encoded ZIP
chunks and never aggregates every original resource. Browser coverage verifies
the OPFS path and reopens its downloaded archive through the unchanged strict
import boundary.
Package saves are now cancellable from the toolbar. An AbortSignal and shared
atomic flag stop resource streaming and synchronous OPFS writes, while client
cleanup closes the worker and removes the partial package without mutating the
project.
The same toolbar now opens and exports versioned lightweight
`.imposition.json` files without resource bytes. Import validates the complete
project before mutation, resolves referenced Blobs against IndexedDB, preserves
placement geometry, and exposes absent images as relinkable resources. Browser
coverage proves the cross-storage relink workflow, while `Ctrl/Cmd+S` remains
the complete-package shortcut.
Project naming is now a validated undoable document command used by package and
export filenames. New Project opens a focused confirmation dialog with an
explicit name and replacement warning; cancel is non-mutating, while confirm
creates a fresh project ID, clears runtime previews and workspace selection,
resets history, and is covered through autosave/reload browser behavior.
The export properties now expose linked and missing ICC resources. Exact ICC
relinking validates binary length, header signature, colour space, and SHA-256,
writes the Blob before one undoable descriptor replacement, and persists across
refresh without changing any image or output-profile reference.
Standalone ICC import now runs a real LittleCMS load and one-pixel transform in
a disposable wasm-vips worker before content-addressed persistence. Linked RGB
profiles are selectable as 16-bit PNG/TIFF output, the selection survives
PNG/TIFF format changes, and browser coverage reparses a custom-profile TIFF to
prove exact ICC embedding.
The asset library now closes the untagged-CMYK input path with per-resource ICC
assignment. Only linked, colour-space-compatible profiles are offered; embedded
ICC remains authoritative, and assignment changes participate in undo/redo and
project persistence without changing placement or trim geometry.
The production TIFF adapter now writes to a seekable OPFS `TargetCustom` in the
dedicated worker. A random-access TIFF reader validates dimensions, 16-bit RGB,
Deflate, PPI, and ICC bytes without loading the complete output. Atomic
cancellation unwinds libtiff and removes partial files; browsers without a sync
access handle retain a strictly capped in-memory fallback. Browser tests prove
both successful OPFS delivery and cancellation cleanup.
Professional encoder availability now derives from one synchronous capability
gate covering cross-origin isolation, SharedArrayBuffer, WebAssembly SIMD,
WebAssembly exception handling, Worker, and Blob support. It reports exact
missing primitives and does not treat optional OPFS streaming as an encoding
requirement. Cloudflare Pages headers now separate HTML revalidation from
immutable hashed assets and add basic response hardening. `npm run build`
finishes with a static verifier for headers, SPA fallback, local entry
references, Worker chunks, and the imaging WASM binary.

The browser workflow is suitable for a labelled Beta deployment after each
fresh regression run. A 1.0 production claim additionally requires the final
requirement audit and measured printer/driver trials; feed accuracy, downstream
scaling, and physical cut registration cannot be established by browser tests.
Responsive verification now covers a 600 px workspace where all Printable,
quality, Imposition, Trim, Bleed, Safe, crop-mark, guide, snapping, and physical
nudge controls remain visible instead of being removed at the breakpoint. A
360 px browser inspection additionally proves that print-condition and
imposition commands remain reachable and that the scrolling imposition and
export dialogs retain their fixed actions without overlap.
Export preflight now consumes the saved downstream workflow and scaling recipe.
P708 browser coverage verifies the measured profile produces an Epson Print
Layout/A4/portrait/bordered/fit-printable-area instruction, while component
coverage proves Fiery, A3 landscape, borderless, controller, and no-scaling
values cannot fall back to the former hard-coded A4 advice.
The output-canvas recipe is now operational rather than descriptive: applying
`full-sheet-pdf` atomically selects PDF/Paper Box, and returning to
`printable-area-raster` selects Printable Box while preserving compatible
raster format, PPI, and ICC state. Unit tests cover both transitions, TIFF ICC
retention, and undo; Edge coverage applies the profile and verifies the actual
export controls.
Manual format/range overrides now receive a separate recipe-consistency
preflight. Unit coverage enumerates all three accepted raster adapters and both
range failures; Edge coverage changes an applied full-sheet PDF to Printable
Box and verifies the explicit current-versus-expected warning.

## Execution waves

1. **Foundation and risk proof.** Establish the scaffold, architecture,
   serializable schemas, millimetre geometry, editable example profiles, and a
   browser proof that wasm-vips can decode, colour-transform through ICC, and
   write a verified 16-bit RGB TIFF.
2. **Domain and editor vertical slice.** Implement deterministic layout,
   processing spacing, crop marks, effective PPI, transactional history, local
   asset import, IndexedDB recovery, the application shell, SVG editing, and
   automatic layout.
3. **Professional export and reusable projects.** Build the shared
   `RenderPlan`, metadata readers/writers, professional workers, JPEG, PNG, TIFF,
   and PDF adapters, export UI, ICC resource handling, cancellation, and transactional
   `.imposition.zip` round trips.
4. **Integration and delivery.** Complete keyboard access and diagnostics,
   local Playwright fixtures and workflows, Cloudflare Pages headers and
   fallback, performance/memory budgets, documentation evidence, and a fresh
   full regression run.

Dependencies flow forward through these waves. Later UI work must not invent
temporary geometry or export contracts that bypass earlier domain proofs.

## Task 6 hard imaging capability gate

Task 6 must prove in a cross-origin-isolated browser worker that the installed
wasm-vips build can:

- create an RGB gradient from `ushort` samples;
- perform the required LittleCMS ICC transform;
- encode TIFF with Deflate while omitting any `bitdepth: 16` option;
- reparse output as RGB `[16, 16, 16]`, 600 PPI, with a non-empty ICC profile;
- expose required browser features including `SharedArrayBuffer`, WebAssembly
  SIMD, and WebAssembly exception handling.

Any failed assertion is a hard stop before Task 7. The failure evidence must be
recorded in [the export pipeline](EXPORT_PIPELINE.md), including vips
configuration, capability results, the missing operation, and parsed TIFF
summary. The plan must then receive a separately reviewed Emscripten binding
task for the observed gap. The invariant is that the project does not guess a
binding surface and does not substitute an 8-bit JavaScript TIFF encoder.

Task 6 passed on 2026-07-15 in a cross-origin-isolated Chromium worker using
libvips 8.18.3, Emscripten 6.0.0, and LittleCMS 2.19.1. The reparsed output was
32 x 24 pixels, RGB `[16, 16, 16]`, Deflate compression tag `8`, 600 x 600 PPI,
and contained a 480-byte output ICC profile. Browser capability checks also
confirmed SharedArrayBuffer, WASM SIMD, WASM exception handling, OPFS, and a
synchronous file access handle. The Playwright proof is
`tests/e2e/vips-capabilities.spec.ts`.

## Delivery checkpoints

Each implementation task follows a failing-test, implementation, passing-test
cycle and lands as a scoped commit. Wave 4 validates privacy and static paths,
builds `dist` with `npm run build`, and checks the browser workflows against
the same cross-origin isolation boundary used by Cloudflare Pages.

The first delivery is complete only when the current README's completed-scope
claims match reproducible tests and metadata inspection. Passing unit tests
alone cannot establish browser imaging capability, 16-bit TIFF correctness,
ICC correctness, package integrity, or memory feasibility.
