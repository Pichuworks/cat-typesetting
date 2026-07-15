import { describe, expect, test } from 'vitest';
import { createCustomPaper, getPaperPreset, listPaperPresets } from './papers';

describe('paper presets', () => {
  test('provides required physical paper sizes', () => {
    expect(getPaperPreset('iso-a5')).toMatchObject({ widthMm: 148, heightMm: 210 });
    expect(getPaperPreset('iso-a4')).toMatchObject({ widthMm: 210, heightMm: 297 });
    expect(getPaperPreset('iso-a3')).toMatchObject({ widthMm: 297, heightMm: 420 });
    expect(getPaperPreset('a3-plus')).toMatchObject({ widthMm: 329, heightMm: 483 });
    expect(listPaperPresets()).toHaveLength(4);
  });

  test('creates validated custom paper without mutating presets', () => {
    expect(createCustomPaper('custom-card', 'Custom card', 100, 148)).toEqual({
      id: 'custom-card',
      name: 'Custom card',
      widthMm: 100,
      heightMm: 148,
    });
    expect(() => createCustomPaper('bad', 'Bad', 0, 148)).toThrow();
  });
});
