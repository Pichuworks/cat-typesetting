import { expect, test } from 'vitest';
import { createGrayGamma22Profile } from './gray-gamma22-profile';

test('creates a deterministic ICC v2 grayscale profile with required tags', () => {
  const profile = createGrayGamma22Profile();
  const view = new DataView(profile.buffer, profile.byteOffset, profile.byteLength);
  const signature = (offset: number) =>
    String.fromCharCode(...profile.subarray(offset, offset + 4));
  expect(view.getUint32(0, false)).toBe(profile.length);
  expect(signature(12)).toBe('mntr');
  expect(signature(16)).toBe('GRAY');
  expect(signature(20)).toBe('XYZ ');
  expect(signature(36)).toBe('acsp');
  expect(view.getUint32(128, false)).toBe(4);
  expect([0, 1, 2, 3].map((index) => signature(132 + index * 12))).toEqual([
    'desc',
    'cprt',
    'wtpt',
    'kTRC',
  ]);
});
