export type ImportedColorModel = 'rgb' | 'gray' | 'cmyk' | 'other';

export interface RasterInspection {
  widthPx: number;
  heightPx: number;
  bands: number;
  bitsPerSample: number;
  colorModel: ImportedColorModel;
  embeddedPpiX?: number;
  embeddedPpiY?: number;
  iccProfile?: Uint8Array;
  previewWebp: Uint8Array;
}

export interface PreviewWorkerApi {
  inspect(bytes: Uint8Array): Promise<RasterInspection>;
}
