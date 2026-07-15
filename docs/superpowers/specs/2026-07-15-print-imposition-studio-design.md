# Print Imposition Studio Design

## 1. Purpose and delivery scope

Print Imposition Studio is a browser-only, local-first print imposition application for precise physical-size layout. It targets Cloudflare Pages and requires no server, account, telemetry, remote storage, or remote image-processing API.

The first delivery is a working vertical slice rather than a static prototype. A user must be able to:

1. create or restore a project;
2. choose the editable Epson P708 A4 example condition;
3. import JPEG, PNG, or TIFF assets locally;
4. create fixed-size products such as 100 × 148 mm postcards;
5. assign assets, including explicit repeat-or-blank behavior when assets are insufficient;
6. move and resize product frames in millimetres;
7. edit image content independently using contain, cover, stretch, 100% pixel size, physical size, alignment, zoom, offset, and custom crop;
8. run deterministic automatic layout without silent scaling;
9. inspect Printable, Imposition, Bleed, Trim, Safe, quality-warning, and crop-mark geometry;
10. inspect effective PPI and structured layout diagnostics;
11. export a colour-managed JPEG or 16-bit RGB TIFF using one professional rendering pipeline;
12. save and reopen a complete `.imposition.zip` package containing project data, original assets, and referenced ICC profiles;
13. recover the current project from IndexedDB after a refresh.

PNG, PDF, mixed-size MaxRects packing, advanced guillotine packing, calibration sheets, CMYK output TIFF, 16-bit PNG, multipage TIFF, and explicit monitor soft proofing remain later work. Their extension points must exist, but they do not displace the first-delivery vertical slice.

## 2. Visual direction

The selected theme is **Rina Precision**: the dense, square-edged structure of the Asagaya Precision Console combined with the cool grey-blue and muted berry-pink palette associated with the Asagaya Rina theme.

The title bar and status bar use light cool grey-blue surfaces rather than black. Berry pink is reserved for primary actions, focus, and active context. Print geometry uses independent semantic colours so theme colour cannot obscure production meaning:

- Printable Box: red;
- Bleed Box: blue;
- Trim Box: green;
- Safe Box: amber;
- quality-warning boundary: muted warning red;
- selection and snapping: separate interaction blue.

Chinese interface text uses a system sans-serif stack. Measurements, pixel sizes, percentages, PPI, and coordinates use a tabular monospaced stack. No remote fonts are loaded because the professional export pipeline requires cross-origin isolation.

## 3. Authoritative coordinate system

Millimetres are authoritative for all document geometry. CSS pixels and export pixels are derived values only.

All project coordinates use the Paper Box top-left as origin, with X increasing rightward and Y increasing downward. Printable-local conversion helpers translate between Paper-global and Printable-local coordinates without changing the stored authority.

The unit module provides:

```ts
mmToPx(mm: number, ppi: number): number
pxToMm(px: number, ppi: number): number
mmToPt(mm: number): number
ptToMm(pt: number): number
```

Pixel boundaries are rounded independently from their millimetre positions:

```ts
leftPx = round(mmToRawPx(leftMm, ppi))
rightPx = round(mmToRawPx(rightMm, ppi))
widthPx = rightPx - leftPx
```

The renderer never obtains a later boundary by accumulating an already-rounded pixel width.

## 4. Geometry hierarchy

The hierarchy is:

```text
Paper Box
└── Printable Box
    └── Imposition Box
        ├── Item Bleed Box
        ├── Item Trim Box
        └── Item Safe Box
```

- Paper Box is the physical sheet.
- Printable Box is Paper Box minus hard printer insets after converting feed-relative leading, trailing, cross-left, and cross-right values to page-relative insets.
- Imposition Box is Printable Box minus user imposition safety insets.
- Trim Box is the final product size.
- Bleed Box expands from Trim Box by per-side bleed.
- Safe Box contracts from Trim Box by per-side content safety insets.

Valid image, bleed, and crop-mark output must remain inside Printable Box. Content outside Printable Box is never treated as usable output area.

## 5. Module boundaries

The repository follows these responsibilities:

```text
src/
  app/           application composition, commands, shortcuts, i18n
  components/    reusable UI primitives and panels
  editor/        SVG viewport, selection, handles, rulers, snapping
  domain/        Zod schemas and serializable project types
  geometry/      units, rectangles, insets, transforms, intersections
  layout/        pure layout strategies and diagnostics
  crop-marks/    pure vector crop-mark generation and cut plans
  rendering/     render-plan construction and renderer contracts
  export/        output adapters, estimates, metadata, verification
  metadata/      EXIF, JPEG, TIFF, ICC, and PPI parsing/writing
  workers/       Comlink worker entry points and cancellation
  persistence/   IndexedDB, JSON, package import/export, recovery
  presets/       paper and example print-condition profiles
  tests/         test fixtures and cross-module integration helpers
```

`domain` does not depend on React. `geometry` does not depend on DOM APIs. `layout` does not depend on editor components. `rendering` reads only a validated project plus runtime asset accessors. React components never implement packing, unit conversion, crop-mark calculation, or high-resolution export.

## 6. Persistent and runtime state

State is divided into four categories:

1. `ProjectDocument`: serializable millimetre geometry, print condition, asset descriptors, products, image placements, crop marks, layout request, colour configuration, and export settings.
2. `WorkspaceState`: selection, viewport zoom, panel state, guides, layer visibility, current interaction mode, and transient drag values.
3. `AssetRuntimeRegistry`: Object URLs, preview proxies, decode status, runtime handles, and worker-side resource identifiers.
4. `ExportJobState`: progress, cancellation, estimate, warnings, and structured failures.

Blob, ImageBitmap, HTMLImageElement, worker objects, and Object URLs never enter `ProjectDocument`. Object URLs are revoked when an asset is removed, a project is replaced, or the application is disposed.

## 7. Editor interaction and history

The SVG editor maps pointer positions through the inverse viewport transform into Paper-global millimetres. Snapping and constraints operate in millimetres.

Move and resize operations are history transactions:

1. pointer down captures the pre-operation project state;
2. pointer move updates transient state and the live view;
3. pointer up commits one undo entry;
4. Escape restores the pre-operation state;
5. pointer moves never create individual history entries.

Keyboard interaction includes Delete, arrow-key movement of 0.1 mm, Shift + arrow-key movement of 1 mm, undo, redo, save, focus-visible controls, and keyboard-operable numeric fields.

Product-frame mode and image-content mode are independent:

- Product-frame edits change Trim Box geometry. Bleed, Safe, and crop marks are recalculated.
- Image-content edits change only crop, zoom, offset, alignment, fit mode, rotation, and opacity. Trim, Bleed, Safe, and crop marks remain fixed.
- Aspect-ratio locking is optional.
- Asset shortages use an explicit `blank` or `cycle` assignment policy. `blank` is the default and produces an export warning rather than an automatic duplicate.

## 8. Print-condition profiles

Print profiles preserve feed-relative mechanical insets and derive page-relative top, right, bottom, and left values from orientation, feed edge, and paper dimensions.

The first delivery includes:

- an editable Epson P708 A4 example with 3 mm example hard margins;
- editable structures for Canon G580, Epson L15168, and Canon imagePRESS C850 / Fiery without invented universal margins;
- create, duplicate, edit, import JSON, export JSON, and measured-profile save operations;
- workflow, paper, orientation, feed edge, duplex, borderless, feed source, media class, hard insets, quality insets, user safety, calibration offsets, scale error, downstream application, and downstream scaling.

Every factory profile is labelled as an editable example. No example is presented as correct for all media or driver conditions.

## 9. Layout engine

The layout engine is deterministic and pure. It returns `LayoutResult` with independent `geometricFit` and `processingFit` values, utilization, scale, required and available bounds, diagnostics, placements, and optional cut plan.

First-delivery fixed-size layout enumerates:

- sheet and product orientations;
- all-horizontal and all-vertical placement;
- row and column counts;
- mixed-orientation shelf combinations;
- stable tie-breaking based on processing feasibility, utilization, cut simplicity, and top-left ordering.

This supports the three-postcard case by finding a mixed arrangement of two portrait products and one landscape product within approximately 203 × 251 mm.

Spacing is derived from processing intent:

```text
common cut                  = 0
white gap                   = user gap
independent bleed           = bleedA + bleedB
independent bleed + channel = bleedA + bleedB + cuttingChannel
```

If scaling is not allowed, every successful or failed result reports `scaleApplied = 1`. A smaller scale may appear only as a diagnostic suggestion. If scaling is allowed, the applied scale and resulting physical product dimensions are explicit.

The `LayoutStrategy` interface permits later MaxRects and guillotine implementations without changing editor or renderer contracts.

## 10. Crop marks and processing feasibility

Crop marks are vector geometry in millimetres and are generated from Trim Box edges. Regular layouts prefer shared marks.

The generator:

- extracts unique horizontal and vertical Trim boundaries;
- merges coincident or collinear boundaries;
- emits only exterior coordinate marks for shared-grid output;
- never draws a full internal black grid;
- keeps marks outside Trim Boxes and clear of other products;
- respects bleed-derived minimum offsets;
- clips nothing silently at Printable Box;
- emits structured diagnostics for switch-to-shared, shorten, hide-conflicting, or error policies;
- uses physical stroke width and butt line caps;
- defers pixel-grid snapping until raster rendering.

Rule-grid and basic guillotine layouts produce ordered cut-plan steps from the same millimetre geometry.

## 11. Effective PPI

Effective PPI uses source pixels actually consumed by the current crop and the physical placed size:

```text
effectivePpiX = usedSourcePixelsX / (placedWidthMm / 25.4)
effectivePpiY = usedSourcePixelsY / (placedHeightMm / 25.4)
```

The UI shows source dimensions, used pixels, physical dimensions, both effective PPI axes, and configurable quality status. Embedded source DPI is metadata, not the effective-PPI result.

## 12. Unified professional rendering pipeline

JPEG and TIFF share one professional rendering pipeline:

```text
validated ProjectDocument
→ unified RenderPlan
→ wasm-vips source decoding
→ LittleCMS input-profile conversion
→ high-precision linear working space
→ tiled crop, resize, rotate, composite, and crop-mark rasterization
→ format-specific output conversion and encoding
→ binary verification
```

The unified RenderPlan is built from millimetre geometry and contains deterministic pixel boundaries, draw order, image transforms, interpolation policy, mark primitives, and output extent. Format adapters never reimplement layout or geometry.

Canvas is used only for editor previews and an explicitly labelled compatibility JPEG fallback. It is not the primary JPEG renderer and never supplies data to a professional TIFF export.

The professional worker is loaded dynamically. It requires cross-origin isolation, SharedArrayBuffer, WebAssembly SIMD, and WebAssembly exception handling. Supported minimums are Chrome or Edge 95+, Firefox 100+, and Safari 16.4+, with current two major versions as the maintained target. Capability failures disable professional TIFF with exact diagnostics; they do not masquerade as a successful 16-bit export.

## 13. Input decoding and colour management

The first delivery accepts JPEG, PNG, and TIFF. The professional pipeline decodes original blobs rather than browser preview pixels.

TIFF input support includes:

- 8-bit and 16-bit RGB, RGBA, and grayscale;
- 8-bit CMYK;
- strip and tile organization;
- chunky and planar-separate channel organization;
- associated and unassociated alpha, normalized before composition;
- uncompressed, LZW, Deflate, and PackBits compression.

Unsupported sample formats, compression, colour models, extra-channel semantics, or malformed metadata produce specific errors.

Colour-profile rules are:

- embedded ICC is authoritative when present;
- untagged RGB is assigned sRGB;
- untagged grayscale is assigned Gray Gamma 2.2;
- untagged CMYK is blocked until the user assigns an input ICC;
- rendering intent supports perceptual, relative colorimetric, absolute colorimetric, and saturation;
- black-point compensation is configurable;
- the internal composition space is wide-gamut, linear, and high precision;
- editor proxy previews are transformed to display sRGB and are not advertised as calibrated soft proofing.

## 14. Export adapters

All adapters implement:

```ts
interface ExportEncoder {
  id: string;
  label: string;
  isSupported(): boolean;
  estimate(spec: ExportJob): ExportEstimate;
  encode(spec: ExportJob): Promise<Blob>;
}
```

The JPEG adapter converts the professional render result to 8-bit sRGB and writes consistent JFIF Density Unit, JFIF X/Y Density, EXIF X/Y Resolution, and EXIF ResolutionUnit fields.

The TIFF adapter converts to the selected RGB output profile and writes single-page, 16-bit RGB, Deflate-compressed TIFF with embedded ICC, X/Y Resolution, ResolutionUnit, image dimensions, channel layout, and sample-depth metadata.

Every completed output is reparsed before delivery. Incorrect dimensions, bit depth, PPI, profile, compression, or channel interpretation fail the export.

The default Epson Print Layout recipe exports Printable Box. EPL is expected to fit the completed canvas to the matching printable area and does not interpret internal product sizes independently.

## 15. Memory, progress, and cancellation

The export estimate reports pixel dimensions, raw 8-bit and 16-bit storage, expected peak memory, output format, profile conversion, and browser capability.

wasm-vips executes a demand-driven tiled pipeline to avoid multiple full uncompressed canvases. The encoded output may still require contiguous WASM and Blob memory. Exports that exceed a conservative capability budget are blocked before rendering with recommendations to lower PPI or reduce the output range.

Each export uses a dedicated worker. Cooperative cancellation is checked between stages and tiles. If native WASM work cannot stop promptly, cancellation terminates and recreates the worker. Worker crashes never mutate the project or remove persisted assets.

## 16. Persistence and reusable project packages

IndexedDB stores the validated project separately from original asset and ICC blobs. Autosave is debounced and committed transactionally. Restoration loads the project first, then resolves each resource. Missing resources become explicit relink states.

Two portable project formats exist:

1. lightweight `.json`, containing project data but no image or ICC blobs;
2. complete `.imposition.zip`, containing everything required for repeated output.

The complete package is:

```text
project-name.imposition.zip
├── manifest.json
├── project.json
├── assets/
│   └── {assetId}.{originalExtension}
├── profiles/
│   └── {sha256}.icc
└── previews/
    └── {assetId}.webp
```

Original files are preserved byte-for-byte. ICC resources are content-addressed and deduplicated. Previews are optional caches and are never authoritative.

`manifest.json` records package version, application version, creation time, entry paths, MIME types, byte lengths, and SHA-256 digests.

Package opening is transactional:

1. entries are expanded into temporary IndexedDB storage;
2. absolute paths, traversal paths, duplicate paths, excessive entry counts, excessive declared sizes, and suspicious compression ratios are rejected;
3. manifest, hashes, Zod project model, asset references, and ICC references are validated;
4. only a fully valid staged package replaces the current project;
5. failure leaves the current project unchanged.

File System Access API is used for streaming package output when available. Blob download is the compatibility path and performs a memory check before packaging.

## 17. Cloudflare Pages and security headers

The build output is `dist`, with `npm run build` as the Cloudflare Pages build command. The application is a root-path static SPA with no server runtime.

`public/_headers` supplies cross-origin isolation and cache policy, including:

```text
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
Cross-Origin-Resource-Policy: same-origin
X-Content-Type-Options: nosniff
```

Hashed application assets receive long immutable caching. HTML, `_headers`, and `_redirects` receive revalidation-oriented caching. All fonts, workers, WASM, icons, tests, and fixtures are local. No analytics, telemetry, remote database, or remote processing is present.

## 18. Error handling

Errors are structured, recoverable, and user-facing. Categories include validation, geometry infeasibility, processing infeasibility, missing resource, decode failure, unsupported TIFF feature, missing ICC assignment, profile transform failure, capability failure, memory budget, canvas limit, worker crash, cancellation, encode failure, package integrity, and IndexedDB failure.

An export failure leaves the project open and retryable. Import and package-open failures never partially replace the current project. Promise rejections are observed and converted to structured diagnostics.

## 19. Verification strategy

Vitest covers:

- millimetre, pixel, and point conversion;
- independent pixel-boundary rounding;
- feed-relative inset conversion;
- P708 A4 Printable Box and 600 PPI output dimensions;
- centring 155 × 225 mm in Printable-local coordinates;
- A4 two-A5 infeasibility and 97.14% scale suggestion;
- three-postcard mixed-orientation layout;
- bleed-derived minimum gaps;
- shared crop-mark uniqueness, bounds, and collision rules;
- no silent scaling;
- effective PPI calculations;
- JPEG metadata binary round trip;
- TIFF dimensions, 16-bit sample depth, compression, PPI, and ICC tags;
- 16-bit gradient round trip without 8-bit quantization;
- RGB and CMYK ICC colour-patch conversions against reference tolerances;
- rejection of untagged CMYK;
- identical geometry from JPEG and TIFF adapters using the same RenderPlan;
- complete package hash validation and round trip;
- transactional package-open failure;
- history transaction coalescing and autosave recovery.

Playwright covers the required P708 A4 flow, two image imports, 100 × 148 mm products, automatic layout, boundary visibility, gap change, JPEG export summary, refresh recovery, TIFF import, verified 16-bit TIFF export, and complete package reopen after local cache removal.

Generated local fixtures include small JPEG, PNG, 8/16-bit RGB TIFF, CMYK TIFF, ICC profiles, gradients, and colour patches. Tests never depend on the network.

## 20. Architectural risks and mitigations

`wasm-vips` is an early-development browser distribution. Its exact codec, ICC, target-streaming, and worker behaviour must be verified with executable proof tests before depending on an operation. If a required binding is missing, the project will add a small maintained Emscripten binding around libvips/libtiff/LittleCMS rather than silently substituting an 8-bit JavaScript TIFF library.

Cross-origin isolation changes asset-loading rules, so the product uses only same-origin static resources. Professional export modules remain dynamically imported to protect initial load time.

Large 600 PPI 16-bit work remains constrained by browser memory and WASM address space. Tiling reduces working-set pressure but does not eliminate encoded-output memory. The product exposes estimates and hard limits rather than promising every sheet/PPI combination on every device.

Browser colour management cannot guarantee a calibrated display. The application promises explicit file-to-file ICC conversion in the professional export pipeline, not a complete calibrated soft-proof environment.

## 21. Documentation and delivery evidence

Before implementation is reported complete, the repository must include:

- `README.md`;
- `docs/ARCHITECTURE.md`;
- `docs/GEOMETRY_MODEL.md`;
- `docs/EXPORT_PIPELINE.md`;
- `docs/IMPLEMENTATION_PLAN.md`;
- public deployment headers and redirects;
- test and build commands described in the README;
- an explicit completed/not-completed list;
- verified lint, unit-test, end-to-end, and build results;
- known browser, memory, colour, and TIFF limitations;
- Cloudflare Pages deployment instructions;
- prioritized next-stage work.

Completion claims require fresh command output and binary inspection evidence. Unsupported or partially verified behaviour is documented rather than presented as complete.
