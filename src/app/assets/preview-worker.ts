import { expose } from 'comlink';
import { loadVips } from '@/export/vips-loader';
import type { ImportedColorModel, PreviewWorkerApi, RasterInspection } from './preview.types';

const formatBits = (format: string) => {
  if (format === 'uchar' || format === 'char') return 8;
  if (format === 'ushort' || format === 'short') return 16;
  if (format === 'uint' || format === 'int' || format === 'float') return 32;
  if (format === 'double') return 64;
  throw new Error(`不支持的源图像采样格式：${format}`);
};

const colorModel = (interpretation: string): ImportedColorModel => {
  if (['rgb', 'srgb', 'rgb16', 'scrgb'].includes(interpretation)) return 'rgb';
  if (['b-w', 'grey16'].includes(interpretation)) return 'gray';
  if (interpretation === 'cmyk') return 'cmyk';
  return 'other';
};

const ppiFromPixelsPerMillimetre = (resolution: number) =>
  Number.isFinite(resolution) && resolution > 1 ? resolution * 25.4 : undefined;

const api: PreviewWorkerApi = {
  async inspect(bytes): Promise<RasterInspection> {
    const vips = await loadVips();
    const source = vips.Image.newFromBuffer(bytes, '', { fail_on: vips.FailOn.error });
    let oriented: ReturnType<typeof source.autorot> | undefined;
    let display: ReturnType<typeof source.colourspace> | undefined;
    let thumbnail: ReturnType<typeof source.thumbnailImage> | undefined;
    try {
      oriented = source.autorot();
      const hasIcc = oriented.getTypeof('icc-profile-data') !== 0;
      const iccProfile = hasIcc ? oriented.getBlob('icc-profile-data').slice() : undefined;
      display = hasIcc
        ? oriented.iccTransform('srgb', { embedded: true, depth: 8 })
        : oriented.colourspace(vips.Interpretation.srgb);
      thumbnail = display.thumbnailImage(512, {
        height: 512,
        size: vips.Size.down,
        no_rotate: true,
      });
      const previewWebp = thumbnail.webpsaveBuffer({
        Q: 82,
        effort: 4,
        keep: vips.ForeignKeep.none,
      });
      const ppiX = ppiFromPixelsPerMillimetre(oriented.xres);
      const ppiY = ppiFromPixelsPerMillimetre(oriented.yres);
      return {
        widthPx: oriented.width,
        heightPx: oriented.height,
        bands: oriented.bands,
        bitsPerSample: formatBits(oriented.format),
        colorModel: colorModel(oriented.interpretation),
        ...(ppiX !== undefined && { embeddedPpiX: ppiX }),
        ...(ppiY !== undefined && { embeddedPpiY: ppiY }),
        ...(iccProfile !== undefined && { iccProfile }),
        previewWebp,
      };
    } finally {
      thumbnail?.delete();
      display?.delete();
      oriented?.delete();
      source.delete();
    }
  },
};

expose(api);
