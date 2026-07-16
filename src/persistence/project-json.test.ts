import { expect, test } from 'vitest';
import { makeProject } from '../tests/builders';
import {
  exportLightweightProject,
  importLightweightProject,
  LIGHTWEIGHT_PROJECT_FORMAT,
  MAX_LIGHTWEIGHT_PROJECT_BYTES,
} from './project-json';

test('round-trips a validated metadata-only project envelope', async () => {
  const project = makeProject();
  const blob = exportLightweightProject(project, { now: new Date('2026-07-16T00:00:00Z') });

  expect(blob.type).toBe('application/json;charset=utf-8');
  const imported = await importLightweightProject(blob);
  expect(imported).toEqual({
    format: LIGHTWEIGHT_PROJECT_FORMAT,
    version: 1,
    exportedAt: '2026-07-16T00:00:00.000Z',
    project,
  });
  expect(await blob.text()).not.toContain('data:image');
  expect(await blob.text()).not.toContain('blob:');
});

test('rejects malformed, unversioned, and oversized project JSON', async () => {
  await expect(importLightweightProject(new Blob(['{']))).rejects.toThrow(
    '轻量工程文件不是有效 JSON',
  );
  await expect(
    importLightweightProject(new Blob([JSON.stringify({ project: makeProject() })])),
  ).rejects.toThrow();
  await expect(
    importLightweightProject(new Blob([new Uint8Array(MAX_LIGHTWEIGHT_PROJECT_BYTES + 1)])),
  ).rejects.toThrow('轻量工程 JSON 超过 5 MiB 限制');
});
