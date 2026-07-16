import { describe, expect, test } from 'vitest';
import { calculateFitPageZoom } from './fit-page';

describe('fit-page zoom', () => {
  test('fits an A4 paper inside the viewport after ruler and stage insets', () => {
    const zoom = calculateFitPageZoom({
      viewportPx: { width: 800, height: 640 },
      paperMm: { width: 210, height: 297 },
    });

    expect(zoom).toBeCloseTo(522 / 594, 10);
    expect(210 * 2 * zoom + 64).toBeLessThanOrEqual(800);
    expect(297 * 2 * zoom + 118).toBeLessThanOrEqual(640);
  });

  test('uses paper orientation rather than assuming portrait dimensions', () => {
    const portrait = calculateFitPageZoom({
      viewportPx: { width: 720, height: 520 },
      paperMm: { width: 210, height: 297 },
    });
    const landscape = calculateFitPageZoom({
      viewportPx: { width: 720, height: 520 },
      paperMm: { width: 297, height: 210 },
    });

    expect(landscape).toBeGreaterThan(portrait);
  });

  test('clamps extremely small and large viewports to toolbar zoom limits', () => {
    expect(
      calculateFitPageZoom({
        viewportPx: { width: 50, height: 50 },
        paperMm: { width: 210, height: 297 },
      }),
    ).toBe(0.25);
    expect(
      calculateFitPageZoom({
        viewportPx: { width: 10_000, height: 10_000 },
        paperMm: { width: 210, height: 297 },
      }),
    ).toBe(4);
  });

  test('rejects invalid measurements instead of producing a corrupt zoom', () => {
    expect(() =>
      calculateFitPageZoom({
        viewportPx: { width: 0, height: 640 },
        paperMm: { width: 210, height: 297 },
      }),
    ).toThrow('Viewport dimensions must be finite and positive');
  });
});
