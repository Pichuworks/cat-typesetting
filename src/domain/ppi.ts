import { z } from 'zod';

/** User-configurable effective-resolution boundaries, expressed in pixels per inch. */
export const PpiThresholdsSchema = z
  .object({
    high: z.number().int().positive().max(2400),
    normal: z.number().int().positive().max(2400),
    low: z.number().int().positive().max(2400),
  })
  .strict()
  .refine(({ high, normal, low }) => high > normal && normal > low, {
    message: 'PPI thresholds must be ordered high > normal > low',
  });

/** Effective-resolution boundaries persisted with each project. */
export type PpiThresholds = z.infer<typeof PpiThresholdsSchema>;

export const DEFAULT_PPI_THRESHOLDS: PpiThresholds = {
  high: 600,
  normal: 300,
  low: 200,
};
