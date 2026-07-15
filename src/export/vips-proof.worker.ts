import { expose } from 'comlink';
import { readClassicTiffMetadata } from '../metadata/tiff-reader';
import { detectBrowserImagingCapabilities } from './capabilities';
import { loadVips } from './vips-loader';
import type { VipsProofReport, VipsProofWorkerApi } from './vips-proof.types';

const WIDTH = 32;
const HEIGHT = 24;
const PPI = 600;

const requireNumber = (value: number | undefined, label: string) => {
  if (value === undefined || !Number.isFinite(value)) throw new Error(`TIFF 缺少 ${label} 元数据`);
  return value;
};

const createGradient = () => {
  const pixels = new Uint16Array(WIDTH * HEIGHT * 3);
  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      const offset = (y * WIDTH + x) * 3;
      pixels[offset] = Math.round((x / (WIDTH - 1)) * 65535);
      pixels[offset + 1] = Math.round((y / (HEIGHT - 1)) * 65535);
      pixels[offset + 2] = Math.round(((x + y) / (WIDTH + HEIGHT - 2)) * 65535);
    }
  }
  return pixels;
};

const api: VipsProofWorkerApi = {
  async run(): Promise<VipsProofReport> {
    const capabilities = await detectBrowserImagingCapabilities();
    if (!capabilities.crossOriginIsolated || !capabilities.sharedArrayBuffer) {
      throw new Error('专业影像引擎需要 COOP/COEP 跨源隔离和 SharedArrayBuffer');
    }

    const vips = await loadVips();
    const pixelsPerMillimetre = PPI / 25.4;
    const source = vips.Image.newFromMemory(
      createGradient(),
      WIDTH,
      HEIGHT,
      3,
      vips.BandFormat.ushort,
    ).copy({
      interpretation: vips.Interpretation.rgb16,
      xres: pixelsPerMillimetre,
      yres: pixelsPerMillimetre,
    });
    source.setBlob('icc-profile-data', vips.Image.profileLoad('srgb'));

    let transformed: ReturnType<typeof source.iccTransform> | undefined;
    try {
      transformed = source.iccTransform('srgb', {
        embedded: true,
        intent: vips.Intent.relative,
        black_point_compensation: true,
        depth: 16,
      });
      const encoded = transformed.tiffsaveBuffer({
        compression: vips.ForeignTiffCompression.deflate,
        predictor: vips.ForeignTiffPredictor.horizontal,
        tile: true,
        tile_width: 16,
        tile_height: 16,
        resunit: vips.ForeignTiffResunit.inch,
        xres: pixelsPerMillimetre,
        yres: pixelsPerMillimetre,
        profile: 'srgb',
        level: 6,
      });
      const metadata = readClassicTiffMetadata(encoded);
      if (metadata.bitsPerSample.join(',') !== '16,16,16') {
        throw new Error(`TIFF 位深验证失败：${metadata.bitsPerSample.join(',')}`);
      }
      const iccBytes = metadata.iccProfile?.byteLength ?? 0;
      if (iccBytes === 0) throw new Error('TIFF 未嵌入输出 ICC');

      return {
        capabilities,
        engine: {
          libvips: String(vips.version()),
          emscripten: vips.emscriptenVersion(),
        },
        output: {
          byteLength: encoded.byteLength,
          width: requireNumber(metadata.width, 'ImageWidth'),
          height: requireNumber(metadata.height, 'ImageLength'),
          bitsPerSample: metadata.bitsPerSample,
          compression: requireNumber(metadata.compression, 'Compression'),
          samplesPerPixel: requireNumber(metadata.samplesPerPixel, 'SamplesPerPixel'),
          resolutionUnit: requireNumber(metadata.resolutionUnit, 'ResolutionUnit'),
          ppiX: requireNumber(metadata.ppiX, 'XResolution'),
          ppiY: requireNumber(metadata.ppiY, 'YResolution'),
          iccBytes,
        },
      };
    } finally {
      transformed?.delete();
      source.delete();
    }
  },
};

expose(api);
