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

test('creates a named project for the confirmed new-project workflow', () => {
  expect(createDefaultProject('客户重印模板').name).toBe('客户重印模板');
  expect(() => createDefaultProject('   ')).toThrow();
});
