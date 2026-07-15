import { expect, test } from 'vitest';
import { ProjectDocumentSchema } from '@/domain/project';
import { getPrintableBoxMm } from '@/geometry/boxes';
import { createDefaultProject } from './default-project';

test('creates a validated editable P708 A4 project', () => {
  const project = createDefaultProject();
  expect(ProjectDocumentSchema.safeParse(project).success).toBe(true);
  expect(getPrintableBoxMm(project.printProfile)).toEqual({ x: 3, y: 3, width: 204, height: 291 });
  expect(project.items[0]?.trimBoxMm).toEqual({ x: 55, y: 74.5, width: 100, height: 148 });
});
