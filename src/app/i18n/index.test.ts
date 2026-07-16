import { describe, expect, test } from 'vitest';
import type { ProfessionalRenderProgressDetail } from '@/export/professional-render.types';
import { renderProgressMessage } from './index';

describe('renderProgressMessage', () => {
  test.each<[ProfessionalRenderProgressDetail, string]>([
    [{ kind: 'validation' }, '正在验证 RenderPlan'],
    [{ kind: 'resource-loading' }, '正在读取本地原图与 ICC'],
    [{ kind: 'decode-color' }, '正在解码原图并转换到 float XYZ'],
    [{ kind: 'image', current: 2, total: 5 }, '正在处理图片 2/5'],
    [{ kind: 'composition' }, '正在合成图片与裁切标记'],
    [{ kind: 'encoding', format: 'tiff' }, '正在编码 TIFF'],
    [{ kind: 'encoding-progress', percent: 64 }, '编码中 64%'],
    [{ kind: 'pdf-raster-verification' }, 'PDF 栅格已验证，正在封装物理页面'],
    [{ kind: 'binary-verification' }, '正在进行二进制元数据验证'],
    [{ kind: 'file-verified' }, '导出文件已通过验证'],
    [{ kind: 'pdf-verified' }, 'PDF 物理页面已通过验证'],
  ])('formats $kind', (detail, expected) => {
    expect(renderProgressMessage(detail)).toBe(expected);
  });
});
