import { expose, transfer } from 'comlink';
import { createGrayGamma22Profile } from '../metadata/gray-gamma22-profile';
import { assertJpegDensity, writeJpegDensity } from '../metadata/jpeg-density';
import { readPngMetadata, writePngDensity } from '../metadata/png-density';
import {
  readClassicTiffMetadata,
  readClassicTiffMetadataFromReader,
  type TiffDataRange,
  type TiffMetadata,
  type TiffRandomAccessReader,
} from '../metadata/tiff-reader';
import type { RenderImageOperation, RenderProfileReference } from '@/rendering';
import { loadVips, type VipsModule } from './vips-loader';
import {
  createSeekableTargetCallbacks,
  syncFileTiffReader,
  type SyncFileAccess,
} from './opfs-tiff-target';
import type {
  ProfessionalRenderJob,
  ProfessionalRenderProgress,
  ProfessionalRenderVerification,
  ProfessionalRenderWorkerResult,
  ProfessionalRenderWorkerApi,
  RenderBinaryResource,
} from './professional-render.types';

type VipsImage = ReturnType<VipsModule['Image']['newFromBuffer']>;
type VipsRuntime = VipsModule & {
  FS: {
    writeFile(path: string, data: Uint8Array): void;
    unlink(path: string): void;
  };
};

const D50_XYZ = [0.9642, 1, 0.8249] as const;
const MAX_MEMORY_TIFF_RAW_BYTES = 512 * 1024 * 1024;

const report = (
  callback: (progress: ProfessionalRenderProgress) => void,
  stage: ProfessionalRenderProgress['stage'],
  progress: number,
  message: string,
) => callback({ stage, progress, message });

const intent = (vips: VipsModule, value: string) => {
  if (value === 'perceptual') return vips.Intent.perceptual;
  if (value === 'relative-colorimetric') return vips.Intent.relative;
  if (value === 'absolute-colorimetric') return vips.Intent.absolute;
  if (value === 'saturation') return vips.Intent.saturation;
  throw new Error(`不支持的 ICC 渲染意图：${value}`);
};

const formatMaximum = (format: string) => {
  if (format === 'uchar') return 255;
  if (format === 'char') return 127;
  if (format === 'ushort') return 65_535;
  if (format === 'short') return 32_767;
  if (format === 'uint') return 4_294_967_295;
  if (format === 'int') return 2_147_483_647;
  return 1;
};

const profilePath = (reference: RenderProfileReference, paths: ReadonlyMap<string, string>) => {
  if (reference.kind === 'builtin') {
    if (reference.profile === 'srgb') return 'srgb';
    return '/gray-gamma22.icc';
  }
  const path = paths.get(reference.resourceId);
  if (path === undefined) throw new Error(`Worker 缺少 ICC 资源：${reference.resourceId}`);
  return path;
};

const installProfiles = (vips: VipsRuntime, profiles: readonly RenderBinaryResource[]) => {
  const paths = new Map<string, string>();
  const installed: string[] = [];
  const grayPath = '/gray-gamma22.icc';
  try {
    vips.FS.writeFile(grayPath, createGrayGamma22Profile());
    installed.push(grayPath);
    profiles.forEach((profile, index) => {
      const path = `/profile-${index}.icc`;
      vips.FS.writeFile(path, profile.bytes);
      installed.push(path);
      paths.set(profile.id, path);
    });
    return { paths, installed };
  } catch (error) {
    installed.forEach((path) => {
      try {
        vips.FS.unlink(path);
      } catch {
        // Ignore cleanup errors while preserving the original install failure.
      }
    });
    throw error;
  }
};

const rotation = (vips: VipsModule, degrees: RenderImageOperation['rotationDeg']) => {
  if (degrees === 90) return vips.Angle.d90;
  if (degrees === 180) return vips.Angle.d180;
  if (degrees === 270) return vips.Angle.d270;
  return vips.Angle.d0;
};

const intersection = (operation: RenderImageOperation, width: number, height: number) => {
  const left = Math.max(0, operation.destinationPx.left, operation.clipPx.left);
  const top = Math.max(0, operation.destinationPx.top, operation.clipPx.top);
  const right = Math.min(width, operation.destinationPx.right, operation.clipPx.right);
  const bottom = Math.min(height, operation.destinationPx.bottom, operation.clipPx.bottom);
  return right <= left || bottom <= top
    ? undefined
    : { left, top, right, bottom, width: right - left, height: bottom - top };
};

const ensureExactSize = (
  image: VipsImage,
  width: number,
  height: number,
  track: (image: VipsImage) => VipsImage,
) => {
  let current = image;
  if (current.width > width || current.height > height) {
    current = track(
      current.crop(0, 0, Math.min(current.width, width), Math.min(current.height, height)),
    );
  }
  if (current.width < width || current.height < height) {
    current = track(
      current.embed(0, 0, width, height, {
        extend: 'copy',
      }),
    );
  }
  return current;
};

const buildImageOverlay = (
  vips: VipsModule,
  operation: RenderImageOperation,
  sourceBytes: Uint8Array,
  profilePaths: ReadonlyMap<string, string>,
  outputWidth: number,
  outputHeight: number,
  colorManagement: ProfessionalRenderJob['plan']['colorManagement'],
  track: (image: VipsImage) => VipsImage,
) => {
  const visible = intersection(operation, outputWidth, outputHeight);
  if (visible === undefined) return undefined;
  const source = track(vips.Image.newFromBuffer(sourceBytes, '', { fail_on: vips.FailOn.error }));
  const oriented = track(source.autorot());
  const sourceRect = operation.sourceRectPx;
  const cropped = track(
    oriented.crop(sourceRect.left, sourceRect.top, sourceRect.width, sourceRect.height),
  );
  const hasAlpha = cropped.hasAlpha();
  const alpha = hasAlpha
    ? track(
        cropped
          .extractBand(cropped.bands - 1)
          .cast(vips.BandFormat.float)
          .linear(1 / formatMaximum(cropped.format), 0),
      )
    : undefined;
  let colors = hasAlpha ? track(cropped.extractBand(0, { n: cropped.bands - 1 })) : cropped;
  const inputReference = operation.inputProfile.reference;
  if (inputReference.kind === 'builtin' && inputReference.profile === 'srgb' && colors.bands < 3) {
    colors = track(colors.colourspace(vips.Interpretation.srgb));
  }
  const workingColors = track(
    colors.iccImport({
      pcs: vips.PCS.xyz,
      intent: intent(vips, colorManagement.renderingIntent),
      black_point_compensation: colorManagement.blackPointCompensation,
      embedded: operation.inputProfile.origin === 'embedded',
      ...(operation.inputProfile.origin !== 'embedded' && {
        input_profile: profilePath(inputReference, profilePaths),
      }),
    }),
  );
  let working = track(workingColors.bandjoin(alpha ?? 1));
  if (operation.rotationDeg !== 0)
    working = track(working.rot(rotation(vips, operation.rotationDeg)));
  const destination = operation.destinationPx;
  working = track(
    working.resize(destination.width / working.width, {
      vscale: destination.height / working.height,
      kernel: vips.Kernel.lanczos3,
    }),
  );
  working = ensureExactSize(working, destination.width, destination.height, track);
  if (operation.opacity < 1) {
    const colorBands = track(working.extractBand(0, { n: 3 }));
    const scaledAlpha = track(working.extractBand(3).linear(operation.opacity, 0));
    working = track(colorBands.bandjoin(scaledAlpha));
  }
  const cropLeft = visible.left - destination.left;
  const cropTop = visible.top - destination.top;
  const clipped = track(working.crop(cropLeft, cropTop, visible.width, visible.height));
  return { image: clipped, x: visible.left, y: visible.top };
};

const markOverlay = (
  vips: VipsModule,
  mark: ProfessionalRenderJob['plan']['cropMarks'][number],
  track: (image: VipsImage) => VipsImage,
) => {
  const horizontal = mark.axis === 'horizontal';
  const width = Math.max(1, Math.round(Math.abs(mark.endPx.x - mark.startPx.x)));
  const height = Math.max(1, Math.round(Math.abs(mark.endPx.y - mark.startPx.y)));
  const markWidth = horizontal ? width : mark.strokePx;
  const markHeight = horizontal ? mark.strokePx : height;
  const x = Math.floor(
    Math.min(mark.startPx.x, mark.endPx.x) - (horizontal ? 0 : mark.strokePx / 2),
  );
  const y = Math.floor(
    Math.min(mark.startPx.y, mark.endPx.y) - (horizontal ? mark.strokePx / 2 : 0),
  );
  const black = track(vips.Image.black(markWidth, markHeight, { bands: 4 }));
  const ink = track(
    black
      .cast(vips.BandFormat.float)
      .linear([1, 1, 1, 1], [0, 0, 0, 1])
      .copy({ interpretation: vips.Interpretation.xyz }),
  );
  return { image: ink, x, y };
};

const verifyDimensions = (vips: VipsModule, bytes: Uint8Array, width: number, height: number) => {
  const decoded = vips.Image.newFromBuffer(bytes, '', { fail_on: vips.FailOn.error });
  try {
    if (decoded.width !== width || decoded.height !== height) {
      throw new Error(
        `编码尺寸验证失败：期望 ${width} × ${height}，实际 ${decoded.width} × ${decoded.height}。`,
      );
    }
    return decoded.getTypeof('icc-profile-data') === 0
      ? undefined
      : decoded.getBlob('icc-profile-data').slice();
  } finally {
    decoded.delete();
  }
};

const equalBytes = (left: Uint8Array | undefined, right: Uint8Array) =>
  left !== undefined &&
  left.byteLength === right.byteLength &&
  left.every((value, index) => value === right[index]);

const verifyTiffContract = (
  metadata: TiffMetadata,
  expectedProfileAvailable: boolean,
  profileMatches: boolean,
  plan: ProfessionalRenderJob['plan'],
) => {
  if (
    metadata.width !== plan.output.widthPx ||
    metadata.height !== plan.output.heightPx ||
    metadata.bitsPerSample.join(',') !== '16,16,16' ||
    metadata.samplesPerPixel !== 3 ||
    metadata.photometricInterpretation !== 2 ||
    metadata.compression !== 8 ||
    metadata.resolutionUnit !== 2 ||
    metadata.ppiX !== plan.output.ppi ||
    metadata.ppiY !== plan.output.ppi ||
    !expectedProfileAvailable ||
    !profileMatches
  ) {
    throw new Error('16-bit RGB TIFF 二进制验证失败。');
  }
  const iccBytes = metadata.iccProfile?.byteLength ?? metadata.iccProfileRange?.byteLength ?? 0;
  if (iccBytes === 0) throw new Error('16-bit RGB TIFF 缺少输出 ICC。');
  return {
    widthPx: metadata.width,
    heightPx: metadata.height,
    ppiX: metadata.ppiX,
    ppiY: metadata.ppiY,
    bitsPerSample: metadata.bitsPerSample,
    colorModel: 'rgb' as const,
    iccBytes,
  } satisfies ProfessionalRenderVerification;
};

const readerRangeEquals = (
  reader: TiffRandomAccessReader,
  range: TiffDataRange | undefined,
  expected: Uint8Array,
) => {
  if (range === undefined || range.byteLength !== expected.byteLength) return false;
  const chunkBytes = 64 * 1024;
  for (let offset = 0; offset < range.byteLength; offset += chunkBytes) {
    const length = Math.min(chunkBytes, range.byteLength - offset);
    const actual = reader.read(range.offset + offset, length);
    if (
      actual.byteLength !== length ||
      !actual.every((value, index) => value === expected[offset + index])
    ) {
      return false;
    }
  }
  return true;
};

const openOpfsOutput = async (name: string): Promise<SyncFileAccess | undefined> => {
  if (!/^print-imposition-[0-9a-f-]+\.tif$/i.test(name)) return undefined;
  if (typeof navigator.storage?.getDirectory !== 'function') return undefined;
  const root = await navigator.storage.getDirectory();
  const fileHandle = await root.getFileHandle(name, { create: true });
  const createSyncAccessHandle = (
    fileHandle as FileSystemFileHandle & {
      createSyncAccessHandle?: () => Promise<SyncFileAccess>;
    }
  ).createSyncAccessHandle;
  if (typeof createSyncAccessHandle !== 'function') return undefined;
  try {
    const handle = await createSyncAccessHandle.call(fileHandle);
    handle.truncate(0);
    return handle;
  } catch (error) {
    throw new Error(
      `无法创建同步 OPFS TIFF 输出：${error instanceof Error ? error.message : String(error)}`,
    );
  }
};

const encodeResult = async (
  vips: VipsModule,
  composed: VipsImage,
  job: ProfessionalRenderJob,
  profilePaths: ReadonlyMap<string, string>,
  profiles: ReadonlyMap<string, Uint8Array>,
): Promise<ProfessionalRenderWorkerResult> => {
  const { plan } = job;
  const pixelsPerMillimetre = plan.output.ppi / 25.4;
  const flattened = composed.flatten({ background: [...D50_XYZ], max_alpha: 1 });
  const outputReference = plan.colorManagement.outputProfile;
  const outputProfilePath = profilePath(outputReference, profilePaths);
  const exported = flattened.iccExport({
    pcs: vips.PCS.xyz,
    intent: intent(vips, plan.colorManagement.renderingIntent),
    black_point_compensation: plan.colorManagement.blackPointCompensation,
    output_profile: outputProfilePath,
    depth: plan.output.bitsPerSample,
  });
  const withResolution = exported.copy({
    xres: pixelsPerMillimetre,
    yres: pixelsPerMillimetre,
    interpretation:
      plan.output.bitsPerSample === 16 ? vips.Interpretation.rgb16 : vips.Interpretation.srgb,
  });
  try {
    if (plan.output.encoder.format === 'pdf') {
      const eightBit = withResolution.cast(vips.BandFormat.uchar).copy({
        interpretation: vips.Interpretation.srgb,
      });
      try {
        const bytes = eightBit.pngsaveBuffer({
          compression: 6,
          interlace: false,
          bitdepth: 8,
          keep: vips.ForeignKeep.icc,
          profile: 'srgb',
        });
        const iccProfile = verifyDimensions(vips, bytes, plan.output.widthPx, plan.output.heightPx);
        const expectedProfile = vips.Image.profileLoad('srgb');
        if (iccProfile === undefined || !equalBytes(iccProfile, expectedProfile)) {
          throw new Error('PDF 中间栅格的 sRGB ICC 验证失败。');
        }
        return {
          kind: 'pdf-raster',
          bytes,
          verification: {
            widthPx: plan.output.widthPx,
            heightPx: plan.output.heightPx,
            ppiX: plan.output.ppi,
            ppiY: plan.output.ppi,
            bitsPerSample: [8, 8, 8],
            colorModel: 'rgb',
            iccBytes: iccProfile.byteLength,
          },
        };
      } finally {
        eightBit.delete();
      }
    }

    if (plan.output.encoder.format === 'jpeg') {
      const encoded = withResolution.jpegsaveBuffer({
        Q: plan.output.encoder.quality,
        optimize_coding: true,
        keep: vips.ForeignKeep.none,
        profile: 'srgb',
      });
      const bytes = writeJpegDensity(encoded, plan.output.ppi);
      assertJpegDensity(bytes, plan.output.ppi);
      const iccProfile = verifyDimensions(vips, bytes, plan.output.widthPx, plan.output.heightPx);
      if (iccProfile === undefined) throw new Error('JPEG 编码结果缺少 sRGB ICC 配置。');
      return {
        kind: 'memory-file',
        bytes,
        mimeType: 'image/jpeg',
        extension: 'jpg',
        verification: {
          widthPx: plan.output.widthPx,
          heightPx: plan.output.heightPx,
          ppiX: plan.output.ppi,
          ppiY: plan.output.ppi,
          bitsPerSample: [8, 8, 8],
          colorModel: 'rgb',
          iccBytes: iccProfile.byteLength,
        },
      };
    }

    if (plan.output.encoder.format === 'png') {
      const sixteenBit = withResolution.cast(vips.BandFormat.ushort).copy({
        interpretation: vips.Interpretation.rgb16,
      });
      try {
        const encoded = sixteenBit.pngsaveBuffer({
          compression: 6,
          interlace: false,
          bitdepth: 16,
          keep: vips.ForeignKeep.icc,
          profile: outputProfilePath,
        });
        const bytes = writePngDensity(encoded, plan.output.ppi);
        const metadata = readPngMetadata(bytes);
        const expectedPixelsPerMetre = Math.round(plan.output.ppi / 0.0254);
        const iccProfile = verifyDimensions(vips, bytes, plan.output.widthPx, plan.output.heightPx);
        const expectedProfile =
          outputReference.kind === 'builtin'
            ? vips.Image.profileLoad('srgb')
            : profiles.get(outputReference.resourceId);
        if (
          metadata.width !== plan.output.widthPx ||
          metadata.height !== plan.output.heightPx ||
          metadata.bitDepth !== 16 ||
          metadata.colorType !== 2 ||
          metadata.pixelsPerMetreX !== expectedPixelsPerMetre ||
          metadata.pixelsPerMetreY !== expectedPixelsPerMetre ||
          expectedProfile === undefined ||
          iccProfile === undefined ||
          !equalBytes(iccProfile, expectedProfile)
        ) {
          throw new Error('16-bit RGB PNG 二进制验证失败。');
        }
        return {
          kind: 'memory-file',
          bytes,
          mimeType: 'image/png',
          extension: 'png',
          verification: {
            widthPx: metadata.width,
            heightPx: metadata.height,
            ppiX: plan.output.ppi,
            ppiY: plan.output.ppi,
            bitsPerSample: [16, 16, 16],
            colorModel: 'rgb',
            iccBytes: iccProfile.byteLength,
          },
        };
      } finally {
        sixteenBit.delete();
      }
    }

    const sixteenBit = withResolution.cast(vips.BandFormat.ushort).copy({
      interpretation: vips.Interpretation.rgb16,
    });
    try {
      const options = {
        compression: vips.ForeignTiffCompression.deflate,
        predictor: vips.ForeignTiffPredictor.horizontal,
        tile: true,
        tile_width: 256,
        tile_height: 256,
        resunit: vips.ForeignTiffResunit.inch,
        xres: pixelsPerMillimetre,
        yres: pixelsPerMillimetre,
        profile: outputProfilePath,
        keep: vips.ForeignKeep.icc,
        level: 6,
      } as const;
      const expectedProfile =
        outputReference.kind === 'builtin'
          ? vips.Image.profileLoad('srgb')
          : profiles.get(outputReference.resourceId);
      const opfsHandle =
        job.opfsOutputName === undefined ? undefined : await openOpfsOutput(job.opfsOutputName);
      if (opfsHandle !== undefined && job.opfsOutputName !== undefined) {
        const target = new vips.TargetCustom();
        const cancellation =
          job.cancellationBuffer === undefined ? undefined : new Int32Array(job.cancellationBuffer);
        const callbacks = createSeekableTargetCallbacks(
          opfsHandle,
          () => cancellation !== undefined && Atomics.load(cancellation, 0) !== 0,
        );
        target.onWrite = (data) => callbacks.onWrite(data);
        target.onRead = (length) => callbacks.onRead(length);
        target.onSeek = (offset, whence) => callbacks.onSeek(offset, whence);
        target.onEnd = () => callbacks.onEnd();
        try {
          sixteenBit.tiffsaveTarget(target, options);
          opfsHandle.flush();
          const reader = syncFileTiffReader(opfsHandle);
          const metadata = readClassicTiffMetadataFromReader(reader);
          const verification = verifyTiffContract(
            metadata,
            expectedProfile !== undefined,
            expectedProfile !== undefined &&
              readerRangeEquals(reader, metadata.iccProfileRange, expectedProfile),
            plan,
          );
          return {
            kind: 'opfs-file',
            opfsName: job.opfsOutputName,
            byteLength: reader.size,
            mimeType: 'image/tiff',
            extension: 'tif',
            verification,
          };
        } finally {
          target.delete();
          opfsHandle.close();
        }
      }
      if (plan.memory.rgb16Bytes > MAX_MEMORY_TIFF_RAW_BYTES) {
        throw new Error(
          '浏览器不支持同步 OPFS TIFF 输出，且预计 16-bit 栅格超过 512 MiB 内存降级上限。',
        );
      }
      const bytes = sixteenBit.tiffsaveBuffer(options);
      const metadata = readClassicTiffMetadata(bytes);
      const iccProfile = metadata.iccProfile;
      const verification = verifyTiffContract(
        metadata,
        expectedProfile !== undefined,
        expectedProfile !== undefined && equalBytes(iccProfile, expectedProfile),
        plan,
      );
      return {
        kind: 'memory-file',
        bytes,
        mimeType: 'image/tiff',
        extension: 'tif',
        verification,
      };
    } finally {
      sixteenBit.delete();
    }
  } finally {
    withResolution.delete();
    exported.delete();
    flattened.delete();
  }
};

const api: ProfessionalRenderWorkerApi = {
  async render(job, onProgress) {
    report(onProgress, 'validation', 0.02, '正在验证 RenderPlan');
    if (job.plan.colorManagement.workingSpaceId !== 'xyz-d50-float') {
      throw new Error(`Worker 不支持工作空间：${job.plan.colorManagement.workingSpaceId}`);
    }
    const assetBytes = new Map(job.assets.map((asset) => [asset.id, asset.bytes]));
    const profileBytes = new Map(job.profiles.map((profile) => [profile.id, profile.bytes]));
    const vips = await loadVips();
    const runtime = vips as VipsRuntime;
    const handles: VipsImage[] = [];
    const track = (image: VipsImage) => {
      handles.push(image);
      return image;
    };
    const { paths: profilePaths, installed } = installProfiles(runtime, job.profiles);
    try {
      report(onProgress, 'decode-color', 0.12, '正在解码原图并转换到 float XYZ');
      const base = track(
        vips.Image.black(job.plan.output.widthPx, job.plan.output.heightPx, { bands: 4 })
          .cast(vips.BandFormat.float)
          .linear([1, 1, 1, 1], [...D50_XYZ, 1])
          .copy({ interpretation: vips.Interpretation.xyz }),
      );
      const overlays: Array<{ image: VipsImage; x: number; y: number }> = [];
      job.plan.images.forEach((operation, index) => {
        const bytes = assetBytes.get(operation.assetId);
        if (bytes === undefined) throw new Error(`Worker 缺少原始图片：${operation.assetId}`);
        const overlay = buildImageOverlay(
          vips,
          operation,
          bytes,
          profilePaths,
          job.plan.output.widthPx,
          job.plan.output.heightPx,
          job.plan.colorManagement,
          track,
        );
        if (overlay !== undefined) overlays.push(overlay);
        report(
          onProgress,
          'decode-color',
          0.12 + ((index + 1) / Math.max(1, job.plan.images.length)) * 0.38,
          `正在处理图片 ${index + 1}/${job.plan.images.length}`,
        );
      });
      job.plan.cropMarks.forEach((mark) => overlays.push(markOverlay(vips, mark, track)));
      report(onProgress, 'composition', 0.55, '正在合成图片与裁切标记');
      const composed =
        overlays.length === 0
          ? base
          : track(
              base.composite(
                overlays.map((overlay) => overlay.image),
                overlays.map(() => vips.BlendMode.over),
                {
                  x: overlays.map((overlay) => overlay.x),
                  y: overlays.map((overlay) => overlay.y),
                  compositing_space: vips.Interpretation.xyz,
                  premultiplied: false,
                },
              ),
            );
      report(onProgress, 'encoding', 0.72, `正在编码 ${job.plan.output.format.toUpperCase()}`);
      composed.onProgress = (percent) =>
        report(onProgress, 'encoding', 0.72 + (percent / 100) * 0.18, `编码中 ${percent}%`);
      const result = await encodeResult(vips, composed, job, profilePaths, profileBytes);
      report(
        onProgress,
        'verification',
        0.94,
        result.kind === 'pdf-raster'
          ? 'PDF 栅格已验证，正在封装物理页面'
          : '正在进行二进制元数据验证',
      );
      if (result.kind !== 'pdf-raster') report(onProgress, 'delivery', 1, '导出文件已通过验证');
      return result.kind === 'opfs-file' ? result : transfer(result, [result.bytes.buffer]);
    } finally {
      [...handles].reverse().forEach((image) => {
        if (!image.isDeleted()) image.delete();
      });
      installed.forEach((path) => {
        try {
          runtime.FS.unlink(path);
        } catch {
          // The worker is disposable; cleanup failure must not replace render diagnostics.
        }
      });
    }
  },
};

expose(api);
