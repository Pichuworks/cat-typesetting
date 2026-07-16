import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { createGrayGamma22Profile } from '../../src/metadata/gray-gamma22-profile';

test('relinks an exact missing ICC from lightweight JSON and restores it after refresh', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: '保存轻量工程 JSON' }).click();
  const download = await downloadPromise;
  const path = await download.path();
  if (path === null) throw new Error('Project JSON download path unavailable');
  const envelope = JSON.parse(await readFile(path, 'utf8')) as {
    project: { profiles: unknown[] };
  };
  const profileBytes = createGrayGamma22Profile();
  const profileDigest = createHash('sha256').update(profileBytes).digest('hex');
  envelope.project.profiles.push({
    id: 'icc-e2e-gray',
    name: 'E2E Gray Gamma 2.2',
    sha256: profileDigest,
    byteLength: profileBytes.byteLength,
    colorSpace: 'gray',
    relinkState: 'missing',
    blobKey: `profile:${profileDigest}`,
  });

  await page.getByLabel('选择工程文件').setInputFiles({
    name: 'missing-icc.imposition.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(envelope)),
  });
  await expect(page.getByText(/0 个图片资源、1 个 ICC 配置需要重新链接/)).toBeVisible();

  await page.getByRole('tab', { name: '导出', exact: true }).click();
  await expect(page.getByText('ICC 文件缺失')).toBeVisible();
  await page.getByRole('button', { name: '重新链接 ICC E2E Gray Gamma 2.2' }).click();
  await page.getByLabel('选择 ICC 配置文件').setInputFiles({
    name: 'gray-gamma22.icc',
    mimeType: 'application/vnd.iccprofile',
    buffer: Buffer.from(profileBytes),
  });
  await expect(page.getByText('ICC 已重新链接：E2E Gray Gamma 2.2')).toBeVisible();
  await expect(page.getByText('ICC 已链接')).toBeVisible();

  await page.waitForTimeout(1_000);
  await page.reload();
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  await page.getByRole('tab', { name: '导出', exact: true }).click();
  await expect(page.getByText('ICC 已链接')).toBeVisible();
  await expect(page.getByText('ICC 文件缺失')).toHaveCount(0);
});
