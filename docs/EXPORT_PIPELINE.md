# Export Pipeline

Professional JPEG, PNG, TIFF, and PDF export must share one colour-managed
renderer. A format adapter is allowed to finalize samples and metadata, but it
must not create a second geometry or composition implementation.

## Pipeline invariant

```text
validated ProjectDocument
  -> unified RenderPlan
  -> original-blob decoding in wasm-vips
  -> LittleCMS input-profile conversion
  -> high-precision linear working space
  -> demand-driven tiled crop, resize, rotate, composite, and mark rasterization
  -> format-specific output conversion and encoding
  -> independent binary verification
```

`RenderPlan` is built once from Paper-global millimetre geometry. It contains
the output extent, independently rounded pixel boundaries, stable draw order,
image transforms, explicit Trim/Bleed fit and clip rectangles, interpolation
policy, and crop-mark primitives. JPEG, PNG, TIFF, and PDF adapters consume the
same plan and may not recalculate those values. The shared plan also records whether
declared bleed is completely covered; unfilled bleed is a processing error
exposed before worker startup.

The pipeline is unified at geometry, resource decoding, ICC conversion,
high-precision composition, preflight, progress, and cancellation. It cannot
be one identical byte encoder because JPEG requires 8-bit sRGB sample
quantization and JPEG metadata, while TIFF requires 16-bit RGB samples,
Deflate tags, and seek-aware TIFF metadata. Those format-specific adapters are
deliberately narrow consumers of the same composed plan rather than separate
renderers.

The renderer reads original asset and ICC bytes through runtime accessors.
Browser preview proxies and Canvas pixels are never professional export inputs.
The serializable project stores resource identifiers, while IndexedDB or a
validated `.imposition.zip` package supplies the bytes.

Format selection is routed through the `ExportEncoder` registry. Every adapter
accepts the same `ExportJob`, reports support before allocation, derives raw and
peak-memory estimates from the immutable RenderPlan, and exposes a public
Blob-returning encode operation. The application uses the verified extension
of that contract so downloaded files retain independently parsed metadata and
temporary OPFS ownership. Adding another format must register an adapter; it
must not add a component-level branch or recompute geometry.

## Source decoding and ICC rules

The planned first-delivery professional decoder accepts:

- JPEG and PNG supported by the verified wasm-vips build;
- TIFF with 8-bit or 16-bit RGB, RGBA, or grayscale samples;
- TIFF with 8-bit CMYK samples;
- strip or tile organization;
- chunky or planar-separate channels;
- associated or unassociated alpha, normalized before composition;
- uncompressed, LZW, Deflate, or PackBits compression.

Unsupported sample formats, compression, colour models, extra-channel
semantics, or malformed metadata fail with a specific decode diagnostic. The
decoder must not route a TIFF through the browser preview path to make it
appear supported.

Profile assignment is deterministic:

- an embedded ICC profile is authoritative;
- untagged RGB is assigned sRGB;
- untagged grayscale is assigned Gray Gamma 2.2;
- untagged CMYK is blocked until the user assigns an input ICC profile.

LittleCMS performs the source-to-working and working-to-output transforms with
the selected rendering intent and black-point compensation setting. The
working space is wide-gamut, linear, and high precision. Preview conversion to
display sRGB is not a calibrated monitor soft proof and must not be labelled as
one.

Standalone ICC import uses a disposable validation worker before persistence.
It checks the fixed ICC header and 16 MiB size boundary, writes the bytes to the
worker's Emscripten filesystem, loads them through LittleCMS, and executes a
one-pixel transform. The main thread then stores the profile by SHA-256 and adds
its validated descriptor in one undoable command. PNG and TIFF can select any
linked RGB project profile; unavailable, Gray, and CMYK profiles cannot be
chosen as RGB output. The encoder independently verifies that the selected ICC
bytes are embedded in the result.

For untagged source resources, `inputProfileAssignments` is edited from the
asset library as an undoable project command. The command requires a linked ICC
whose device colour space matches the decoded asset. Embedded profiles remain
authoritative and cannot be overridden by a dormant assignment. Untagged CMYK
continues to fail preflight until the user explicitly selects a CMYK profile.

## High-precision composition

wasm-vips evaluates a demand-driven tiled graph. Source images are decoded from
their original blobs, normalized for alpha semantics, transformed to the
working profile, and cast to a high-precision working format before crop,
resize, rotation, and composition. Crop marks are rasterized from the same
millimetre vector primitives and composited in stable document order.

The implemented crop-mark output supports automatic/shared-grid and per-item
strategies, single lines, and double lines aligned independently to Trim and
Bleed edges. Physical length, offset, clearance, stroke width, strategy, and
style are read from the validated `CropMarkSpec`; format adapters cannot
substitute their own defaults. The shared generator resolves collisions before
the RenderPlan snaps each accepted stroke to pixels. A zero-bleed double line
coincides with its Trim line and is reported rather than duplicated. 100K and
registration-colour requests remain blocking preflight errors because the
current RGB pipeline cannot truthfully represent their separation semantics.
Before RenderPlan construction, `automatic` reserve-space policy constrains
automatic layout solving to the Printable Box inset by bleed and the exterior
mark footprint. It does not alter existing manual placements or export-time
geometry. `manual` and `none` skip this solve-box adjustment; RenderPlan
preflight still rejects marks that cannot be represented inside Printable.

The generator's accepted document-space segments are not assumed to remain
valid after printer calibration. RenderPlan transforms every segment and Trim
rectangle with the same offset/scale, reruns Printable containment and Trim-
interior exclusion, and filters new failures before pixel snapping. These
post-calibration diagnostics independently block `processingFit` even when the
item's calibrated Bleed Box still fits.

Pixel snapping is a separate feasibility boundary. RenderPlan and the worker
share one integer pixel-bounds function for butt-cap strokes. RenderPlan checks
those exact bounds against the output canvas and every independently rounded,
calibrated Trim rectangle before it freezes the operation list. This catches
low-PPI cases where a physical 0.1 mm stroke becomes one pixel and rounding
eliminates a sub-pixel clearance. Failed marks are reported, block
`processingFit`, and never reach the worker.

Intermediate image handles must have explicit lifetime management. Tiling
reduces working-set pressure but does not eliminate WASM heap, codec, encoded
output, or Blob allocation limits.

## JPEG adapter

Professional JPEG output is converted to sRGB, dithered and cast to 8-bit
samples, then encoded. The adapter writes consistent physical-resolution
metadata:

- JFIF Density Unit is inches;
- JFIF X and Y Density equal the requested integer PPI;
- EXIF ResolutionUnit is inches;
- EXIF XResolution and YResolution equal the requested PPI.

The completed bytes are reparsed. Dimension or JFIF/EXIF density mismatch fails
the job and no successful Blob is returned. The density writer and independent
binary reader are implemented: existing JFIF/EXIF density segments are replaced,
unrelated APP segments and compressed scan data are preserved, and both inch
resolution representations must match before delivery.

## TIFF adapter

Professional TIFF output is single-page, 16-bit RGB, Deflate-compressed, and
tagged with the selected RGB output ICC profile, X/Y resolution, resolution
unit, dimensions, channel layout, sample depth, and predictor metadata.

The libvips image is cast to `ushort` before TIFF encoding. This `ushort`
format is the authority for 16-bit samples; there is no `bitdepth: 16` TIFF
save option, and the adapter must not pass one. In particular, libvips'
8-bit-oriented `bitdepth` option is not a substitute for creating a
`ushort` image.

The completed bytes are reparsed and must report the expected dimensions,
`[16, 16, 16]` samples, RGB photometric interpretation, Deflate compression,
requested PPI, and embedded ICC digest. Any mismatch is an export verification
failure, not a warning.

## PNG adapter

Professional PNG output is converted through the selected RGB output ICC
profile, cast to 16-bit RGB samples, and encoded with Deflate. The adapter
replaces any encoder-provided physical-density chunk with one canonical `pHYs`
chunk whose pixels-per-metre values are independently derived from the target
PPI.

The completed PNG is reparsed with signature, chunk-boundary, CRC, IHDR/IEND,
and unique-`pHYs` validation. It must report the expected dimensions, 16-bit
truecolour type, metre-based density, and an embedded ICC profile whose bytes
match the selected output profile.
Any mismatch fails the export instead of returning a nominally successful
Blob.

## PDF adapter

PDF output uses the same composed RenderPlan raster after LittleCMS conversion
to 8-bit sRGB. A verified, lossless PNG intermediate is passed to a separate
on-demand PDF worker. `pdf-lib` embeds that raster exactly once on a page whose
width and height are calculated directly from millimetres using
`points = millimetres / 25.4 * 72`.

The user explicitly selects Printable Box or Paper Box as the export extent.
That same selected range determines RenderPlan pixels and the PDF page size; no
format switch silently changes the physical range.

The export summary separately derives downstream-print instructions from the
validated `PrintConditionProfile`: application/controller, paper name,
orientation, bordered or borderless mode, and `downstreamScaling`. This advice
is presentation of the saved print recipe, not a hard-coded EPL/A4 default and
does not alter RenderPlan geometry.

Applying a print profile synchronizes its canvas recipe with the serializable
`ExportSpec` before RenderPlan construction. `full-sheet-pdf` selects the PDF
adapter and Paper Box; `printable-area-raster` selects Printable Box and keeps
an existing JPEG, PNG, or TIFF adapter, falling back from PDF to JPEG. PPI is
preserved, as is a PNG/TIFF RGB output-profile selection whenever the raster
adapter remains compatible. This profile/export change is one undoable project
command, so history and autosave cannot observe a contradictory intermediate
state.

Format and range remain explicit user overrides after a profile is applied.
Before export, a pure consistency check compares the actual format/range with
the recipe: printable-area raster accepts JPEG, PNG, or TIFF on Printable Box;
full-sheet PDF requires PDF on Paper Box. A mismatch is displayed with current
and expected values. It is not silently repaired and does not change physical
geometry.

The PDF worker reopens its result and verifies one page, exact point dimensions,
and the embedded raster pixel dimensions. The professional wasm-vips worker is
terminated before PDF packaging starts so its WASM heap is not retained beside
the PDF worker. Cancellation terminates whichever worker is active.

This first PDF adapter is an sRGB raster PDF. It does not claim a PDF
OutputIntent, CMYK PDF generation, vector preservation of source images, or
PDF/X conformance. Those are separate future colour/prepress extensions.

## Printer calibration PDF

The calibration target is a separate vector-only path and does not consume a
`RenderPlan` or image resources. Its pure planner derives Paper and Printable
geometry from a validated print profile, creates a Printable-contained border,
corner/centre crosshairs, millimetre ticks, and equal horizontal/vertical
reference lengths, then converts each independent millimetre coordinate to PDF
points. A4 uses 100 mm references; smaller sheets select the longest standard
reference that fits both axes.

The target must not apply the profile's current offset or scale values because
those are the unknowns being measured. It is printed as a full-sheet PDF at
100% actual size. For a nominal reference length `L` measured as `Lm`, the
first correction is `scale = L / Lm`. For a reference coordinate `P` measured
from the paper edge as `Pm`, the corresponding pre-compensation is
`offset = P - scale * Pm`. The generated PDF prints the expected top-left
reference coordinate so the sign is explicit. A second target print verifies
the correction before the profile is saved as measured.

This path embeds only standard PDF fonts and vector operators. The encoder
reopens the result and verifies one page with exact Paper dimensions before the
browser creates the download Blob. It remains dynamically imported so it does
not add `pdf-lib` to the initial application bundle.

## Seekable targets and OPFS

TIFF encoding requires a seekable target. In a dedicated worker, the preferred
large-output path wraps an OPFS `FileSystemSyncAccessHandle` with a libvips
`TargetCustom` implementation:

- `onWrite` writes at the current file position;
- `onRead` supports libtiff reads when requested;
- `onSeek` implements absolute, relative, and end-relative seeks;
- `onEnd` flushes the access handle; the worker closes it in `finally` after
  random-access verification.

The production worker now uses this path for TIFF. It parses the first classic
TIFF IFD through bounded random reads and compares the embedded ICC in 64 KiB
chunks, so verification does not materialize the complete file. The main thread
receives an OPFS-backed `File` for download and retains the temporary entry for
the browser's download-consumption window before disposal. If synchronous OPFS
is unavailable, the in-memory buffer path is permitted only when the estimated
raw 16-bit RGB output is at most 512 MiB. Target selection does not alter bit
depth, ICC handling, PPI, or geometry.

Complete project packages preserve original asset bytes and referenced ICC
profiles with a versioned SHA-256 manifest. The current implementation uses
asynchronous fflate workers and a Blob download compatibility target, with ZIP
directory limits checked before decompression and full manifest verification
before atomic IndexedDB installation. Streaming ZIP entries to File System
Access/OPFS remains the large-package extension target.

## Memory estimation and limits

Before rendering, the estimate reports output pixel dimensions, output range,
format, profile transforms, browser capabilities, and at least these byte
counts:

```text
8-bit RGBA preview floor                    = width * height * 4
16-bit RGB output floor                     = width * height * 3 * 2
full-frame float RGBA working-image equivalent = width * height * 4 * 4
```

PDF preflight additionally reserves one 8-bit RGBA-equivalent buffer for the
lossless intermediate and packaging copies.

The full-frame working-image value is an accounting equivalent, not a claim
that a Canvas or complete float frame is allocated. Demand-driven tiled vips
evaluation may never materialize that full frame. Peak memory also includes
decoded source tiles, the configured vips cache, colour-transform
intermediates, encoder state, the encoded target, and any WASM-to-JavaScript or
Blob copy required by the selected target. The estimate uses a conservative
safety allowance and the detected browser/device budget. An export above that
budget is blocked before rendering with concrete options such as lower PPI or
a smaller output range. Tiling must never be described as making arbitrary
sheet sizes safe.

## Progress and cancellation

Each export owns a dedicated worker and reports named stages: validation,
resource loading, decode/profile conversion, composition, encoding,
verification, and delivery. Cooperative cancellation is checked between
stages and tiles and requests the active vips image to stop.

Progress messages cross the worker boundary as locale-neutral discriminated
facts, including image counters, output format, and encoder percentage. The
application i18n layer converts those facts into visible text; render workers
do not embed Chinese UI copy or own locale policy.

TIFF cancellation uses an atomic flag in a `SharedArrayBuffer`. The synchronous
target callbacks check it between libtiff writes, throw before the next file
mutation, and unwind through `finally` to close the access handle. The main
thread allows two seconds for cooperative unwind before terminating the worker,
then removes the partial OPFS entry with lock-release retries. Browser coverage
cancels a 600 PPI TIFF during encoding and verifies that no temporary entry
remains. Cancellation must not mutate `ProjectDocument`, delete persisted assets
or ICC profiles, or close the editable project.

Complete project-package export uses the same ownership rule. Its toolbar save
command becomes a cancel command while the package worker is active. Both OPFS
and memory paths check cancellation between Blob chunks; the client waits for
cooperative handle release, terminates the disposable worker, and removes the
partial `print-imposition-package-*` entry before reporting cancellation.

## Browser capability boundary

The professional path requires cross-origin isolation, `SharedArrayBuffer`,
WebAssembly SIMD, WebAssembly exception handling, wasm-vips decode/ICC/encode
operations, and a verified 16-bit TIFF metadata round trip. Capability proof is
a hard implementation gate: a missing binding or incorrect TIFF result stops
work before dependent layout and export features are claimed.

Canvas is limited to editor previews and an explicitly named compatibility
JPEG adapter. That adapter may use `createImageBitmap` and
`OffscreenCanvas`, must still consume the shared `RenderPlan`, and must report
`browser-srgb-compatibility` rather than a professional colour guarantee. It
rejects TIFF, embedded-profile guarantees, and 16-bit requests. There is no
Canvas compatibility path for TIFF.

## Failure invariants

Decode, ICC assignment, profile transform, capability, memory, cancellation,
worker, encode, and binary verification failures are structured and retryable.
A failed job leaves the project and resource stores intact. No failure path may
silently change format, sample depth, output range, physical dimensions,
profile, or renderer.

`processingFit` is an execution gate, not an informational badge. The export
dialog disables delivery and every public encoder rejects the plan before
resource loading when calibrated Bleed, crop-mark, or pixel-snap preflight has
failed. The user must correct the geometry or explicitly disable the conflicting
production feature and build a new valid RenderPlan.

The dedicated-worker capability proof and production RenderPlan worker are
implemented and browser-tested. The immutable plan independently rounds all
physical boundaries, resolves calibrated source/destination/clip geometry,
selects deterministic ICC resources, snaps crop marks, and reports PPI,
containment, and conservative memory preflight facts. A disposable Comlink
worker decodes originals, converts inputs into float XYZ D50 with LittleCMS,
composites images and marks, then encodes verified 8-bit sRGB JPEG, 16-bit RGB
Deflate PNG/TIFF, or an exact-page sRGB raster PDF. Completed output is
independently reparsed before delivery. The PDF client and PDF worker are
separate lazy production assets; they are not included in the main bundle or
the normal professional render worker.

TIFF encoded bytes no longer require a contiguous wasm-vips/JavaScript output
buffer when synchronous OPFS is available. OPFS does not eliminate libvips
decode, transform, composition, tile-cache, or WASM limits, so the common
preflight budget still blocks unsafe jobs. PNG, JPEG, PDF intermediates, and
project ZIP packages continue to use bounded in-memory output targets.
