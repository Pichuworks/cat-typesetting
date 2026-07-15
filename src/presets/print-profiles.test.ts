import { describe, expect, test } from 'vitest';
import { getPrintableBoxMm } from '@/geometry/boxes';
import { getFactoryPrintProfile, listFactoryPrintProfiles } from './print-profiles';

describe('editable factory print-condition examples', () => {
  test('provides the editable P708 A4 3 mm example', () => {
    const profile = getFactoryPrintProfile('epson-p708-a4-example');
    expect(profile.source).toBe('factory-preset');
    expect(profile.exampleValueNotice).toBe(true);
    expect(profile.requiresMeasurement).toBe(true);
    expect(profile.hardInsetsFeedRelativeMm).toEqual({
      leading: 3,
      trailing: 3,
      crossLeft: 3,
      crossRight: 3,
    });
    expect(getPrintableBoxMm(profile)).toEqual({ x: 3, y: 3, width: 204, height: 291 });
  });

  test.each(['canon-g580-structure', 'epson-l15168-structure'])(
    'does not invent margins for %s',
    (id) => {
      const profile = getFactoryPrintProfile(id);
      expect(profile.hardInsetsFeedRelativeMm).toEqual({
        leading: 0,
        trailing: 0,
        crossLeft: 0,
        crossRight: 0,
      });
      expect(profile.requiresMeasurement).toBe(true);
      expect(profile.exampleValueNotice).toBe(true);
    },
  );

  test('provides separate C850 structures for paper, duplex, and feed edge', () => {
    const profiles = listFactoryPrintProfiles().filter((profile) =>
      profile.id.startsWith('canon-c850-fiery-'),
    );
    expect(profiles).toHaveLength(8);
    expect(
      new Set(
        profiles.map(
          (profile) =>
            `${profile.paper.id}:${profile.condition.duplex}:${profile.condition.feedEdge}`,
        ),
      ).size,
    ).toBe(8);
    expect(
      profiles.every(
        (profile) =>
          profile.requiresMeasurement &&
          Object.values(profile.hardInsetsFeedRelativeMm).every((value) => value === 0),
      ),
    ).toBe(true);
  });

  test('returns deep clones instead of mutable shared presets', () => {
    const first = getFactoryPrintProfile('epson-p708-a4-example');
    first.paper.name = 'Changed';
    first.hardInsetsFeedRelativeMm.leading = 99;

    const second = getFactoryPrintProfile('epson-p708-a4-example');
    expect(second.paper.name).toBe('A4');
    expect(second.hardInsetsFeedRelativeMm.leading).toBe(3);
  });
});
