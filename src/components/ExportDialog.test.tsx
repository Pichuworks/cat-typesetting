import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { replaceExportFormat } from '@/app/commands/project-commands';
import { makeProject } from '../tests/builders';
import { ExportDialog } from './ExportDialog';

const renderDialog = (project = makeProject()) => {
  const onChangeFormat = vi.fn();
  const onChangePpi = vi.fn();
  const onChangePpiThresholds = vi.fn();
  const onChangeRange = vi.fn();
  const onChangeOutputProfile = vi.fn();
  render(
    <ExportDialog
      project={project}
      onChangeFormat={onChangeFormat}
      onChangePpi={onChangePpi}
      onChangePpiThresholds={onChangePpiThresholds}
      onChangeRange={onChangeRange}
      onChangeOutputProfile={onChangeOutputProfile}
      onProgress={vi.fn()}
      onClose={vi.fn()}
    />,
  );
  return {
    onChangeFormat,
    onChangePpi,
    onChangePpiThresholds,
    onChangeRange,
    onChangeOutputProfile,
  };
};

test('shows deterministic physical, pixel, PPI and memory preflight facts', () => {
  renderDialog();

  expect(screen.getByRole('dialog', { name: '导出拼版文件' })).toBeTruthy();
  expect(screen.getByText('4819 × 6874 px')).toBeTruthy();
  expect(screen.getByText('低有效 PPI 图片').parentElement?.textContent).toContain('0 项');
  expect(screen.getByText('进入质量警告区').parentElement?.textContent).toContain('0 项');
  expect(screen.getByText('预计峰值内存').parentElement?.textContent).toContain('预算内');
  expect(screen.getByText('编码器').parentElement?.textContent).toContain(
    'JPEG · 当前浏览器不支持',
  );
  expect(screen.getByText('编码器').parentElement?.textContent).toContain('cross-origin-isolation');
  expect(screen.getByText('未填满出血').parentElement?.textContent).toContain('0 项');
  expect(screen.getByText('下游打印建议').parentElement?.textContent).toContain(
    'Epson Print Layout / A4 / 竖向 / 有边距 / Printable Box 栅格画布 / 实际尺寸（100%）',
  );
  expect(screen.getByText('打印配方一致性').parentElement?.textContent).toContain(
    '当前导出与打印配置一致',
  );
});

test('derives Fiery guidance from the active paper, orientation, border and scaling recipe', () => {
  const project = makeProject();
  project.printProfile = {
    ...project.printProfile,
    paper: { id: 'iso-a3', name: 'A3', widthMm: 297, heightMm: 420 },
    workflow: { application: 'fiery', controller: 'Command WorkStation' },
    orientation: 'landscape',
    condition: { ...project.printProfile.condition, borderless: true },
    outputRecipe: { canvas: 'full-sheet-pdf', downstreamScaling: 'none' },
  };
  renderDialog(project);

  expect(screen.getByText('下游打印建议').parentElement?.textContent).toContain(
    'Fiery · Command WorkStation / A3 / 横向 / 无边距 / Paper Box 整页 PDF / 不缩放',
  );
});

test('commits only ordered effective-PPI thresholds', () => {
  const { onChangePpiThresholds } = renderDialog();
  const normal = screen.getByRole('spinbutton', { name: '正常起点' });
  fireEvent.change(normal, { target: { value: '580' } });
  fireEvent.blur(normal);
  expect(onChangePpiThresholds).toHaveBeenCalledWith({ high: 600, normal: 580, low: 200 });

  fireEvent.change(normal, { target: { value: '700' } });
  fireEvent.blur(normal);
  expect(onChangePpiThresholds).toHaveBeenCalledTimes(1);
  expect((normal as HTMLInputElement).valueAsNumber).toBe(300);
});

test('offers only available RGB profiles for PNG/TIFF output', () => {
  const project = replaceExportFormat(makeProject(), 'tiff');
  project.profiles.push({
    id: 'gray-profile',
    name: 'Gray profile',
    sha256: 'b'.repeat(64),
    byteLength: 256,
    colorSpace: 'gray',
    relinkState: 'linked',
    blobKey: 'profile:gray',
  });
  const { onChangeOutputProfile } = renderDialog(project);
  const select = screen.getByRole('combobox', { name: 'RGB 输出 ICC' });
  expect(select).toBeTruthy();
  expect(screen.getByRole('option', { name: 'Gray profile · GRAY' })).toHaveProperty(
    'disabled',
    true,
  );
  fireEvent.change(select, { target: { value: 'profile-1' } });
  expect(onChangeOutputProfile).toHaveBeenCalledWith('profile-1');
});

test('reports low-PPI and Printable Box preflight failures without hiding export settings', () => {
  const project = makeProject();
  project.assets[0] = { ...project.assets[0]!, widthPx: 800, heightPx: 1200 };
  project.items[0] = {
    ...project.items[0]!,
    trimBoxMm: { x: 3, y: 3, width: 100, height: 148 },
    placement: { ...project.items[0]!.placement!, bleedMode: 'trim-only' },
  };
  renderDialog(project);

  expect(screen.getByText('低有效 PPI 图片').parentElement?.textContent).toContain('1 项');
  expect(screen.getByText('进入质量警告区').parentElement?.textContent).toContain('1 项');
  expect(screen.getByText('超出 Imposition Box').parentElement?.textContent).toContain('1 项');
  expect(screen.getByText('超出 Printable Box').parentElement?.textContent).toContain('1 项');
  expect(screen.getByText('未填满出血').parentElement?.textContent).toContain('1 项');
  expect(screen.getByText(/校准后出血范围超出 Printable Box/)).toBeTruthy();
  expect(screen.getByText('加工可行性').parentElement?.textContent).toContain('存在加工错误');
  expect(screen.getByRole('button', { name: '开始导出' })).toHaveProperty('disabled', true);
});

test('warns when a manual export override conflicts with the print profile recipe', () => {
  const project = makeProject();
  project.export.range = 'paper-box';
  renderDialog(project);

  const row = screen.getByText('打印配方一致性').parentElement;
  expect(row?.textContent).toContain(
    '不一致 · 当前 JPEG / Paper Box；配置期望 JPEG/PNG/TIFF / Printable Box',
  );
  expect(row?.getAttribute('data-warning')).toBe('true');
});

test('updates format and PPI controls and blocks unsafe peak-memory jobs', () => {
  const project = makeProject();
  project.export.ppi = 1200;
  const { onChangeFormat, onChangePpi, onChangeRange } = renderDialog(project);

  fireEvent.change(screen.getByLabelText('格式'), { target: { value: 'tiff' } });
  fireEvent.change(screen.getByLabelText('格式'), { target: { value: 'png' } });
  fireEvent.change(screen.getByLabelText('格式'), { target: { value: 'pdf' } });
  fireEvent.change(screen.getByLabelText('导出 PPI'), { target: { value: '900' } });
  fireEvent.change(screen.getByLabelText('导出范围'), { target: { value: 'paper-box' } });
  expect(onChangeFormat).toHaveBeenCalledWith('tiff');
  expect(onChangeFormat).toHaveBeenCalledWith('png');
  expect(onChangeFormat).toHaveBeenCalledWith('pdf');
  expect(onChangePpi).toHaveBeenCalledWith(900);
  expect(onChangeRange).toHaveBeenCalledWith('paper-box');

  const start = screen.getByRole('button', { name: '开始导出' });
  expect((start as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByText('预计峰值内存').parentElement?.textContent).toContain(
    '超过保守浏览器预算',
  );
});

test('states the first-stage PDF color-management boundary honestly', () => {
  renderDialog(replaceExportFormat(makeProject(), 'pdf'));
  expect(screen.getByText('float XYZ D50 → 8-bit sRGB 栅格（无 PDF OutputIntent）')).toBeTruthy();
});
