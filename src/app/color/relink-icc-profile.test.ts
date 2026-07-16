import { sha256 } from 'hash-wasm';
import { expect, test, vi } from 'vitest';
import type { IccProfileResource } from '@/domain/project';
import { createGrayGamma22Profile } from '../../metadata/gray-gamma22-profile';
import { relinkIccProfile } from './relink-icc-profile';

const makeMissingProfile = async (bytes: Uint8Array): Promise<IccProfileResource> => ({
  id: 'icc-gray-proof',
  name: 'Gray proof',
  sha256: await sha256(bytes),
  byteLength: bytes.byteLength,
  colorSpace: 'gray',
  relinkState: 'missing',
  blobKey: `profile:${await sha256(bytes)}`,
});

test('persists an exact ICC match and returns a linked stable descriptor', async () => {
  const bytes = createGrayGamma22Profile();
  const expected = await makeMissingProfile(bytes);
  const saveProfile = vi.fn(() => Promise.resolve());
  const file = new File([bytes.slice().buffer], 'gray.icc', {
    type: 'application/vnd.iccprofile',
  });

  const profile = await relinkIccProfile(file, expected, { saveProfile });

  expect(profile).toEqual({ ...expected, relinkState: 'linked' });
  expect(saveProfile).toHaveBeenCalledWith(expected.blobKey, file);
});

test('rejects same-length ICC bytes when the digest differs', async () => {
  const bytes = createGrayGamma22Profile();
  const expected = await makeMissingProfile(bytes);
  const changed = bytes.slice();
  const lastIndex = changed.length - 1;
  changed[lastIndex] = (changed[lastIndex] ?? 0) ^ 1;
  const saveProfile = vi.fn(() => Promise.resolve());

  await expect(
    relinkIccProfile(new File([changed.buffer], 'wrong.icc'), expected, { saveProfile }),
  ).rejects.toThrow('ICC SHA-256 与工程描述不匹配');
  expect(saveProfile).not.toHaveBeenCalled();
});

test('rejects non-ICC input before persistence', async () => {
  const bytes = createGrayGamma22Profile();
  const expected = await makeMissingProfile(bytes);
  const invalid = bytes.slice();
  invalid.set([0, 0, 0, 0], 36);
  const saveProfile = vi.fn(() => Promise.resolve());

  await expect(
    relinkIccProfile(new File([invalid.buffer], 'not-icc.icc'), expected, { saveProfile }),
  ).rejects.toThrow('文件缺少 ICC acsp 签名');
  expect(saveProfile).not.toHaveBeenCalled();
});
