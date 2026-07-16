import { expect, test } from 'vitest';
import { makeProject } from '../../tests/builders';
import { replaceProjectName } from './project-commands';

test('renames a project immutably and trims the persisted value', () => {
  const project = makeProject();
  const renamed = replaceProjectName(project, '  Archive edition  ');
  expect(renamed.name).toBe('Archive edition');
  expect(renamed.items).toBe(project.items);
  expect(project.name).toBe('Postcard layout');
  expect(() => replaceProjectName(project, '   ')).toThrow();
});
