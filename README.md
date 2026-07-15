# Print Imposition Studio

Print Imposition Studio is being built as a browser-only, local-first tool for
laying out print products at exact physical sizes. The production target is a
static Cloudflare Pages site: there is no application server, account system,
telemetry service, remote database, or remote image-processing API.

## Current status

This repository is at phase 0. It currently contains a strict React,
TypeScript, and Vite scaffold whose UI is an initialization message, plus the
architecture documentation linked below. Product editing, asset import,
automatic imposition, IndexedDB recovery, colour-managed JPEG export, 16-bit
TIFF export, and project packages are planned for the first delivery; they are
not implemented yet.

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

`npm run test:e2e` is defined in `package.json` for the planned browser suite,
but it is not usable in phase 0: there is no Playwright configuration yet, and
the default discovery incorrectly includes the Vitest files. Task 6 adds the
Playwright configuration and first browser capability proof. Until that task
passes, `test:e2e` is expected to exit non-zero and must not be treated as green
acceptance evidence.

At phase 0, `npm run lint`, `npm run test`, and `npm run build` are the current
non-interactive verification commands.

## Cloudflare Pages

Use these Cloudflare Pages settings:

- build command: `npm run build`;
- build output directory: `dist`;
- application type: root-path static SPA with no server runtime.

Development and Vite preview already send cross-origin isolation headers.
Production `_headers`, the SPA `_redirects` rule, worker/WASM asset copying,
and cache policy are planned delivery work and are not present in this phase-0
scaffold.

## Architecture

- [Architecture](docs/ARCHITECTURE.md)
- [Geometry model](docs/GEOMETRY_MODEL.md)
- [Export pipeline](docs/EXPORT_PIPELINE.md)
- [Implementation plan summary](docs/IMPLEMENTATION_PLAN.md)
- [Approved design](docs/superpowers/specs/2026-07-15-print-imposition-studio-design.md)

The foundational invariant is that persisted layout geometry is authoritative
in millimetres. CSS pixels and export pixels are derived representations and
must never become project authority.
