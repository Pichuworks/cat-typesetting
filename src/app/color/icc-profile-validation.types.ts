import type { IccProfileResource } from '@/domain/project';

export interface IccProfileValidationResult {
  colorSpace: IccProfileResource['colorSpace'];
  profileBytes: number;
  outputBands: number;
  engineVersion: string;
}

export interface IccProfileValidationWorkerApi {
  validate(bytes: Uint8Array): Promise<IccProfileValidationResult>;
}
