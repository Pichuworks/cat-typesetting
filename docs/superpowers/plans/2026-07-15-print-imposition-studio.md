# Print Imposition Studio Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the first complete browser-only Print Imposition Studio delivery, including millimetre-authoritative layout, SVG editing, colour-managed JPEG and 16-bit RGB TIFF export, IndexedDB recovery, and reusable project packages.

**Architecture:** A validated serializable `ProjectDocument` is the single source of truth. Pure geometry, layout, crop-mark, effective-PPI, and RenderPlan modules feed both the SVG editor and one wasm-vips/LittleCMS professional export pipeline; format adapters diverge only at final JPEG or TIFF encoding. Runtime blobs, previews, workers, and export jobs remain outside the project model, while IndexedDB and `.imposition.zip` packages preserve original assets and referenced ICC profiles.

**Tech Stack:** React 19.2.7, TypeScript 6.0.3 strict, Vite 8.1.4, Zustand 5.0.14, Zod 4.4.3, SVG, Canvas 2D preview fallback, Web Workers, Comlink 4.4.2, exifr 7.1.3, wasm-vips 0.0.18, idb 8.0.3, fflate 0.8.3, hash-wasm 4.12.0, pdf-lib 1.17.1 as the phase-2 PDF extension dependency, Vitest 4.1.10, Playwright 1.61.1, ESLint 10.7.0, @eslint/js 10.0.1, globals 17.7.0, and Prettier 3.9.5.

---

## Execution waves

1. **Foundation and risk proof:** scaffold, documentation, schemas, geometry, profiles, and a browser proof that wasm-vips can decode, colour-transform, and write verified 16-bit TIFF.
2. **Domain and editor vertical slice:** layout, crop marks, effective PPI, history, asset import, IndexedDB, Rina Precision shell, SVG editing, and automatic layout.
3. **Professional export and reusable projects:** RenderPlan, metadata parsers, unified worker, JPEG/TIFF adapters, export UI, ICC management, and complete package round trips.
4. **Integration and delivery:** accessibility, Playwright flows, documentation, Cloudflare headers, performance budgets, and fresh verification evidence.

## Planned file map

```text
package.json                         scripts and pinned dependencies
vite.config.ts                       aliases, worker/WASM assets, test config
eslint.config.js                     strict lint rules
playwright.config.ts                 isolated preview-server E2E config
public/_headers                      COOP/COEP and cache policy
public/_redirects                    SPA root fallback
docs/ARCHITECTURE.md                 module and state boundaries
docs/GEOMETRY_MODEL.md               millimetre coordinate rules
docs/EXPORT_PIPELINE.md              vips/ICC/export and memory behaviour
docs/IMPLEMENTATION_PLAN.md          delivery-wave summary and plan link
src/domain/*.ts                      Zod schemas and public serializable types
src/geometry/*.ts                    units, boxes, insets, transforms, snapping
src/presets/*.ts                     papers and editable example profiles
src/layout/*.ts                      spacing, fixed-size candidates, diagnostics
src/crop-marks/*.ts                  shared marks, feasibility, cut plans
src/metadata/*.ts                    EXIF/JPEG/TIFF/ICC binary parsing
src/rendering/*.ts                   unified RenderPlan and pixel boundaries
src/export/*.ts                      capabilities, estimates, adapters, verification
src/workers/*.ts                     Comlink professional export worker
src/persistence/*.ts                 IndexedDB, autosave, package staging
src/editor/*.tsx                     SVG viewport and interactions
src/components/*.tsx                 panels, dialogs, toolbar, status bar
src/app/*.ts(x)                      Zustand stores, commands, i18n, application shell
src/tests/fixtures/*                 locally generated image/profile fixtures
tests/e2e/*.spec.ts                  required browser workflows
```

### Task 1: Scaffold the strict static application

**Files:**
- Create: `package.json`
- Create: `index.html`
- Create: `tsconfig.json`
- Create: `tsconfig.app.json`
- Create: `tsconfig.node.json`
- Create: `vite.config.ts`
- Create: `eslint.config.js`
- Create: `.prettierrc.json`
- Create: `.prettierignore`
- Create: `.gitignore`
- Create: `src/main.tsx`
- Create: `src/app/App.tsx`
- Create: `src/app/styles.css`
- Create: `src/tests/setup.ts`

- [ ] **Step 1: Install the pinned runtime and development dependencies**

Run:

```powershell
npm init -y
npm install react@19.2.7 react-dom@19.2.7 zustand@5.0.14 zod@4.4.3 comlink@4.4.2 exifr@7.1.3 idb@8.0.3 fflate@0.8.3 hash-wasm@4.12.0 wasm-vips@0.0.18 pdf-lib@1.17.1
npm install -D typescript@6.0.3 vite@8.1.4 @vitejs/plugin-react@6.0.3 @types/react@19.2.17 @types/react-dom@19.2.3 @types/node@26.1.1 vitest@4.1.10 @vitest/coverage-v8@4.1.10 jsdom@29.1.1 @testing-library/react@16.3.2 @testing-library/user-event@14.6.1 fake-indexeddb@6.2.5 @playwright/test@1.61.1 eslint@10.7.0 @eslint/js@10.0.1 globals@17.7.0 typescript-eslint@8.64.0 eslint-plugin-react-hooks@7.1.1 eslint-plugin-react-refresh@0.5.3 prettier@3.9.5
```

Expected: `package-lock.json` is created and `npm audit` does not report an unresolved critical runtime vulnerability.

- [ ] **Step 2: Configure scripts and strict compiler options**

Set these `package.json` scripts:

```json
{
  "scripts": {
    "dev": "vite",
    "lint": "eslint . && prettier --check .",
    "format": "prettier --write .",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:e2e": "playwright test",
    "build": "tsc -b && vite build",
    "preview": "vite preview"
  }
}
```

Use `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `useUnknownInCatchVariables`, and aliases for `@/app`, `@/domain`, `@/geometry`, `@/layout`, `@/rendering`, `@/export`, and `@/workers`.

Configure identical development and preview headers in `vite.config.ts` so Playwright can exercise the professional pipeline:

```ts
const isolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Resource-Policy': 'same-origin',
};
```

Assign `server.headers` and `preview.headers` to `isolationHeaders`. Configure Vitest with `environment: 'jsdom'`, `setupFiles: ['src/tests/setup.ts']`, and exclude `tests/e2e/**`.

- [ ] **Step 3: Create the minimal application entry point**

```tsx
// src/app/App.tsx
export function App() {
  return <main aria-label="Print Imposition Studio">正在初始化 Print Imposition Studio…</main>;
}
```

```tsx
// src/main.tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import '@/app/styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root application mount point');
createRoot(root).render(<StrictMode><App /></StrictMode>);
```

- [ ] **Step 4: Verify the configuration-only scaffold**

Run:

```powershell
npm run lint
npm run test
npm run build
```

Expected: lint passes, Vitest reports no failing tests, and `dist/index.html` exists.

- [ ] **Step 5: Commit**

```powershell
git add package.json package-lock.json index.html tsconfig*.json vite.config.ts eslint.config.js .prettier* .gitignore src
git commit -m "chore: scaffold strict browser application"
```

### Task 2: Write phase-0 architecture documentation

**Files:**
- Create: `README.md`
- Create: `docs/ARCHITECTURE.md`
- Create: `docs/GEOMETRY_MODEL.md`
- Create: `docs/EXPORT_PIPELINE.md`
- Create: `docs/IMPLEMENTATION_PLAN.md`

- [ ] **Step 1: Write the required documents from the approved design**

Each document must state a concrete invariant:

```markdown
<!-- docs/GEOMETRY_MODEL.md -->
# Geometry Model

All persisted geometry is expressed in millimetres in Paper Box coordinates.
Export pixels and CSS pixels are derived and are never written back as authority.
```

`docs/EXPORT_PIPELINE.md` must include the unified vips pipeline, 16-bit TIFF rule, ICC assignment policy, OPFS target strategy, cancellation, memory limits, and Canvas compatibility boundary. `docs/IMPLEMENTATION_PLAN.md` links to this plan and lists the four execution waves.

- [ ] **Step 2: Check documentation completeness**

Run:

```powershell
rg -n "millimet|Paper Box|Printable Box|16-bit|ICC|TIFF|Cloudflare|memory" README.md docs
```

Expected: every required topic appears in at least one durable document and no unresolved placeholder marker exists.

- [ ] **Step 3: Commit**

```powershell
git add README.md docs/ARCHITECTURE.md docs/GEOMETRY_MODEL.md docs/EXPORT_PIPELINE.md docs/IMPLEMENTATION_PLAN.md
git commit -m "docs: add architecture and export documentation"
```

### Task 3: Define the serializable Zod domain model

**Files:**
- Create: `src/domain/common.ts`
- Create: `src/domain/print-profile.ts`
- Create: `src/domain/layout.ts`
- Create: `src/domain/export.ts`
- Create: `src/domain/project.ts`
- Create: `src/domain/index.ts`
- Create: `src/tests/builders.ts`
- Test: `src/domain/project.test.ts`

- [ ] **Step 1: Write failing schema tests**

```ts
import { describe, expect, test } from 'vitest';
import { ProjectDocumentSchema } from '@/domain';

describe('ProjectDocumentSchema', () => {
  test('rejects runtime object URLs and accepts millimetre geometry', () => {
    const result = ProjectDocumentSchema.safeParse({
      schemaVersion: 1,
      id: 'project-1',
      name: '明信片',
      printProfile: makeP708Profile(),
      impositionInsetsMm: { top: 0, right: 0, bottom: 0, left: 0 },
      assets: [{ id: 'a', name: 'a.tif', mimeType: 'image/tiff', widthPx: 1200, heightPx: 1800, objectUrl: 'blob:x' }],
      items: [],
      layoutRequest: { mode: 'manual' },
      cropMarks: defaultCropMarks(),
      export: defaultExportSpec(),
      colorManagement: defaultColorManagement(),
    });
    expect(result.success).toBe(false);
  });
});
```

Implement `src/tests/builders.ts` with complete valid `makeP708Profile`, `defaultCropMarks`, `defaultExportSpec`, `defaultColorManagement`, and `makeProject` builders so failures are caused only by the asserted field.

- [ ] **Step 2: Run the test and verify RED**

Run: `npm run test -- src/domain/project.test.ts`

Expected: FAIL because `ProjectDocumentSchema` does not exist.

- [ ] **Step 3: Implement schemas and inferred public types**

Use finite non-negative millimetre values and normalized crop coordinates:

```ts
export const MmSchema = z.number().finite();
export const NonNegativeMmSchema = MmSchema.min(0);
export const RectMmSchema = z.object({
  x: MmSchema,
  y: MmSchema,
  width: NonNegativeMmSchema,
  height: NonNegativeMmSchema,
}).strict();

export type RectMm = z.infer<typeof RectMmSchema>;
```

Split schemas by responsibility. Add `ColorManagementSpec` with input assignment references, working-space ID, output ICC resource ID, rendering intent, and black-point compensation. Asset records contain `blobKey` and `iccProfileResourceId` but explicitly reject `objectUrl`. Export formats are `jpeg | tiff`; TIFF requires `bitsPerSample: 16`, `colorModel: rgb`, and `compression: deflate`.

- [ ] **Step 4: Verify GREEN and typecheck**

Run:

```powershell
npm run test -- src/domain/project.test.ts
npm run build
```

Expected: tests pass and no `any` is introduced.

- [ ] **Step 5: Commit**

```powershell
git add src/domain
git commit -m "feat: define validated project domain model"
```

### Task 4: Implement units, boxes, and feed-relative geometry

**Files:**
- Create: `src/geometry/units.ts`
- Create: `src/geometry/rect.ts`
- Create: `src/geometry/boxes.ts`
- Create: `src/geometry/feed-insets.ts`
- Create: `src/geometry/coordinates.ts`
- Test: `src/geometry/units.test.ts`
- Test: `src/geometry/boxes.test.ts`
- Test: `src/geometry/feed-insets.test.ts`

- [ ] **Step 1: Write failing unit and P708 tests**

```ts
test('converts A4 P708 printable area to independently rounded 600 PPI pixels', () => {
  const printable = insetRect({ x: 0, y: 0, width: 210, height: 297 }, uniformInsets(3));
  expect(printable).toEqual({ x: 3, y: 3, width: 204, height: 291 });
  expect(rectMmToPixelBounds({ x: 0, y: 0, width: 204, height: 291 }, 600)).toEqual({
    left: 0, top: 0, right: 4819, bottom: 6874, width: 4819, height: 6874,
  });
});

test('centres 155 by 225 mm in printable-local coordinates', () => {
  expect(centerRect({ x: 0, y: 0, width: 204, height: 291 }, 155, 225)).toEqual({
    x: 24.5, y: 33, width: 155, height: 225,
  });
});

const asymmetricFeedInsets = {
  leading: 1,
  trailing: 2,
  crossLeft: 3,
  crossRight: 4,
};

test.each([
  ['portrait', 'short', { top: 1, right: 3, bottom: 2, left: 4 }],
  ['portrait', 'long', { top: 3, right: 2, bottom: 4, left: 1 }],
  ['landscape', 'short', { top: 3, right: 2, bottom: 4, left: 1 }],
  ['landscape', 'long', { top: 1, right: 3, bottom: 2, left: 4 }],
] as const)(
  'maps %s %s-edge feed insets into the oriented Paper Box',
  (orientation, feedEdge, expected) => {
    expect(feedRelativeToPageInsets(asymmetricFeedInsets, orientation, feedEdge)).toEqual(expected);
  },
);
```

The mapping convention is fixed: start with an already-oriented Paper Box;
`forward` runs from leading to trailing; an observer stands outside the leading
edge and looks along `forward`; `crossLeft` is that observer's left. Therefore
portrait/short and landscape/long map to top/bottom/right/left, while
portrait/long and landscape/short map to left/right/top/bottom. Back-side and
duplex profiles are not mirrored automatically; select an independently
defined profile.

- [ ] **Step 2: Run and verify RED**

Run: `npm run test -- src/geometry`

Expected: FAIL because unit and box functions are missing.

- [ ] **Step 3: Implement the pure functions**

```ts
const MM_PER_INCH = 25.4;
const POINTS_PER_INCH = 72;

export const mmToPx = (mm: number, ppi: number) => mm / MM_PER_INCH * ppi;
export const pxToMm = (px: number, ppi: number) => px / ppi * MM_PER_INCH;
export const mmToPt = (mm: number) => mm / MM_PER_INCH * POINTS_PER_INCH;
export const ptToMm = (pt: number) => pt / POINTS_PER_INCH * MM_PER_INCH;
```

`rectMmToPixelBounds` rounds left, top, right, and bottom separately. `feedRelativeToPageInsets` must enumerate the four tested portrait/landscape and short/long feed-edge mappings in an exhaustive switch. Add calibration offsets only in the calibration transform, never to hard margins.

- [ ] **Step 4: Run tests and build**

Run: `npm run test -- src/geometry && npm run build`

Expected: all geometry tests pass.

- [ ] **Step 5: Commit**

```powershell
git add src/geometry
git commit -m "feat: add millimetre geometry primitives"
```

### Task 5: Add paper and editable print-condition presets

**Files:**
- Create: `src/presets/papers.ts`
- Create: `src/presets/print-profiles.ts`
- Create: `src/domain/print-profile-io.ts`
- Test: `src/presets/print-profiles.test.ts`
- Test: `src/domain/print-profile-io.test.ts`

- [ ] **Step 1: Write failing preset tests**

```ts
test('marks P708 A4 margins as editable example values', () => {
  const profile = getFactoryPrintProfile('epson-p708-a4-example');
  expect(profile.source).toBe('factory-preset');
  expect(profile.exampleValueNotice).toBe(true);
  expect(getPrintableBoxMm(profile)).toEqual({ x: 3, y: 3, width: 204, height: 291 });
});

test('does not invent margins for structural presets', () => {
  expect(getFactoryPrintProfile('canon-g580-structure').hardInsetsFeedRelativeMm).toEqual({
    leading: 0, trailing: 0, crossLeft: 0, crossRight: 0,
  });
  expect(getFactoryPrintProfile('canon-g580-structure').requiresMeasurement).toBe(true);
});
```

- [ ] **Step 2: Verify RED**

Run: `npm run test -- src/presets src/domain/print-profile-io.test.ts`

Expected: FAIL because presets and JSON IO are missing.

- [ ] **Step 3: Implement immutable preset builders and Zod JSON import/export**

Provide A4, A5, A3, A3+, and custom paper support. Factory getters return deep clones so edits never mutate shared constants. JSON import parses with `PrintConditionProfileSchema`; export serializes only validated data.

- [ ] **Step 4: Verify GREEN**

Run: `npm run test -- src/presets src/domain/print-profile-io.test.ts`

Expected: all preset tests pass.

- [ ] **Step 5: Commit**

```powershell
git add src/presets src/domain/print-profile-io.ts src/domain/print-profile-io.test.ts
git commit -m "feat: add editable print condition presets"
```

### Task 6: Prove the professional browser imaging capabilities

**Files:**
- Create: `src/export/vips-loader.ts`
- Create: `src/export/capabilities.ts`
- Create: `src/metadata/tiff-reader.ts`
- Create: `src/tests/fixtures/create-minimal-tiff.ts`
- Create: `tests/e2e/vips-capabilities.spec.ts`
- Create: `playwright.config.ts`
- Create: `public/vendor/vips/.gitkeep`
- Create: `src/types/test-hooks.d.ts`

- [ ] **Step 1: Write the browser capability proof test**

The Playwright test must:

```ts
test('writes a verified 16-bit deflate RGB TIFF in a cross-origin isolated worker', async ({ page }) => {
  await page.goto('/');
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);
  const report = await page.evaluate(async () => window.__vipsProof());
  expect(report).toMatchObject({
    bitsPerSample: [16, 16, 16],
    compression: 8,
    samplesPerPixel: 3,
    resolutionUnit: 2,
  });
  expect(report.xResolution).toBeCloseTo(600, 4);
  expect(report.yResolution).toBeCloseTo(600, 4);
  expect(report.iccByteLength).toBeGreaterThan(100);
});
```

Declare `Window.__vipsProof(): Promise<VipsProofReport>` in `src/types/test-hooks.d.ts` and expose it only in development/test builds. The proof creates a `Uint16Array` RGB gradient, wraps it with `Image.newFromMemory(..., BandFormat.ushort)`, assigns resolution in pixels/mm, performs an ICC transform, and calls `tiffsaveBuffer` with Deflate while deliberately omitting the TIFF `bitdepth` option so libvips preserves `ushort` samples.

- [ ] **Step 2: Run and verify RED**

Run:

```powershell
npx playwright install chromium
npm run build
npm run test:e2e -- tests/e2e/vips-capabilities.spec.ts
```

Expected: FAIL because the loader and proof hook do not exist.

- [ ] **Step 3: Implement Vite asset copying and the loader**

Copy `vips-es6.js`, `vips.wasm`, and required side modules from `node_modules/wasm-vips/lib` to `dist/vendor/vips` during build. Initialize with:

```ts
const Vips = (await import('/vendor/vips/vips-es6.js')).default;
const vips = await Vips({
  locateFile: (name: string) => `/vendor/vips/${name}`,
});
vips.Cache.max(100);
vips.Cache.maxMem(256 * 1024 * 1024);
```

`detectProfessionalCapabilities` reports `crossOriginIsolated`, SharedArrayBuffer, WASM SIMD validation, exception handling validation, OPFS, and sync access-handle availability.

- [ ] **Step 4: Parse TIFF IFD metadata and verify GREEN**

`readTiffSummary` must handle little- and big-endian classic TIFF, follow the first IFD, and read tags 256, 257, 258, 259, 262, 277, 282, 283, 296, 317, 322, 323, and 34675. Return rational values as numbers and ICC bytes without interpreting colour values.

Run: `npm run test:e2e -- tests/e2e/vips-capabilities.spec.ts`

Expected: PASS with 16-bit samples, Deflate, 600 PPI, and non-empty ICC.

- [ ] **Step 5: Treat capability failure as a hard execution gate**

If any required assertion fails, capture `vips.config()`, browser capability results, the missing operation, and the failing TIFF summary in `docs/EXPORT_PIPELINE.md`, then stop execution before Task 7. Amend this plan with a separately reviewed Emscripten binding task for the observed missing symbol; do not guess a binding surface in advance and do not substitute UTIF or an 8-bit RGBA encoder.

- [ ] **Step 6: Commit the proven capability**

```powershell
git add src/export src/metadata/tiff-reader.ts src/tests tests/e2e/vips-capabilities.spec.ts playwright.config.ts vite.config.ts public/vendor
git commit -m "test: prove professional tiff imaging pipeline"
```

### Task 7: Implement spacing policy and deterministic fixed-size layout

**Files:**
- Create: `src/layout/types.ts`
- Create: `src/layout/spacing.ts`
- Create: `src/layout/fixed-size.ts`
- Create: `src/layout/candidates.ts`
- Create: `src/layout/diagnostics.ts`
- Test: `src/layout/spacing.test.ts`
- Test: `src/layout/fixed-size.test.ts`

- [ ] **Step 1: Write failing required-case tests**

```ts
test('does not silently shrink two A5 products', () => {
  const result = layoutFixedSize({
    boundsMm: { x: 0, y: 0, width: 204, height: 291 },
    trimWidthMm: 148, trimHeightMm: 210, quantity: 2,
    gapMm: 0, allowRotation: true, allowScaleDown: false,
  });
  expect(result.geometricFit).toBe(false);
  expect(result.scaleApplied).toBe(1);
  expect(result.diagnostics.find((d) => d.code === 'MAX_SCALE_SUGGESTION')?.data.scale).toBeCloseTo(0.9714, 4);
});

test('finds the mixed three-postcard arrangement', () => {
  const result = layoutFixedSize({
    boundsMm: { x: 0, y: 0, width: 204, height: 291 },
    trimWidthMm: 100, trimHeightMm: 148, quantity: 3,
    gapMm: 3, allowRotation: true, allowScaleDown: false,
  });
  expect(result.geometricFit).toBe(true);
  expect(result.requiredBoundsMm.width).toBeCloseTo(203, 6);
  expect(result.requiredBoundsMm.height).toBeCloseTo(251, 6);
});
```

- [ ] **Step 2: Verify RED**

Run: `npm run test -- src/layout`

Expected: FAIL because layout functions are missing.

- [ ] **Step 3: Implement spacing and candidate enumeration**

`minimumTrimGapMm` returns zero for common cut, user gap for white gap, opposing bleed sum for independent bleed, and bleed sum plus channel for independent channel. Candidate generation enumerates shelf partitions and orientation masks for small quantities, then deterministic row/column candidates for larger quantities. Stable score order is processing feasibility, geometric fit, scale descending, utilization descending, cut count ascending, height ascending, width ascending, then serialized placement order.

- [ ] **Step 4: Implement explicit scaling diagnostics**

When scaling is disabled, calculate but never apply the maximum uniform scale. The diagnostic includes needed size, available size, suggested percentage, and suggested product dimensions. When enabled, apply the best scale once from original millimetre dimensions.

- [ ] **Step 5: Verify GREEN and no-silent-scaling invariant**

Run: `npm run test -- src/layout`

Expected: all required cases pass and a property-style loop over quantities 1–20 never returns `scaleApplied < 1` when scaling is disabled.

- [ ] **Step 6: Commit**

```powershell
git add src/layout
git commit -m "feat: add deterministic fixed-size layout"
```

### Task 8: Generate shared crop marks and cut plans

**Files:**
- Create: `src/crop-marks/types.ts`
- Create: `src/crop-marks/shared-grid.ts`
- Create: `src/crop-marks/feasibility.ts`
- Create: `src/crop-marks/cut-plan.ts`
- Test: `src/crop-marks/shared-grid.test.ts`
- Test: `src/crop-marks/feasibility.test.ts`

- [ ] **Step 1: Write failing shared-mark tests**

```ts
test('emits coincident trim boundaries once and never draws an internal grid', () => {
  const result = generateSharedCropMarks(twoByTwoTrimGrid(), printableBox(), defaultCropMarkSpec());
  expect(uniqueSegmentKeys(result.segments)).toHaveLength(result.segments.length);
  expect(result.segments.every((segment) => containsSegment(printableBox(), segment))).toBe(true);
  expect(result.segments.some((segment) => crossesAnyTrimInterior(segment, twoByTwoTrimGrid()))).toBe(false);
});

test('reports processing failure without clipping marks', () => {
  const result = generateSharedCropMarks(edgeTightPostcards(), printableBox(), defaultCropMarkSpec());
  expect(result.processingFit).toBe(false);
  expect(result.diagnostics.map((d) => d.code)).toContain('CROP_MARK_SPACE_INSUFFICIENT');
});
```

- [ ] **Step 2: Verify RED**

Run: `npm run test -- src/crop-marks`

Expected: FAIL because crop-mark functions are missing.

- [ ] **Step 3: Implement unique boundary extraction and feasibility**

Represent marks as `{ startMm, endMm, strokeMm, colorMode }`. Quantize only comparison keys with a `1e-6 mm` epsilon; preserve original geometry. Generate exterior tick segments for each unique X and Y trim coordinate, with start offset at least the opposing bleed plus configured offset and clearance. Collision policies return a new result plus diagnostics; they never mutate or silently truncate the requested spec.

The default validated crop-mark spec is strategy `auto`, style `single`, length `5 mm`, offset `3 mm`, clearance `0 mm`, stroke `0.1 mm`, neutral black, automatic space reservation, and `switch-to-shared` collision policy.

- [ ] **Step 4: Implement rule-grid cut plans**

Build a binary `CutPlanNode` by splitting at unique full-span trim boundaries, preferring the cut with the largest continuous span and stable X-before-Y tie breaking. Format steps with exact millimetre positions.

- [ ] **Step 5: Verify GREEN**

Run: `npm run test -- src/crop-marks`

Expected: shared boundaries are unique, all marks stay in Printable Box, no internal grid exists, and tight postcard processing reports an actionable strategy.

- [ ] **Step 6: Commit**

```powershell
git add src/crop-marks
git commit -m "feat: add shared crop marks and cut plans"
```

### Task 9: Implement image placement transforms and effective PPI

**Files:**
- Create: `src/geometry/image-placement.ts`
- Create: `src/geometry/effective-ppi.ts`
- Test: `src/geometry/image-placement.test.ts`
- Test: `src/geometry/effective-ppi.test.ts`

- [ ] **Step 1: Write failing transform tests**

```ts
test('editing image content leaves the trim box unchanged', () => {
  const item = makeProductWithPlacement();
  const next = panImageContent(item, { dxNormalized: 0.1, dyNormalized: -0.05 });
  expect(next.trimBoxMm).toEqual(item.trimBoxMm);
  expect(next.placement?.crop).not.toEqual(item.placement?.crop);
});

test('calculates effective PPI from used pixels and placed millimetres', () => {
  expect(calculateEffectivePpi({ usedWidthPx: 1622, usedHeightPx: 2378, placedWidthMm: 100, placedHeightMm: 148 })).toEqual({
    x: expect.closeTo(411.988, 3), y: expect.closeTo(408.114, 3),
  });
});
```

- [ ] **Step 2: Verify RED**

Run: `npm run test -- src/geometry/image-placement.test.ts src/geometry/effective-ppi.test.ts`

Expected: FAIL because placement helpers are missing.

- [ ] **Step 3: Implement contain, cover, stretch, pixel, and physical transforms**

Return immutable transforms that map normalized crop coordinates to source pixel rectangles and frame millimetres. Nine-point alignment is represented by `horizontal: start | center | end` and `vertical: start | center | end`. Stretch requires an explicit mode value and never occurs as a fallback.

- [ ] **Step 4: Implement configurable PPI status**

Default thresholds are high at 600, normal at 300, low at 200, and warning below 200. The lower of X and Y determines the status while both values remain visible.

- [ ] **Step 5: Verify GREEN and commit**

Run: `npm run test -- src/geometry/image-placement.test.ts src/geometry/effective-ppi.test.ts`

```powershell
git add src/geometry
git commit -m "feat: add image transforms and effective ppi"
```

### Task 10: Build transactional Zustand project history

**Files:**
- Create: `src/app/store/project-store.ts`
- Create: `src/app/store/workspace-store.ts`
- Create: `src/app/store/history.ts`
- Create: `src/app/commands/project-commands.ts`
- Test: `src/app/store/history.test.ts`

- [ ] **Step 1: Write failing history tests**

```ts
test('coalesces a drag into one undo entry', () => {
  const store = createProjectStore(makeProject());
  store.getState().beginTransaction('move-items');
  store.getState().moveItems(['item-1'], 0.1, 0);
  store.getState().moveItems(['item-1'], 0.2, 0);
  store.getState().commitTransaction();
  expect(store.getState().history.past).toHaveLength(1);
  store.getState().undo();
  expect(findItem(store.getState().project, 'item-1').trimBoxMm.x).toBe(0);
});

test('cancels a transaction without adding history', () => {
  const store = createProjectStore(makeProject());
  store.getState().beginTransaction('resize-item');
  store.getState().resizeItem('item-1', { width: 120, height: 160 });
  store.getState().cancelTransaction();
  expect(store.getState().history.past).toHaveLength(0);
});
```

- [ ] **Step 2: Verify RED**

Run: `npm run test -- src/app/store/history.test.ts`

Expected: FAIL because stores do not exist.

- [ ] **Step 3: Implement immutable snapshot transactions**

Store only validated `ProjectDocument` snapshots in history. Workspace selection, zoom, runtime assets, and export progress are separate Zustand stores. Cap history at 100 entries and discard redo entries on a new committed transaction.

- [ ] **Step 4: Verify GREEN**

Run: `npm run test -- src/app/store/history.test.ts`

Expected: drag, resize, add, delete, profile change, layout result, crop-mark change, and image-crop commands each create exactly one undoable entry.

- [ ] **Step 5: Commit**

```powershell
git add src/app/store src/app/commands
git commit -m "feat: add transactional project history"
```

### Task 11: Add IndexedDB assets, profiles, autosave, and recovery

**Files:**
- Create: `src/persistence/database.ts`
- Create: `src/persistence/project-repository.ts`
- Create: `src/persistence/blob-repository.ts`
- Create: `src/persistence/autosave.ts`
- Test: `src/persistence/project-repository.test.ts`
- Test: `src/persistence/autosave.test.ts`

- [ ] **Step 1: Write failing persistence tests with fake IndexedDB**

```ts
import 'fake-indexeddb/auto';

test('restores project JSON and original blobs separately', async () => {
  const db = await openStudioDatabase('restore-test');
  await saveAssetBlob(db, 'blob-a', new Blob(['original'], { type: 'image/tiff' }));
  await saveCurrentProject(db, makeProjectWithBlobKey('blob-a'));
  const restored = await loadCurrentProject(db);
  expect(restored.project.assets[0]?.objectUrl).toBeUndefined();
  expect(await loadAssetBlob(db, 'blob-a')).toEqual(new Blob(['original'], { type: 'image/tiff' }));
});
```

- [ ] **Step 2: Verify RED**

Run: `npm run test -- src/persistence`

Expected: FAIL because database functions are missing.

- [ ] **Step 3: Implement versioned IDB stores**

Create stores for `projects`, `assets`, `profiles`, `previews`, and `staging`. A project save validates with Zod before one transaction writes the project record and current-project pointer. Asset/profile blobs use content keys and are never duplicated inside the project record.

- [ ] **Step 4: Implement debounced autosave**

Use a 750 ms trailing debounce with `flush` for Ctrl/Cmd+S and `cancel` when replacing a project. A failed save surfaces a structured persistence error and leaves the in-memory project intact.

- [ ] **Step 5: Verify GREEN and commit**

Run: `npm run test -- src/persistence`

```powershell
git add src/persistence
git commit -m "feat: persist projects and local resources"
```

### Task 12: Import assets and manage runtime previews safely

**Files:**
- Create: `src/app/assets/import-assets.ts`
- Create: `src/app/assets/runtime-registry.ts`
- Create: `src/app/assets/preview-worker.ts`
- Test: `src/app/assets/import-assets.test.ts`
- Test: `src/app/assets/runtime-registry.test.ts`

- [ ] **Step 1: Write failing import tests**

```ts
test('stores the original blob and excludes the object URL from the project record', async () => {
  const file = new File([minimalTiffBytes()], 'photo.tif', { type: 'image/tiff' });
  const result = await importAsset(file, repositories, runtimeRegistry);
  expect(result.asset.mimeType).toBe('image/tiff');
  expect(result.asset.blobKey).toMatch(/^asset:/);
  expect('objectUrl' in result.asset).toBe(false);
  expect(runtimeRegistry.get(result.asset.id)?.objectUrl).toMatch(/^blob:/);
});

test('revokes object URLs when an asset is removed', () => {
  const revoke = vi.spyOn(URL, 'revokeObjectURL');
  registry.release('asset-1');
  expect(revoke).toHaveBeenCalledOnce();
});
```

- [ ] **Step 2: Verify RED**

Run: `npm run test -- src/app/assets`

Expected: FAIL because asset services are missing.

- [ ] **Step 3: Implement metadata and proxy generation**

Use exifr for EXIF orientation and JPEG/PNG metadata. Use wasm-vips for TIFF dimensions, bit depth, interpretation, ICC extraction, and an 8-bit sRGB WebP preview. Store the original Blob first, then commit the `AssetRecord`; roll back the blob if validation fails.

- [ ] **Step 4: Verify GREEN and commit**

Run: `npm run test -- src/app/assets`

```powershell
git add src/app/assets
git commit -m "feat: import local image assets safely"
```

### Task 13: Build the Rina Precision application shell

**Files:**
- Create: `src/app/i18n/zh-CN.ts`
- Create: `src/app/i18n/index.ts`
- Create: `src/components/Toolbar.tsx`
- Create: `src/components/AssetPanel.tsx`
- Create: `src/components/PropertiesPanel.tsx`
- Create: `src/components/StatusBar.tsx`
- Create: `src/components/StudioShell.tsx`
- Modify: `src/app/App.tsx`
- Modify: `src/app/styles.css`
- Test: `src/components/StudioShell.test.tsx`

- [ ] **Step 1: Write the failing shell test**

```tsx
test('renders the desktop editor regions with Chinese accessible labels', () => {
  render(<StudioShell />);
  expect(screen.getByRole('toolbar', { name: '项目工具栏' })).toBeVisible();
  expect(screen.getByRole('region', { name: '资源库' })).toBeVisible();
  expect(screen.getByRole('region', { name: '拼版画布' })).toBeVisible();
  expect(screen.getByRole('region', { name: '属性面板' })).toBeVisible();
  expect(screen.getByRole('status')).toHaveTextContent('Printable Box');
});
```

- [ ] **Step 2: Verify RED**

Run: `npm run test -- src/components/StudioShell.test.tsx`

Expected: FAIL because shell components are missing.

- [ ] **Step 3: Implement the responsive desktop-first shell**

Use CSS custom properties for Rina Precision colours. Title and status surfaces are light cool grey-blue; primary action is berry pink; numeric text uses a local monospaced system stack. At widths below 900 px, side panels become drawers while the canvas remains primary. All user strings come from `zh-CN.ts`.

- [ ] **Step 4: Verify GREEN and visual smoke test**

Run:

```powershell
npm run test -- src/components/StudioShell.test.tsx
npm run build
```

Expected: test and build pass. Inspect the shell during the Playwright visual smoke step in Task 23; it must show no black title or status bar and no remote font request.

- [ ] **Step 5: Commit**

```powershell
git add src/app src/components
git commit -m "feat: build rina precision studio shell"
```

### Task 14: Implement the SVG imposition editor and interaction modes

**Files:**
- Create: `src/editor/viewport-transform.ts`
- Create: `src/editor/snapping.ts`
- Create: `src/editor/EditorCanvas.tsx`
- Create: `src/editor/GeometryLayers.tsx`
- Create: `src/editor/SelectionOverlay.tsx`
- Create: `src/editor/usePointerTransaction.ts`
- Create: `src/editor/useEditorKeyboard.ts`
- Create: `src/editor/alignment.ts`
- Test: `src/editor/viewport-transform.test.ts`
- Test: `src/editor/EditorCanvas.test.tsx`

- [ ] **Step 1: Write failing viewport and interaction tests**

```ts
test('maps screen pointer coordinates into Paper Box millimetres', () => {
  const transform = createViewportTransform({ originCssPx: { x: 100, y: 50 }, cssPxPerMm: 2, panCssPx: { x: 10, y: -4 } });
  expect(transform.screenToPaper({ x: 210, y: 146 })).toEqual({ x: 50, y: 50 });
});
```

```tsx
test('content mode pans the image without moving trim or crop marks', async () => {
  render(<EditorCanvasHarness mode="image-content" />);
  const beforeTrim = screen.getByTestId('trim-item-1').getAttribute('d');
  const beforeMarks = screen.getByTestId('crop-marks').innerHTML;
  await drag(screen.getByTestId('image-content-item-1'), { dx: 20, dy: 0 });
  expect(screen.getByTestId('trim-item-1').getAttribute('d')).toBe(beforeTrim);
  expect(screen.getByTestId('crop-marks').innerHTML).toBe(beforeMarks);
});
```

- [ ] **Step 2: Verify RED**

Run: `npm run test -- src/editor`

Expected: FAIL because editor modules are missing.

- [ ] **Step 3: Implement SVG layers and view controls**

Render Paper, Printable, quality, Imposition, Bleed, Trim, Safe, crop marks, rulers, guides, images, and selection as separate SVG groups. CSS controls semantic colours; domain objects contain no theme colour. Preview image clipping uses SVG clip paths and runtime object URLs.

- [ ] **Step 4: Implement transactional pointer operations and snapping**

Snapping candidates include Paper, Printable, Imposition, guides, and other item edges/centres. Convert the CSS-pixel snap tolerance to millimetres through the current zoom. Product mode changes Trim Box; content mode changes only `ImagePlacement`. Pointer up commits one history entry and Escape cancels it.

Multi-selection uses Shift-click and marquee selection. Commands support copy, duplicate, delete, lock, align left/right/top/bottom, horizontal/vertical centre, and equal horizontal/vertical spacing. Alignment and distribution are pure millimetre transforms committed as one history entry.

- [ ] **Step 5: Verify GREEN and commit**

Run: `npm run test -- src/editor`

```powershell
git add src/editor
git commit -m "feat: add svg imposition editor"
```

### Task 15: Add print-profile, product, layout, and property workflows

**Files:**
- Create: `src/components/PrintProfileDialog.tsx`
- Create: `src/components/ProductCreator.tsx`
- Create: `src/components/LayoutPanel.tsx`
- Create: `src/components/ImagePlacementControls.tsx`
- Create: `src/components/CropMarkControls.tsx`
- Create: `src/components/DiagnosticsPanel.tsx`
- Test: `src/components/ProductCreator.test.tsx`
- Test: `src/components/LayoutPanel.test.tsx`
- Test: `src/components/PrintProfileDialog.test.tsx`

- [ ] **Step 1: Write failing workflow tests**

```tsx
test('creates blank products when assets run out under the default policy', async () => {
  render(<ProductCreatorHarness assetCount={1} />);
  await user.type(screen.getByLabelText('成品宽度'), '100');
  await user.type(screen.getByLabelText('成品高度'), '148');
  await user.type(screen.getByLabelText('数量'), '3');
  await user.click(screen.getByRole('button', { name: '创建成品' }));
  expect(getProject().items).toHaveLength(3);
  expect(getProject().items.filter((item) => item.placement)).toHaveLength(1);
});

test('shows exact A5 failure diagnostics and never changes item size', async () => {
  render(<LayoutPanelHarness request={twoA5Request(false)} />);
  await user.click(screen.getByRole('button', { name: '自动拼版' }));
  expect(screen.getByText(/最大统一缩放率：97.14%/)).toBeVisible();
  expect(getProject().items.every((item) => item.trimBoxMm.width === 148)).toBe(true);
});
```

- [ ] **Step 2: Verify RED**

Run: `npm run test -- src/components/ProductCreator.test.tsx src/components/LayoutPanel.test.tsx src/components/PrintProfileDialog.test.tsx`

Expected: FAIL because workflow components are missing.

- [ ] **Step 3: Implement product and image-placement controls**

Numeric inputs parse decimal millimetres without converting through CSS pixels. Provide aspect lock, asset-shortage policy, contain/cover/stretch/pixel/physical modes, nine-point alignment, crop values, rotation, opacity, bleed, safe area, and locked state.

- [ ] **Step 4: Implement profile management and automatic layout**

Profile create, duplicate, edit, measured save, JSON import, and JSON export all pass through Zod. Layout results update the project in one history transaction. Diagnostics show icons plus text and distinguish geometric from processing fit.

- [ ] **Step 5: Verify GREEN and commit**

Run: `npm run test -- src/components/ProductCreator.test.tsx src/components/LayoutPanel.test.tsx src/components/PrintProfileDialog.test.tsx`

```powershell
git add src/components
git commit -m "feat: add product and layout workflows"
```

### Task 16: Build the unified RenderPlan

**Files:**
- Create: `src/rendering/types.ts`
- Create: `src/rendering/pixel-boundaries.ts`
- Create: `src/rendering/build-render-plan.ts`
- Create: `src/rendering/mark-rasterization.ts`
- Test: `src/rendering/build-render-plan.test.ts`
- Test: `src/rendering/pixel-boundaries.test.ts`

- [ ] **Step 1: Write failing RenderPlan tests**

```ts
test('builds the P708 printable export extent at 600 PPI', () => {
  const plan = buildRenderPlan(makeP708Project(), makeAssetCatalog(), { range: 'printable-box', ppi: 600 });
  expect(plan.outputPixelBounds).toEqual({ left: 0, top: 0, right: 4819, bottom: 6874, width: 4819, height: 6874 });
});

test('uses the same geometry for jpeg and tiff jobs', () => {
  const jpeg = buildRenderPlan(project, assets, { ...baseJob, format: 'jpeg' });
  const tiff = buildRenderPlan(project, assets, { ...baseJob, format: 'tiff' });
  expect(stripEncodingFields(jpeg)).toEqual(stripEncodingFields(tiff));
});
```

- [ ] **Step 2: Verify RED**

Run: `npm run test -- src/rendering`

Expected: FAIL because RenderPlan modules are missing.

- [ ] **Step 3: Implement immutable draw operations**

RenderPlan operations are discriminated unions for background fill, image placement, and line segment. Each image operation contains source asset ID, integer destination bounds, source normalized crop, rotation, opacity, interpolation, input profile assignment, and alpha policy. Each crop-mark operation contains pixel-snapped endpoints, physical stroke converted from millimetres, butt cap, and output colour definition.

- [ ] **Step 4: Verify GREEN and commit**

Run: `npm run test -- src/rendering`

```powershell
git add src/rendering
git commit -m "feat: build unified render plans"
```

### Task 17: Implement JPEG, TIFF, and ICC metadata modules

**Files:**
- Create: `src/metadata/binary.ts`
- Create: `src/metadata/jpeg-density.ts`
- Create: `src/metadata/tiff-reader.ts`
- Create: `src/metadata/icc.ts`
- Test: `src/metadata/jpeg-density.test.ts`
- Test: `src/metadata/tiff-reader.test.ts`
- Test: `src/metadata/icc.test.ts`

- [ ] **Step 1: Write failing binary round-trip tests**

```ts
test('rewrites all JPEG density fields to the requested PPI', () => {
  const rewritten = writeJpegDensity(minimalJpegWithConflictingDensity(), 600);
  const metadata = readJpegDensity(rewritten);
  expect(metadata).toEqual({ jfifUnit: 1, jfifX: 600, jfifY: 600, exifUnit: 2, exifX: 600, exifY: 600 });
});

test('reads a 16-bit RGB TIFF with ICC and inch resolution', () => {
  const summary = readTiffSummary(minimal16BitRgbTiff());
  expect(summary.bitsPerSample).toEqual([16, 16, 16]);
  expect(summary.resolutionUnit).toBe(2);
  expect(summary.iccProfile).toEqual(expectedIccBytes());
});
```

- [ ] **Step 2: Verify RED**

Run: `npm run test -- src/metadata`

Expected: FAIL because metadata writers/readers are incomplete.

- [ ] **Step 3: Implement bounded binary readers**

All reads check offsets, lengths, integer overflow, IFD cycles, and allocation limits. JPEG writing replaces JFIF density and replaces or inserts one minimal EXIF APP1 resolution IFD while preserving unrelated segments. TIFF parsing supports classic TIFF and reports BigTIFF as a distinct unsupported verification error for the first output version.

- [ ] **Step 4: Implement ICC header validation**

Validate minimum 128-byte size, declared profile length, `acsp` signature, device class, input colour space, PCS, rendering intent, and SHA-256 resource ID. Do not claim full semantic profile validation.

- [ ] **Step 5: Verify GREEN and commit**

Run: `npm run test -- src/metadata`

```powershell
git add src/metadata
git commit -m "feat: add export metadata verification"
```

### Task 18: Implement the professional wasm-vips worker pipeline

**Files:**
- Create: `src/workers/export.worker.ts`
- Create: `src/workers/export-api.ts`
- Create: `src/export/vips-runtime.ts`
- Create: `src/export/icc-filesystem.ts`
- Create: `src/export/opfs-target.ts`
- Create: `src/export/render-with-vips.ts`
- Test: `src/export/render-with-vips.test.ts`
- Test: `tests/e2e/professional-render.spec.ts`

- [ ] **Step 1: Write the failing professional render test**

```ts
test('renders tagged RGB and assigned CMYK through the same high-precision plan', async ({ page }) => {
  const report = await runProfessionalFixture(page, 'rgb-cmyk-composite');
  expect(report.completedStages).toEqual(['decode', 'assign-profile', 'transform', 'composite', 'encode', 'verify']);
  expect(report.maxReferenceDeltaE00).toBeLessThanOrEqual(1.0);
  expect(report.memHighwater).toBeLessThan(report.memoryBudgetBytes);
});
```

- [ ] **Step 2: Verify RED**

Run: `npm run test:e2e -- tests/e2e/professional-render.spec.ts`

Expected: FAIL because worker pipeline does not exist.

- [ ] **Step 3: Implement source and ICC mounting**

Initialize wasm-vips once per worker. Mount imported ICC bytes into its Emscripten filesystem under `/profiles/{sha256}.icc`, using a typed adapter around the runtime `FS` object. Decode original Blobs with `Image.newFromBuffer` and `fail_on: 'error'`. Assign sRGB or Gray Gamma 2.2 only when rules require it; reject untagged CMYK before pixel evaluation.

- [ ] **Step 4: Implement high-precision composition**

Transform sources into the configured wide-gamut linear working profile, normalize alpha, apply crop/resize/rotation from RenderPlan, cast to float for composition, and composite in stable document order. Generate crop marks as vector-derived raster strips in the same working space. Keep vips handles in explicit `using` scopes or `try/finally` deletion.

- [ ] **Step 5: Implement progress, cancellation, and memory budgets**

Map vips progress into job stages. Check a cancellation token between operations and set `image.kill = true` when requested. The client terminates and recreates the dedicated worker if cancellation exceeds two seconds. Configure cache memory from the preflight budget and report `Stats.memHighwater()`.

- [ ] **Step 6: Implement OPFS synchronous TIFF target support**

Wrap `FileSystemSyncAccessHandle` with `TargetCustom.onWrite`, `onRead`, and `onSeek`, because libtiff requires a seekable target. Flush and close in `onEnd`. If sync OPFS is unavailable, use `Target.newToMemory` only after the estimate confirms a safe contiguous-buffer budget.

- [ ] **Step 7: Verify GREEN and commit**

Run: `npm run test -- src/export/render-with-vips.test.ts && npm run test:e2e -- tests/e2e/professional-render.spec.ts`

```powershell
git add src/workers src/export tests/e2e/professional-render.spec.ts
git commit -m "feat: add professional colour managed renderer"
```

### Task 19: Implement verified JPEG and 16-bit TIFF adapters

**Files:**
- Create: `src/export/types.ts`
- Create: `src/export/estimate.ts`
- Create: `src/export/encoders/jpeg.ts`
- Create: `src/export/encoders/tiff.ts`
- Create: `src/export/render-canvas-compat.ts`
- Create: `src/export/verify.ts`
- Create: `src/export/registry.ts`
- Test: `src/export/estimate.test.ts`
- Test: `src/export/encoders/jpeg.test.ts`
- Test: `src/export/encoders/tiff.test.ts`
- Test: `src/export/render-canvas-compat.test.ts`

- [ ] **Step 1: Write failing adapter tests**

```ts
test('exports JPEG with matching JFIF and EXIF 600 PPI', async () => {
  const blob = await jpegEncoder.encode(makeProfessionalJob({ ppi: 600 }));
  expect(readJpegDensity(new Uint8Array(await blob.arrayBuffer()))).toEqual({
    jfifUnit: 1, jfifX: 600, jfifY: 600, exifUnit: 2, exifX: 600, exifY: 600,
  });
});

test('exports ushort TIFF without the libvips 8-bit bitdepth option', async () => {
  const blob = await tiffEncoder.encode(makeProfessionalJob({ ppi: 600 }));
  const summary = readTiffSummary(new Uint8Array(await blob.arrayBuffer()));
  expect(summary.bitsPerSample).toEqual([16, 16, 16]);
  expect(summary.compression).toBe(8);
  expect(summary.iccProfileSha256).toBe(outputProfileSha256);
});
```

- [ ] **Step 2: Verify RED**

Run: `npm run test -- src/export/estimate.test.ts src/export/encoders`

Expected: FAIL because adapters do not exist.

- [ ] **Step 3: Implement estimates and adapter registry**

Estimate output pixels, 8-bit RGBA preview bytes, 16-bit RGB bytes, vips cache, encoded buffer, and safety multiplier. The registry returns JPEG and TIFF encoders and exposes a phase-2 lazy PDF factory using `pdf-lib` without showing PDF in the first-delivery UI.

- [ ] **Step 4: Implement JPEG finalization**

Transform to sRGB, cast with dithering to `uchar`, encode JPEG, rewrite JFIF/EXIF density, then verify dimensions and all density fields. A failed verification throws `EXPORT_VERIFICATION_FAILED` and does not return a Blob.

- [ ] **Step 5: Implement TIFF finalization**

Transform to the selected RGB output profile, cast to `ushort`, and call `tiffsaveTarget` with Deflate, horizontal predictor, inch resolution, and profile filename. Do not pass `bitdepth: 16`; the `ushort` image format is the authority. Verify dimensions, `[16,16,16]`, RGB photometric interpretation, Deflate, PPI, and ICC digest.

- [ ] **Step 6: Verify GREEN and commit**

Before verification, implement `renderCanvasCompatibilityJpeg` from the same RenderPlan. It uses `createImageBitmap` plus OffscreenCanvas when available, supports the documented geometry and crop marks, writes JPEG density metadata, and always returns `colorGuarantee: 'browser-srgb-compatibility'`. It rejects TIFF, embedded-profile claims, and 16-bit requests.

Run: `npm run test -- src/export`

```powershell
git add src/export
git commit -m "feat: export verified jpeg and 16-bit tiff"
```

### Task 20: Add export summary, progress, cancellation, and compatibility UI

**Files:**
- Create: `src/components/ExportDialog.tsx`
- Create: `src/components/ExportProgress.tsx`
- Create: `src/app/export/export-controller.ts`
- Create: `src/app/export/download.ts`
- Test: `src/components/ExportDialog.test.tsx`
- Test: `src/app/export/export-controller.test.ts`

- [ ] **Step 1: Write failing export UI tests**

```tsx
test('shows physical range, pixels, memory, colour mode, and warnings before export', () => {
  render(<ExportDialogHarness project={makeP708Project()} />);
  expect(screen.getByText('204 × 291 mm')).toBeVisible();
  expect(screen.getByText('4819 × 6874 px')).toBeVisible();
  expect(screen.getByText(/16-bit RGB/)).toBeVisible();
  expect(screen.getByText(/预计峰值内存/)).toBeVisible();
});

test('labels Canvas JPEG as compatibility output', () => {
  render(<ExportDialogHarness capabilities={missingProfessionalCapabilities()} />);
  expect(screen.getByText(/兼容 JPEG/)).toBeVisible();
  expect(screen.queryByRole('option', { name: /TIFF/ })).not.toBeInTheDocument();
});
```

- [ ] **Step 2: Verify RED**

Run: `npm run test -- src/components/ExportDialog.test.tsx src/app/export`

Expected: FAIL because export UI/controller are missing.

- [ ] **Step 3: Implement export orchestration**

The dialog shows paper, Printable Box, export range, PPI, pixel size, raw and peak memory, format, input/output profile rules, EPL instructions, low-PPI assets, out-of-bounds content, blank products, and crop-mark processing errors. Progress lists named stages and Cancel. Failed jobs leave the dialog open and permit retry.

- [ ] **Step 4: Implement safe download**

Prefer a File/OPFS result without copying. Use `showSaveFilePicker` when available and user-initiated; otherwise create a temporary object URL, click an anchor, and revoke it after the download event loop turn.

- [ ] **Step 5: Verify GREEN and commit**

Run: `npm run test -- src/components/ExportDialog.test.tsx src/app/export`

```powershell
git add src/components/Export* src/app/export
git commit -m "feat: add export workflow and cancellation"
```

### Task 21: Implement complete reusable project packages

**Files:**
- Create: `src/persistence/package-schema.ts`
- Create: `src/persistence/package-export.ts`
- Create: `src/persistence/package-import.ts`
- Create: `src/persistence/package-security.ts`
- Create: `src/components/ProjectFileActions.tsx`
- Test: `src/persistence/package-roundtrip.test.ts`
- Test: `src/persistence/package-security.test.ts`

- [ ] **Step 1: Write failing round-trip and security tests**

```ts
test('reopens a complete package with byte-identical assets and ICC profiles', async () => {
  const packageBlob = await exportProjectPackage(project, resources);
  await clearStudioDatabase();
  const reopened = await importProjectPackage(packageBlob);
  expect(reopened.project).toEqual(project);
  expect(await reopened.assets.get('asset-1')!.arrayBuffer()).toEqual(await resources.assets.get('asset-1')!.arrayBuffer());
  expect(await reopened.profiles.get(profileSha)!.arrayBuffer()).toEqual(await resources.profiles.get(profileSha)!.arrayBuffer());
});

test.each(['../evil.tif', '/absolute.tif', 'assets\\..\\evil.tif'])('rejects unsafe path %s', async (path) => {
  await expect(importProjectPackage(makePackageWithEntry(path))).rejects.toMatchObject({ code: 'PACKAGE_UNSAFE_PATH' });
});
```

- [ ] **Step 2: Verify RED**

Run: `npm run test -- src/persistence/package-roundtrip.test.ts src/persistence/package-security.test.ts`

Expected: FAIL because package functions are missing.

- [ ] **Step 3: Implement manifest and streaming ZIP export**

Use fflate streaming `Zip`, incremental SHA-256 from hash-wasm, and OPFS or File System Access output. Manifest entries contain normalized relative path, media type, uncompressed bytes, compressed bytes, and SHA-256. Include validated `project.json`, byte-identical assets, referenced ICC resources, and optional WebP previews.

- [ ] **Step 4: Implement transactional staged import**

Reject absolute/traversal/backslash-normalized escape paths, duplicates, more than 10,000 entries, declared uncompressed total above the configured budget, single entries above the budget, and compression ratios above 1000:1. Expand into the IDB `staging` store, verify every digest and reference, parse ProjectDocument with Zod, then swap the current project in one transaction. On failure, delete staging and keep the current project.

- [ ] **Step 5: Add lightweight JSON and UI actions**

JSON export omits blobs and profiles. JSON import marks unresolved assets/profiles for relinking. Toolbar actions expose New, Open JSON, Open complete package, Save JSON, Save complete package, and recover autosave.

- [ ] **Step 6: Verify GREEN and commit**

Run: `npm run test -- src/persistence/package-roundtrip.test.ts src/persistence/package-security.test.ts`

```powershell
git add src/persistence src/components/ProjectFileActions.tsx
git commit -m "feat: add reusable project packages"
```

### Task 22: Complete keyboard access, focus, diagnostics, and layer controls

**Files:**
- Create: `src/app/keyboard-shortcuts.ts`
- Create: `src/components/LayerVisibilityControls.tsx`
- Create: `src/components/WarningMessage.tsx`
- Modify: `src/editor/useEditorKeyboard.ts`
- Modify: `src/app/styles.css`
- Test: `src/app/keyboard-shortcuts.test.ts`
- Test: `src/components/WarningMessage.test.tsx`

- [ ] **Step 1: Write failing accessibility tests**

```ts
test('moves selection by 0.1 mm and Shift moves by 1 mm', () => {
  const store = createProjectStore(makeSelectedProject());
  dispatchEditorShortcut(store, keyEvent('ArrowRight'));
  expect(selectedX(store)).toBeCloseTo(0.1, 8);
  dispatchEditorShortcut(store, keyEvent('ArrowDown', { shiftKey: true }));
  expect(selectedY(store)).toBeCloseTo(1, 8);
});
```

```tsx
test('warning includes icon, text, and programmatic severity', () => {
  render(<WarningMessage severity="error">裁切标记超出 Printable Box</WarningMessage>);
  expect(screen.getByRole('alert')).toHaveTextContent('裁切标记超出 Printable Box');
  expect(screen.getByTestId('warning-icon')).toBeVisible();
});
```

- [ ] **Step 2: Verify RED**

Run: `npm run test -- src/app/keyboard-shortcuts.test.ts src/components/WarningMessage.test.tsx`

Expected: FAIL because shortcuts and warning component are incomplete.

- [ ] **Step 3: Implement shortcuts and focus-visible styles**

Support Delete, arrows, Shift+arrows, Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl/Cmd+S, Escape, copy, and duplicate. Ignore editor shortcuts while a text field is actively editing except save/undo rules explicitly handled by the field. Every icon button has an `aria-label`; errors never rely only on colour.

- [ ] **Step 4: Verify GREEN and commit**

Run: `npm run test -- src/app/keyboard-shortcuts.test.ts src/components/WarningMessage.test.tsx`

```powershell
git add src/app src/components src/editor src/app/styles.css
git commit -m "feat: complete accessible editor controls"
```

### Task 23: Add required Playwright workflows and local fixtures

**Files:**
- Create: `scripts/generate-test-fixtures.mjs`
- Create: `src/tests/fixtures/fixture-manifest.json`
- Create: `tests/e2e/core-workflow.spec.ts`
- Create: `tests/e2e/tiff-workflow.spec.ts`
- Create: `tests/e2e/package-recovery.spec.ts`
- Modify: `playwright.config.ts`

- [ ] **Step 1: Generate deterministic local fixtures**

The script creates small JPEG, PNG, 8-bit RGB TIFF, 16-bit RGB TIFF, 8-bit CMYK TIFF, sRGB ICC, Gray Gamma 2.2 ICC, a CMYK test profile, gradients, and colour patches. TIFF fixtures cover strip/tile, chunky/planar-separate, associated/unassociated alpha, and uncompressed/LZW/Deflate/PackBits combinations. It writes SHA-256 values and expected TIFF tags to `fixture-manifest.json`. No fixture exceeds 1 MiB.

Run: `node scripts/generate-test-fixtures.mjs`

Expected: manifest digests match every generated file.

- [ ] **Step 2: Write the required failing core workflow**

```ts
test('imports, imposes, exports, and restores the P708 postcard project', async ({ page }) => {
  await page.goto('/');
  await selectPrintProfile(page, 'Epson P708 / A4 / 示例');
  await importAssets(page, ['portrait-a.jpg', 'portrait-b.jpg']);
  await createProducts(page, { widthMm: 100, heightMm: 148, quantity: 2 });
  await page.getByRole('button', { name: '自动拼版' }).click();
  await expect(page.getByTestId('trim-layer')).toBeVisible();
  await expect(page.getByTestId('crop-mark-layer')).toBeVisible();
  await setGap(page, 3);
  await openExport(page, 'JPEG', 600);
  await expect(page.getByText('4819 × 6874 px')).toBeVisible();
  await page.reload();
  await expect(page.getByText('portrait-a.jpg')).toBeVisible();
});
```

- [ ] **Step 3: Write TIFF and package workflows**

TIFF flow imports every supported TIFF organization/compression fixture, verifies preview decoding, imports the 16-bit fixture, assigns output ICC, exports TIFF, and inspects the downloaded file with the browser-side parser for 16-bit/Deflate/600 PPI/profile digest. A separate untagged-CMYK case must remain blocked until an input profile is assigned. Package flow exports `.imposition.zip`, clears IDB, reopens it, and compares item geometry, crop, asset hashes, and ICC hashes.

- [ ] **Step 4: Run and fix until GREEN**

Run:

```powershell
npm run build
npm run test:e2e
```

Expected: all core workflows pass in Chromium against `vite preview` with cross-origin isolation enabled. Add a capability smoke project for Firefox and WebKit that opens the application, verifies cross-origin isolation and the vips proof, or reports the exact unsupported browser feature without mislabelling TIFF as available.

- [ ] **Step 5: Commit**

```powershell
git add scripts src/tests/fixtures tests/e2e playwright.config.ts
git commit -m "test: cover complete browser workflows"
```

### Task 24: Configure Cloudflare Pages and finish delivery documentation

**Files:**
- Create: `public/_headers`
- Create: `public/_redirects`
- Modify: `README.md`
- Modify: `docs/ARCHITECTURE.md`
- Modify: `docs/GEOMETRY_MODEL.md`
- Modify: `docs/EXPORT_PIPELINE.md`
- Modify: `docs/IMPLEMENTATION_PLAN.md`
- Create: `docs/BROWSER_LIMITS.md`

- [ ] **Step 1: Add static deployment headers and fallback**

```text
# public/_headers
/*
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: require-corp
  Cross-Origin-Resource-Policy: same-origin
  X-Content-Type-Options: nosniff

/assets/*
  Cache-Control: public, max-age=31536000, immutable

/vendor/vips/*
  Cache-Control: public, max-age=31536000, immutable
```

```text
# public/_redirects
/* /index.html 200
```

- [ ] **Step 2: Document actual completed and incomplete scope**

README must include the exact commands, privacy statement, first-delivery workflow, P708 example warning, JPEG/TIFF output behaviour, project package format, Cloudflare build settings, colour-management boundaries, cross-origin isolation, and known memory limits. List PNG, PDF UI, mixed MaxRects, CMYK output, 16-bit PNG, multipage TIFF, and calibrated soft proof as not completed.

- [ ] **Step 3: Verify bundle splitting and static paths**

Run:

```powershell
npm run build
Get-ChildItem -Recurse dist | Sort-Object Length -Descending | Select-Object -First 20 FullName,Length
rg -n "https?://" dist/index.html dist/assets
```

Expected: wasm-vips and pdf-lib are absent from the initial application chunk, all app resources are root-compatible, and no remote runtime URL exists.

- [ ] **Step 4: Run the complete verification suite**

Run:

```powershell
npm run lint
npm run test
npm run build
npm run test:e2e
```

Expected: every command exits 0 with no unhandled rejection, console error, or failed browser assertion.

- [ ] **Step 5: Inspect final metadata evidence**

Run the fixture export inspection helper and record in `README.md`:

```text
JPEG: 4819 × 6874 px, JFIF 600 × 600 dpi, EXIF 600 × 600 dpi
TIFF: 4819 × 6874 px, RGB 16/16/16, Deflate, 600 × 600 dpi, ICC digest verified
```

Only record values produced by the current build.

- [ ] **Step 6: Commit**

```powershell
git add public README.md docs
git commit -m "docs: finish cloudflare pages delivery"
```

### Task 25: Final regression and branch handoff

**Files:**
- Modify only files required by failures discovered in this task.

- [ ] **Step 1: Check repository state and prohibit accidental artifacts**

Run:

```powershell
git status --short
rg --files | rg "(^|/)(dist|test-results|playwright-report|\.superpowers)(/|$)"
```

Expected: generated directories are ignored and no visual-companion artifact is tracked.

- [ ] **Step 2: Run fresh verification without relying on previous output**

Run:

```powershell
npm ci
npm run lint
npm run test
npm run build
npm run test:e2e
```

Expected: all commands exit 0 after a clean dependency install.

- [ ] **Step 3: Review delivery claims against evidence**

Compare README completed/not-completed sections against the test names and current UI. Remove any claim that lacks a passing automated test or a reproducible manual check. Confirm the application remains fully local and static.

- [ ] **Step 4: Commit only genuine regression fixes**

```powershell
$changed = git diff --name-only
if ($changed) {
  git add -- $changed
  git commit -m "fix: resolve final verification regressions"
}
```

Skip this commit when no files changed.

- [ ] **Step 5: Use the finishing-development-branch workflow**

Invoke `finishing-a-development-branch` only after all verification is green. Present merge, PR, keep-branch, and cleanup options without performing destructive cleanup automatically.
