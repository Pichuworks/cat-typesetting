import { z } from 'zod';

export const PROJECT_PACKAGE_FORMAT = 'print-imposition-studio-package';
export const PROJECT_PACKAGE_VERSION = 1;

const DigestSchema = z.string().regex(/^[0-9a-f]{64}$/);
const PackagePathSchema = z.string().min(1).max(512);

const CommonEntryFields = {
  path: PackagePathSchema,
  mimeType: z.string().min(1).max(255),
  byteLength: z.number().int().nonnegative(),
  sha256: DigestSchema,
} as const;

export const PackageEntrySchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('project'), ...CommonEntryFields }).strict(),
  z
    .object({
      kind: z.literal('asset'),
      resourceId: z.string().min(1),
      blobKey: z.string().min(1),
      ...CommonEntryFields,
    })
    .strict(),
  z
    .object({
      kind: z.literal('profile'),
      resourceId: z.string().min(1),
      blobKey: z.string().min(1),
      ...CommonEntryFields,
    })
    .strict(),
  z
    .object({
      kind: z.literal('preview'),
      resourceId: z.string().min(1),
      blobKey: z.string().min(1),
      ...CommonEntryFields,
    })
    .strict(),
]);

export type PackageEntry = z.infer<typeof PackageEntrySchema>;

export const ProjectPackageManifestSchema = z
  .object({
    format: z.literal(PROJECT_PACKAGE_FORMAT),
    version: z.literal(PROJECT_PACKAGE_VERSION),
    applicationVersion: z.string().min(1),
    createdAt: z.iso.datetime(),
    entries: z.array(PackageEntrySchema).min(1).max(511),
  })
  .strict()
  .superRefine((manifest, context) => {
    const paths = new Set<string>();
    manifest.entries.forEach((entry, index) => {
      if (paths.has(entry.path)) {
        context.addIssue({
          code: 'custom',
          path: ['entries', index, 'path'],
          message: `Duplicate package path: ${entry.path}`,
        });
      }
      paths.add(entry.path);
    });
    if (manifest.entries.filter((entry) => entry.kind === 'project').length !== 1) {
      context.addIssue({
        code: 'custom',
        path: ['entries'],
        message: 'Package must contain exactly one project entry',
      });
    }
  });

export type ProjectPackageManifest = z.infer<typeof ProjectPackageManifestSchema>;
