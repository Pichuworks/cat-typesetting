import { z } from 'zod';
import { ProjectDocumentSchema, type ProjectDocument } from '@/domain/project';

export const LIGHTWEIGHT_PROJECT_FORMAT = 'print-imposition-studio/project-json';
export const LIGHTWEIGHT_PROJECT_VERSION = 1;
export const MAX_LIGHTWEIGHT_PROJECT_BYTES = 5 * 1024 * 1024;

export const LightweightProjectFileSchema = z
  .object({
    format: z.literal(LIGHTWEIGHT_PROJECT_FORMAT),
    version: z.literal(LIGHTWEIGHT_PROJECT_VERSION),
    exportedAt: z.iso.datetime(),
    project: ProjectDocumentSchema,
  })
  .strict();

export type LightweightProjectFile = z.infer<typeof LightweightProjectFileSchema>;

/** Export validated layout metadata without embedding original image or ICC bytes. */
export function exportLightweightProject(
  input: ProjectDocument,
  options: { now?: Date } = {},
): Blob {
  const file = LightweightProjectFileSchema.parse({
    format: LIGHTWEIGHT_PROJECT_FORMAT,
    version: LIGHTWEIGHT_PROJECT_VERSION,
    exportedAt: (options.now ?? new Date()).toISOString(),
    project: ProjectDocumentSchema.parse(input),
  });
  return new Blob([JSON.stringify(file, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
}

/** Parse a bounded, versioned metadata-only project file without mutating local state. */
export async function importLightweightProject(blob: Blob): Promise<LightweightProjectFile> {
  if (blob.size > MAX_LIGHTWEIGHT_PROJECT_BYTES) {
    throw new Error('轻量工程 JSON 超过 5 MiB 限制');
  }
  let value: unknown;
  try {
    value = JSON.parse(await blob.text()) as unknown;
  } catch {
    throw new Error('轻量工程文件不是有效 JSON');
  }
  return LightweightProjectFileSchema.parse(value);
}
