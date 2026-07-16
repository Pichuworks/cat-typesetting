# Geometry Model

All persisted geometry is expressed in millimetres in Paper Box coordinates.
Export pixels and CSS pixels are derived and are never written back as authority.

In this invariant, persisted geometry means document and paper geometry:
boxes, item frames, guides, insets, points, and crop-mark primitives. Persisted
image-content controls have their own explicit units and are not Paper-global
millimetre geometry.

## Coordinate authority

The Paper Box top-left is `(0, 0)`. X increases to the right and Y increases
downward. Every persisted document/paper rectangle, inset, point, guide,
product placement, and crop-mark primitive uses this Paper-global coordinate
system. An `ImagePlacement.frameMm` is one such Paper-global rectangle.

Other `ImagePlacement` fields are deliberately not millimetres:

- `crop` is a normalized source-image rectangle with `x`, `y`, `width`, and
  `height` in `[0, 1]`, plus `x + width <= 1` and `y + height <= 1`;
- `zoom` is a positive dimensionless scale and `opacity` is dimensionless in
  `[0, 1]`;
- `rotation` is the closed quarter-turn enum `0 | 90 | 180 | 270`, not a free
  numeric angle;
- horizontal and vertical `alignment` are each the closed enum
  `start | center | end`.

Conversions to source pixels for crop evaluation are derived and do not change
the normalized crop authority.

The only unit conversions are explicit:

```text
pixels = millimetres / 25.4 * ppi
millimetres = pixels / ppi * 25.4
points = millimetres / 25.4 * 72
millimetres = points / 72 * 25.4
```

CSS zoom changes only the viewport transform. Export PPI changes only the
derived raster grid. Neither operation updates persisted millimetre values.

## Box hierarchy

```text
Paper Box
└── Printable Box
    └── Imposition Box
        ├── Item Bleed Box
        ├── Item Trim Box
        └── Item Safe Box
```

- Paper Box is the physical sheet.
- Printable Box is Paper Box inset by page-relative printer hard margins.
- Imposition Box is Printable Box inset by the user's imposition safety values.
- Quality Box is the profile's feed-relative reliable-output region. Calibrated
  Bleed outside it produces a warning but remains printable when all hard
  boundaries still pass.
  Each quality-warning inset must be at least its corresponding hard inset, so
  Quality Box is always contained by Printable Box.
- Trim Box is the final physical product size.
- Bleed Box expands Trim by its per-side bleed values.
- Safe Box contracts Trim by its per-side content safety values.

Printable Box is the hard output boundary. Image, bleed, and crop-mark output
outside it is invalid; the system must not reinterpret Paper Box as printable
space. Bleed, Trim, and Safe boxes are siblings derived for each item, not
nested storage authorities.

Bleed and Safe insets are product-relative sides. A clockwise product
quarter-turn maps old left to new top, old top to new right, old right to new
bottom, and old bottom to new left. They are not page-relative margins and must
not remain fixed while the Trim Box rotates.

## Image content and bleed

Image content is resolved against a derived render frame; it never becomes the
authority for product geometry. `ImagePlacement.bleedMode` has two explicit
values:

- `fill` uses the item's Bleed Box for fit and clipping;
- `trim-only` uses the Trim Box for fit and clipping.

Changing this setting, fit mode, alignment, zoom, source crop, offset,
rotation, or opacity does not move Trim, Safe, shared-cut coordinates, or crop
marks. A `fill` setting is an instruction to use Bleed geometry, not a promise
that every fit mode covers it. For example, `contain` can still leave an
uncovered band. Preflight therefore tests the resolved destination and clip
against the complete Bleed Box. Declared bleed that remains uncovered produces
`RENDER_IMAGE_BLEED_UNFILLED` and makes `processingFit` false rather than being
silently accepted.

The interactive crop window is stored as normalized source coordinates. Its
editor source preview is a contain-fit view of the complete decoded asset; each
corner maps reversibly between Paper-space millimetres and normalized source
space. Unlocked corners clamp independently to `[0, 1]`. When crop-ratio lock
is enabled, the opposite corner remains fixed and width/height scale together
at the crop's current normalized ratio. Translating the crop preserves width
and height while applying `deltaMm / sourcePreviewSizeMm` to normalized `x/y`,
then clamps to `1 - width` and `1 - height`. Reset is exactly
`{ x: 0, y: 0, width: 1, height: 1 }`.

## Paper-global and Printable-local conversion

Printable-local coordinates are a convenience for layout algorithms. If the
Printable Box origin in Paper-global coordinates is `(printableX,
printableY)`, conversion is translation only:

```text
localX = paperX - printableX
localY = paperY - printableY
paperX = localX + printableX
paperY = localY + printableY
```

Widths, heights, and units do not change. A layout result computed in
Printable-local space must be translated back to Paper-global millimetres
before it is persisted.

## Feed-relative printer insets

Printer profiles preserve mechanical margins as `leading`, `trailing`,
`crossLeft`, and `crossRight`. Mapping starts from an already-oriented Paper
Box. `forward` points from the leading edge toward the trailing edge. The
observer stands outside the leading edge and looks along `forward`;
`crossLeft` is the side on that observer's left and `crossRight` is the side on
the observer's right.

The complete first-delivery mapping is:

| Orientation | Feed edge | `leading` maps to | `trailing` maps to | `crossLeft` maps to | `crossRight` maps to |
| ----------- | --------- | ----------------- | ------------------ | ------------------- | -------------------- |
| portrait    | short     | top               | bottom             | right               | left                 |
| portrait    | long      | left              | right              | top                 | bottom               |
| landscape   | short     | left              | right              | top                 | bottom               |
| landscape   | long      | top               | bottom             | right               | left                 |

All four cases must be enumerated exhaustively; dimensions must not be used to
guess a mapping after the fact. A back-side or duplex condition is not
automatically mirrored. It selects an independently defined/measured profile.
Calibration translation and scale-error correction are separate transforms and
must never be folded into hard printer margins.

The print-condition editor exposes the mechanical names as the editable
authority and displays page-relative top/right/bottom/left values only as a
derived preview. Changing orientation or feed edge therefore remaps the same
mechanical measurements; it does not rewrite or rotate the stored inset
values. A factory profile becomes a new user profile on first edit, and an
explicit measured save records that the example warning has been resolved for
that exact media/feed/duplex/borderless condition.

After mapping, for Paper Box `(0, 0, paperWidth, paperHeight)`:

```text
printableX = pageLeft
printableY = pageTop
printableWidth = paperWidth - pageLeft - pageRight
printableHeight = paperHeight - pageTop - pageBottom
```

Negative dimensions are invalid profile geometry, not values to clamp.

## Independent pixel-boundary rounding

Every raster boundary is derived directly from its millimetre position and
rounded independently:

```text
leftPx = round(leftMm / 25.4 * ppi)
topPx = round(topMm / 25.4 * ppi)
rightPx = round(rightMm / 25.4 * ppi)
bottomPx = round(bottomMm / 25.4 * ppi)
widthPx = rightPx - leftPx
heightPx = bottomPx - topPx
```

The renderer must not compute `rightPx` by adding a rounded width to
`leftPx`, and it must not accumulate rounded item widths across a row. This
keeps adjacent shared boundaries identical and prevents cumulative pixel drift.

## Layout spacing

Spacing is a consequence of processing intent, not a generic visual gap:

```text
common cut                  = 0
white gap                   = userGap
independent bleed           = max(userGap, bleedA + bleedB)
independent bleed + channel = max(userGap, bleedA + bleedB + cuttingChannel)
```

The formula applies independently on each adjacency axis with the two facing
bleed sides. Automatic mode derives common-cut, white-gap, or independent-bleed
from the current Bleed and gap values. An independent cutting channel is used
only after explicit selection and requires a positive physical width. The
resolved strategy, effective Trim gap, and channel width are persisted in the
layout request. Crop marks must remain outside Trim Boxes, avoid other products,
respect bleed-derived offsets, and remain inside the document Imposition Box.
After printer calibration they must still remain inside Printable Box. Conflicts
produce structured processing diagnostics; marks are never silently clipped.

Shared marks place unique Trim and optional Bleed coordinate ticks only around
the complete imposition perimeter; they never draw an internal black grid.
Per-item marks instead create corner strokes from each product's own
Trim and bleed geometry, then test those strokes against every other Trim Box.
The explicit `switch-to-shared` collision policy may replace an invalid per-item
treatment with shared exterior marks; other policies never change strategy.
Double style adds coordinates at the corresponding Bleed edges while retaining
the Trim coordinates. A side with zero bleed therefore produces one coincident
physical stroke and a warning, not two overprinted duplicate strokes.

## Scaling and fit results

Physical product dimensions never change silently. When scaling is disabled,
every result, including a failure, reports `scaleApplied = 1`. A smaller value
may be shown only as a diagnostic suggestion. When the user explicitly allows
scaling, the applied scale and resulting millimetre dimensions must be stored
and displayed.

The request and result are intentionally distinct. `layoutRequest` retains the
user-entered Trim width and height, `LayoutResult.scaleApplied` reports the
explicitly applied factor, and each solved `ProductItem.trimBoxMm` contains the
actual physical output rectangle. A scaled success must display all three, and
project recovery must not overwrite the request with the smaller result.

`geometricFit` and `processingFit` are independent:

- `geometricFit` means the required item boxes and spacing fit within the
  available Imposition Box.
- `processingFit` means the geometrically fitted arrangement also has a valid
  production treatment, including bleed, crop-mark clearance, Printable Box
  containment, and any required cut plan.

An arrangement can therefore have `geometricFit = true` and
`processingFit = false`. Such a result must not be presented as export-ready.
Deterministic layout tie-breaking evaluates processing feasibility before
utilization, cut simplicity, and stable top-left ordering.

RenderPlan enforces the same distinction for manual documents. An Item Bleed
Box outside Imposition produces `RENDER_CONTENT_OUTSIDE_IMPOSITION`; calibration
is then checked separately against Printable. The persistent status bar derives
both facts from the same pure preflight instead of displaying a fixed success.
The SVG preview and RenderPlan both generate initial crop marks against the same
Imposition boundary, preventing the editor from showing strokes that export
would later remove.

When crop-mark space reservation is `automatic`, automatic layout algorithms
solve inside the intersection of the Imposition Box and the Printable Box inset
by `bleed + offset + clearance + mark length + half stroke width` on each side.
This is computed from absolute millimetre boundaries, so an existing Imposition
inset is not deducted a second time. The smaller solve box can reduce a maximum
quantity or maximum size. If the required footprint consumes the Printable Box,
the layout returns a zero solve box and a structured error instead of clipping
marks or changing item scale. Manual placements remain unchanged. `manual`
means the user-provided Imposition insets are authoritative; `none` skips this
reservation while retaining post-layout processing checks.

## Effective PPI

Embedded source DPI is metadata, not placed-image quality. Effective PPI is
derived from the source pixels actually consumed by the crop and the physical
placed size:

```text
effectivePpiX = usedSourcePixelsX / (placedWidthMm / 25.4)
effectivePpiY = usedSourcePixelsY / (placedHeightMm / 25.4)
```

Both axes must be reported. The calculation must not mutate the source asset or
the authoritative millimetre placement.
