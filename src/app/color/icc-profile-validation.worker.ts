import { expose } from 'comlink';
import { loadVips, type VipsModule } from '@/export/vips-loader';
import { inspectIccProfileBytes } from './icc-profile-binary';
import type {
  IccProfileValidationResult,
  IccProfileValidationWorkerApi,
} from './icc-profile-validation.types';

type VipsRuntime = VipsModule & {
  FS: {
    writeFile(path: string, data: Uint8Array): void;
    unlink(path: string): void;
  };
};

const api: IccProfileValidationWorkerApi = {
  async validate(bytes): Promise<IccProfileValidationResult> {
    const header = inspectIccProfileBytes(bytes);
    const vips = (await loadVips()) as VipsRuntime;
    const path = '/candidate-profile.icc';
    vips.FS.writeFile(path, bytes);
    let source: ReturnType<VipsModule['Image']['newFromMemory']> | undefined;
    let transformed: ReturnType<NonNullable<typeof source>['iccTransform']> | undefined;
    try {
      const loaded = vips.Image.profileLoad(path);
      if (loaded.byteLength === 0) throw new Error('LittleCMS 未能读取 ICC 配置');
      source = vips.Image.newFromMemory(
        new Uint8Array([128, 64, 32]),
        1,
        1,
        3,
        vips.BandFormat.uchar,
      ).copy({ interpretation: vips.Interpretation.srgb });
      source.setBlob('icc-profile-data', vips.Image.profileLoad('srgb'));
      transformed = source.iccTransform(path, {
        embedded: true,
        intent: vips.Intent.relative,
        black_point_compensation: true,
        depth: 16,
      });
      if (transformed.width !== 1 || transformed.height !== 1 || transformed.bands < 1) {
        throw new Error('LittleCMS ICC 变换结果无效');
      }
      return {
        colorSpace: header.colorSpace,
        profileBytes: loaded.byteLength,
        outputBands: transformed.bands,
        engineVersion: String(vips.version()),
      };
    } catch (error) {
      throw new Error(
        `LittleCMS 无法使用该 ICC 配置：${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      transformed?.delete();
      source?.delete();
      try {
        vips.FS.unlink(path);
      } catch {
        // The worker is disposable; preserve the validation result or original error.
      }
    }
  },
};

expose(api);
