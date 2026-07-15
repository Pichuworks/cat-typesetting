export type SpacingStrategy =
  'common-cut' | 'white-gap' | 'independent-bleed' | 'independent-channel';

export interface TrimGapInput {
  strategy: SpacingStrategy;
  userGapMm: number;
  bleedAEdgeMm: number;
  bleedBEdgeMm: number;
  cuttingChannelMm: number;
}

const assertNonNegative = (value: number, label: string) => {
  if (!Number.isFinite(value) || value < 0) throw new RangeError(`${label} must be non-negative`);
};

/** Resolve the minimum trim-to-trim gap for two adjacent products. */
export function minimumTrimGapMm(input: TrimGapInput): number {
  assertNonNegative(input.userGapMm, 'User gap');
  assertNonNegative(input.bleedAEdgeMm, 'First bleed');
  assertNonNegative(input.bleedBEdgeMm, 'Second bleed');
  assertNonNegative(input.cuttingChannelMm, 'Cutting channel');
  if (input.strategy === 'common-cut') return 0;
  if (input.strategy === 'white-gap') return input.userGapMm;
  const bleedGap = input.bleedAEdgeMm + input.bleedBEdgeMm;
  return input.strategy === 'independent-channel' ? bleedGap + input.cuttingChannelMm : bleedGap;
}
