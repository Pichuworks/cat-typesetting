const STEP_SERIES = [1, 2, 5] as const;
const MAX_RULER_INTERVALS = 2_000;

const stepAtLeast = (minimumMm: number) => {
  const exponent = Math.floor(Math.log10(Math.max(minimumMm, 1e-9)));
  for (let power = exponent; power <= exponent + 2; power += 1) {
    const scale = 10 ** power;
    for (const value of STEP_SERIES) {
      const step = value * scale;
      if (step >= minimumMm - 1e-9) return step;
    }
  }
  return 10 ** (exponent + 3);
};

export interface RulerTick {
  positionMm: number;
  major: boolean;
  label?: string;
}

/** Build legible physical ruler ticks for the current CSS pixels-per-millimetre scale. */
export function createRulerTicks(lengthMm: number, cssPxPerMm: number): RulerTick[] {
  if (!Number.isFinite(lengthMm) || lengthMm <= 0) {
    throw new RangeError('Ruler length must be finite and positive');
  }
  if (!Number.isFinite(cssPxPerMm) || cssPxPerMm <= 0) {
    throw new RangeError('Ruler CSS scale must be finite and positive');
  }
  const minorStepMm = stepAtLeast(Math.max(2 / cssPxPerMm, lengthMm / MAX_RULER_INTERVALS));
  const majorStepMm = stepAtLeast(Math.max(20 / cssPxPerMm, minorStepMm * 4));
  const count = Math.floor(lengthMm / minorStepMm + 1e-9);
  return Array.from({ length: count + 1 }, (_, index) => {
    const positionMm = Number((index * minorStepMm).toFixed(9));
    const major = Math.abs(positionMm / majorStepMm - Math.round(positionMm / majorStepMm)) < 1e-8;
    return {
      positionMm,
      major,
      ...(major && { label: Number(positionMm.toFixed(3)).toString() }),
    };
  });
}
