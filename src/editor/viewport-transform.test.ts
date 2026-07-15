import { describe, expect, test } from 'vitest';
import { createViewportTransform } from './viewport-transform';

describe('viewport transform', () => {
  test('maps screen pointer coordinates into Paper Box millimetres', () => {
    const transform = createViewportTransform({
      originCssPx: { x: 100, y: 50 },
      cssPxPerMm: 2,
      panCssPx: { x: 10, y: -4 },
    });

    expect(transform.screenToPaper({ x: 210, y: 146 })).toEqual({ x: 50, y: 50 });
    expect(transform.paperToScreen({ x: 50, y: 50 })).toEqual({ x: 210, y: 146 });
  });

  test('converts screen movement into millimetres without applying origin or pan', () => {
    const transform = createViewportTransform({
      originCssPx: { x: 200, y: 100 },
      cssPxPerMm: 4,
      panCssPx: { x: 30, y: 20 },
    });
    expect(transform.screenDeltaToPaper({ x: 12, y: -8 })).toEqual({ x: 3, y: -2 });
  });
});
