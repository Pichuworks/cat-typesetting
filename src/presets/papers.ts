import { PaperSpecSchema, type PaperSpec } from '@/domain/print-profile';

const PAPER_PRESETS: readonly PaperSpec[] = [
  { id: 'iso-a5', name: 'A5', widthMm: 148, heightMm: 210 },
  { id: 'iso-a4', name: 'A4', widthMm: 210, heightMm: 297 },
  { id: 'iso-a3', name: 'A3', widthMm: 297, heightMm: 420 },
  { id: 'a3-plus', name: 'A3+', widthMm: 329, heightMm: 483 },
];

export const listPaperPresets = (): PaperSpec[] =>
  PAPER_PRESETS.map((paper) => PaperSpecSchema.parse(paper));

export const getPaperPreset = (id: string): PaperSpec => {
  const paper = PAPER_PRESETS.find((candidate) => candidate.id === id);
  if (paper === undefined) {
    throw new RangeError(`Unknown paper preset: ${id}`);
  }
  return PaperSpecSchema.parse(paper);
};

export const createCustomPaper = (
  id: string,
  name: string,
  widthMm: number,
  heightMm: number,
): PaperSpec => PaperSpecSchema.parse({ id, name, widthMm, heightMm });
