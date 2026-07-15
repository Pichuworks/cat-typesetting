import { describe, expect, test } from 'vitest';
import { parsePrintProfileJson, serializePrintProfileJson } from './print-profile-io';
import { getFactoryPrintProfile } from '../presets/print-profiles';

describe('print profile JSON IO', () => {
  test('round trips only validated profile data', () => {
    const profile = getFactoryPrintProfile('epson-p708-a4-example');
    const json = serializePrintProfileJson(profile);
    expect(parsePrintProfileJson(json)).toEqual(profile);
  });

  test('rejects malformed JSON and strict-schema violations', () => {
    expect(() => parsePrintProfileJson('{')).toThrow('Invalid print profile JSON');

    const profile = getFactoryPrintProfile('epson-p708-a4-example');
    expect(() =>
      parsePrintProfileJson(JSON.stringify({ ...profile, unknownDriverFlag: true })),
    ).toThrow('Print profile validation failed');
  });
});
