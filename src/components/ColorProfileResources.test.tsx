import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import type { IccProfileResource } from '@/domain/project';
import { ColorProfileResources } from './ColorProfileResources';

const missingProfile: IccProfileResource = {
  id: 'icc-proof',
  name: 'Proof RGB',
  sha256: 'a'.repeat(64),
  byteLength: 256,
  colorSpace: 'rgb',
  relinkState: 'missing',
  blobKey: 'profile:proof',
};

test('shows ICC status and forwards the chosen relink file with its stable id', async () => {
  const user = userEvent.setup();
  const onRelink = vi.fn();
  render(
    <ColorProfileResources
      profiles={[missingProfile]}
      relinkingProfileId={undefined}
      onRelink={onRelink}
    />,
  );

  expect(screen.getByText('ICC 文件缺失')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: '重新链接 ICC Proof RGB' }));
  const file = new File([new Uint8Array(256)], 'proof.icc');
  await user.upload(screen.getByLabelText('选择 ICC 配置文件'), file);
  expect(onRelink).toHaveBeenCalledWith('icc-proof', file);
});

test('does not offer relinking for an available ICC resource', () => {
  render(
    <ColorProfileResources
      profiles={[{ ...missingProfile, relinkState: 'linked', blobKey: 'profile:proof' }]}
      relinkingProfileId={undefined}
      onRelink={vi.fn()}
    />,
  );
  expect(screen.getByText('ICC 已链接')).toBeTruthy();
  expect(screen.queryByRole('button', { name: '重新链接 ICC Proof RGB' })).toBeNull();
});
