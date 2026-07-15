# Print Imposition Studio

Print Imposition Studio is being built as a browser-only, local-first tool for
laying out print products at exact physical sizes. The production target is a
static Cloudflare Pages site: there is no application server, account system,
telemetry service, remote database, or remote image-processing API.

## Current status

Foundation work is in progress. The repository contains the strict React,
TypeScript, and Vite application, validated project and print-condition
schemas, millimetre geometry, editable example print profiles, and a browser
capability proof for the professional imaging path. The application can now
run libvips in a dedicated worker, perform a LittleCMS transform, encode a
16-bit RGB Deflate TIFF, and independently reparse its 600 PPI and embedded ICC
metadata. The domain layer also provides deterministic fixed-size shelf layout,
explicit scale suggestions, mixed orientation for small quantities, and trim
spacing policies without silent scaling. Shared single-line crop marks are
generated as exterior vector geometry with Printable Box/Trim collision
diagnostics, explicit shortening policy, and a deterministic common-cut grid
plan. Image placement resolves contain, cover, explicit stretch, 100% pixel,
and embedded-physical-size modes through a shared rotation-aware transform;
effective PPI uses the visible source pixels and placed millimetres. A physical
size request without usable embedded PPI fails explicitly. These foundations
also include a transactional Zustand project store: drag updates coalesce into
one validated snapshot, undo/redo is capped at 100 entries, and workspace-only
selection, zoom, and export progress stay outside project history. They are not
yet the full editor or export UI. Versioned IndexedDB
stores persist validated project JSON separately from original image, ICC,
preview, and staging Blobs; recovery marks missing resources for relinking.
Autosave uses a 750 ms trailing queue with explicit flush and cancellation.
Local JPEG, PNG, and TIFF import now runs through a disposable wasm-vips
worker, records bit depth, colour model, embedded PPI and ICC metadata, creates
an sRGB WebP proxy, stores originals before project metadata, and keeps Object
URLs outside the serializable document with explicit revocation.
The application runtime connects these repositories to the editor: imports
show real metadata and preview proxies, project mutations autosave, and a page
reload restores the project plus its runtime-only preview URLs. A missing
original remains an explicit relink state. The SVG item preview consumes those
runtime URLs while the serializable project remains free of Object URLs.
The application now opens directly into the Rina Precision desktop shell:
a light cool-grey title and status surface, compact project toolbar, local
asset library, physical page workspace, page/item/export properties, and
responsive side drawers. User-facing copy is centralized in the Simplified
Chinese locale module. The existing 16-bit TIFF and ICC browser proof remains
available from the properties panel.
The central workspace now renders Paper, quality, Printable, Imposition,
Bleed, Trim, Safe and shared crop-mark layers as independent SVG geometry
derived from the validated millimetre document. A starter 100 x 148 mm product
can be selected and dragged in one undoable transaction, nudged by 0.1 mm (or
1 mm with Shift), deleted, and edited numerically. The properties and status
surfaces read the same live Zustand project state, including exact output
pixels and raw-memory estimates. Locked products reject destructive geometry
commands.
The fixed-size workflow now creates an exact quantity of products with an
explicit blank-or-cycle asset-shortage policy and runs the deterministic layout
engine against real project item IDs. It keeps geometric and crop-processing
fit separate: two full-size A5 products remain unchanged and report the 97.14%
suggestion, while three 100 x 148 mm postcards produce the tested 203 x 251 mm
mixed-rotation arrangement and report any exterior crop-mark shortfall. Bleed
automatically enforces the minimum sum of adjacent bleed edges and displays the
effective Trim gap.
The shared immutable `RenderPlan` builder is now implemented. It validates a
project snapshot, independently rounds millimetre boundaries into output
pixels, resolves image source/destination/clip rectangles in stable order,
selects input and output ICC resources, blocks untagged CMYK, snaps vector crop
marks, and produces conservative memory estimates. Production encoding still
remains separate and incomplete.
The JPEG metadata layer can now replace conflicting source density values,
write matching JFIF and EXIF inch-based PPI, preserve unrelated metadata and
compressed scan bytes, and reject output that fails independent binary reread.

Resize handles, multi-object marquee/alignment UI, maximum-quantity and
mixed-size workflow UI,
colour-managed production export, and project packages remain in development
and must not be treated as implemented yet.

The planned first delivery is a working vertical slice in which a user can
create or restore a project, use an editable Epson P708 A4 example condition,
import local JPEG/PNG/TIFF resources, arrange fixed-size products in
millimetres, inspect production geometry and effective PPI, export verified
JPEG or 16-bit RGB TIFF output, and save a complete `.imposition.zip` package.
The Epson values are examples to measure and edit, not universal printer
margins.

## Privacy boundary

The runtime privacy invariant is: project data, original images, ICC profiles,
previews, and rendered output stay inside the user's browser or in files the
user explicitly opens or saves. The delivered application must not transmit
them over the network. Planned persistence uses local IndexedDB; planned
portable packages contain the validated project plus byte-identical original
assets and referenced ICC profiles.

Installing dependencies can contact the npm registry, and deploying the
compiled static files can contact Cloudflare. Those development and deployment
operations are outside the product's runtime data path.

## Commands

Use the pinned dependency graph from `package-lock.json`:

```powershell
npm ci
```

The commands available in the phase-0 scaffold are:

```powershell
npm run dev
npm run lint
npm run format
npm run test
npm run test:watch
npm run build
npm run preview
```

`npm run test:e2e` runs the browser imaging capability proof. Install the
Playwright Chromium runtime once with `npx playwright install chromium`. A
locally installed Chromium channel can be selected without changing source,
for example in PowerShell:

```powershell
$env:PLAYWRIGHT_CHANNEL = "msedge"
npm run test:e2e
```

At phase 0, `npm run lint`, `npm run test`, and `npm run build` are the current
non-interactive verification commands.

## Cloudflare Pages

Use these Cloudflare Pages settings:

- build command: `npm run build`;
- build output directory: `dist`;
- application type: root-path static SPA with no server runtime.

Development and Vite preview send cross-origin isolation headers. Cloudflare
Pages receives matching `public/_headers`, the root SPA fallback in
`public/_redirects`, and immutable caching for hashed assets. Vite emits the
worker and WASM as separate lazy-loaded production assets.

## Architecture

- [Architecture](docs/ARCHITECTURE.md)
- [Geometry model](docs/GEOMETRY_MODEL.md)
- [Export pipeline](docs/EXPORT_PIPELINE.md)
- [Implementation plan summary](docs/IMPLEMENTATION_PLAN.md)

The foundational invariant is that persisted layout geometry is authoritative
in millimetres. CSS pixels and export pixels are derived representations and
must never become project authority.
