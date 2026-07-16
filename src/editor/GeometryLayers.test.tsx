import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { createDefaultProject } from '@/app/default-project';
import { makeProject } from '../tests/builders';
import { buildRenderPlan } from '@/rendering';
import { GeometryLayers } from './GeometryLayers';

test('renders physical boxes and independent shared crop-mark geometry', () => {
  const project = createDefaultProject();
  const item = project.items[0]!;
  const { container } = render(
    <svg>
      <GeometryLayers
        project={project}
        layers={{
          printable: true,
          quality: true,
          imposition: true,
          trim: true,
          bleed: true,
          safe: true,
          marks: true,
          guides: true,
        }}
        selectedItemIds={[item.id]}
        imageEditItemId={undefined}
      />
    </svg>,
  );

  expect(screen.getByTestId(`product-${item.id}`).getAttribute('data-selected')).toBe('true');
  expect(container.querySelectorAll('.trim-box')).toHaveLength(1);
  expect(container.querySelectorAll('.bleed-box')).toHaveLength(1);
  expect(container.querySelectorAll('.safe-box')).toHaveLength(1);
  expect(screen.getByTestId('crop-marks').querySelectorAll('line').length).toBeGreaterThan(0);
  expect(container.querySelector('.crop-mark')?.getAttribute('stroke-linecap')).toBe('butt');
});

test('previews the same Imposition-bounded crop-mark set consumed by RenderPlan', () => {
  const project = createDefaultProject();
  project.impositionInsetsMm = { top: 17, right: 17, bottom: 17, left: 17 };
  project.items[0]!.trimBoxMm = { x: 21, y: 30, width: 100, height: 148 };
  const plan = buildRenderPlan(project);
  const { container } = render(
    <svg>
      <GeometryLayers
        project={project}
        layers={{
          printable: true,
          quality: true,
          imposition: true,
          trim: true,
          bleed: true,
          safe: true,
          marks: true,
          guides: true,
        }}
        selectedItemIds={[]}
        imageEditItemId={undefined}
      />
    </svg>,
  );

  expect(container.querySelectorAll('.crop-mark')).toHaveLength(plan.cropMarks.length);
  expect(plan.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
    'CROP_MARK_OUTSIDE_IMPOSITION_BOX',
  );
});

test('clips a fill-mode runtime preview to its bleed box without persisting the URL', () => {
  const project = makeProject();
  const { container } = render(
    <svg>
      <GeometryLayers
        project={project}
        previewUrls={{ 'asset-1': 'blob:preview-1' }}
        layers={{
          printable: true,
          quality: true,
          imposition: true,
          trim: true,
          bleed: true,
          safe: true,
          marks: false,
          guides: true,
        }}
        selectedItemIds={[]}
        imageEditItemId={undefined}
      />
    </svg>,
  );

  const image = container.querySelector('.item-preview');
  const clip = container.querySelector('clipPath rect');
  expect(image?.getAttribute('href')).toBe('blob:preview-1');
  expect(image?.getAttribute('preserveAspectRatio')).toBe('none');
  expect(container.querySelector('.item-preview-clip')?.getAttribute('clip-path')).toContain(
    'image-clip-item-1',
  );
  expect(image?.getAttribute('x')).toBe('0');
  expect(image?.getAttribute('y')).toBe('0');
  expect(image?.getAttribute('width')).toBe('2400');
  expect(image?.getAttribute('height')).toBe('3600');
  expect(image?.getAttribute('transform')).toMatch(/^matrix\(/);
  expect(clip?.getAttribute('x')).toBe('7');
  expect(clip?.getAttribute('y')).toBe('7');
  expect(clip?.getAttribute('width')).toBe('106');
  expect(clip?.getAttribute('height')).toBe('154');
  expect(JSON.stringify(project)).not.toContain('blob:preview-1');
});

test('shows the complete source crop map and four crop handles in image-edit mode', () => {
  const project = makeProject();
  const item = project.items[0]!;
  item.placement = {
    ...item.placement!,
    crop: { x: 0.1, y: 0.2, width: 0.5, height: 0.4 },
  };
  const { container } = render(
    <svg>
      <GeometryLayers
        project={project}
        previewUrls={{ 'asset-1': 'blob:preview-1' }}
        layers={{
          printable: true,
          quality: true,
          imposition: true,
          trim: true,
          bleed: true,
          safe: true,
          marks: false,
          guides: true,
        }}
        selectedItemIds={[item.id]}
        imageEditItemId={item.id}
      />
    </svg>,
  );

  expect(container.querySelector('.image-crop-source-preview')).not.toBeNull();
  expect(container.querySelector('.image-crop-window')).not.toBeNull();
  expect(screen.getByTestId(`crop-move-target-${item.id}`)).toBeTruthy();
  expect(
    screen.getByTestId(`crop-resize-handles-${item.id}`).querySelectorAll('circle'),
  ).toHaveLength(8);
});

test('hides workspace boundary layers independently from the project model', () => {
  const project = createDefaultProject();
  const { container } = render(
    <svg>
      <GeometryLayers
        project={project}
        layers={{
          printable: false,
          quality: false,
          imposition: false,
          trim: true,
          bleed: true,
          safe: true,
          marks: true,
          guides: true,
        }}
        selectedItemIds={[]}
        imageEditItemId={undefined}
      />
    </svg>,
  );

  expect(container.querySelector('[data-layer="paper"]')).not.toBeNull();
  expect(container.querySelector('[data-layer="printable"]')).toBeNull();
  expect(container.querySelector('[data-layer="quality"]')).toBeNull();
  expect(container.querySelector('[data-layer="imposition"]')).toBeNull();
  expect(project.printProfile.paper.widthMm).toBe(210);
});
