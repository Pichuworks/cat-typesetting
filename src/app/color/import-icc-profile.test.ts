import { sha256 } from 'hash-wasm';
import { expect, test, vi } from 'vitest';
import { createGrayGamma22Profile } from '../../metadata/gray-gamma22-profile';
import { prepareIccProfile } from './import-icc-profile';
import { validateIccProfile } from './icc-profile-validation-client';

vi.mock('./icc-profile-validation-client', () => ({
  validateIccProfile: vi.fn(() =>
    Promise.resolve({
      colorSpace: 'gray',
      profileBytes: 256,
      outputBands: 1,
      engineVersion: 'test',
    }),
  ),
}));

test('prepares a content-addressed ICC only after worker validation', async () => {
  const bytes = createGrayGamma22Profile();
  const file = new File([bytes.slice().buffer], 'gray-proof.icc', {
    type: 'application/vnd.iccprofile',
  });
  const digest = await sha256(bytes);

  const prepared = await prepareIccProfile(file);

  expect(validateIccProfile).toHaveBeenCalledOnce();
  expect(prepared.profile).toEqual({
    id: `icc-${digest.slice(0, 16)}`,
    name: 'gray-proof.icc',
    sha256: digest,
    byteLength: bytes.byteLength,
    colorSpace: 'gray',
    relinkState: 'linked',
    blobKey: `profile:${digest}`,
  });
  expect(prepared.blob).toBe(file);
});

test('rejects a worker/header color-space disagreement', async () => {
  vi.mocked(validateIccProfile).mockResolvedValueOnce({
    colorSpace: 'rgb',
    profileBytes: 256,
    outputBands: 3,
    engineVersion: 'test',
  });
  const bytes = createGrayGamma22Profile();
  await expect(prepareIccProfile(new File([bytes.slice().buffer], 'gray.icc'))).rejects.toThrow(
    'ICC Worker 色彩空间验证不一致',
  );
});
