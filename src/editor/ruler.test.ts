import { expect, test } from 'vitest';
import { createRulerTicks } from './ruler';

test('uses millimetre ticks and legible major labels at the normal editor scale', () => {
  const ticks = createRulerTicks(25, 2);
  expect(ticks.map((tick) => tick.positionMm)).toEqual(
    Array.from({ length: 26 }, (_, index) => index),
  );
  expect(ticks.filter((tick) => tick.major)).toEqual([
    { positionMm: 0, major: true, label: '0' },
    { positionMm: 10, major: true, label: '10' },
    { positionMm: 20, major: true, label: '20' },
  ]);
});

test('coarsens ruler intervals when zoomed out and refines them when zoomed in', () => {
  const zoomedOut = createRulerTicks(120, 0.5);
  expect(zoomedOut.slice(0, 4).map((tick) => tick.positionMm)).toEqual([0, 5, 10, 15]);
  expect(zoomedOut.filter((tick) => tick.major).map((tick) => tick.positionMm)).toEqual([
    0, 50, 100,
  ]);

  const zoomedIn = createRulerTicks(12, 8);
  expect(zoomedIn.slice(0, 4).map((tick) => tick.positionMm)).toEqual([0, 0.5, 1, 1.5]);
  expect(zoomedIn.filter((tick) => tick.major).map((tick) => tick.positionMm)).toEqual([0, 5, 10]);
});

test('rejects invalid ruler dimensions and scales', () => {
  expect(() => createRulerTicks(0, 2)).toThrow(RangeError);
  expect(() => createRulerTicks(210, Number.NaN)).toThrow(RangeError);
});

test('caps tick node growth for an unusually large custom sheet', () => {
  const ticks = createRulerTicks(1_000_000, 8);
  expect(ticks.length).toBeLessThanOrEqual(2_001);
  expect(ticks.at(-1)?.positionMm).toBeLessThanOrEqual(1_000_000);
});
