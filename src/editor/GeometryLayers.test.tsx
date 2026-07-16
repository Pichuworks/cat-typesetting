import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { createDefaultProject } from '@/app/default-project';
import { makeProject } from '../tests/builders';
import { GeometryLayers } from './GeometryLayers';

test('renders physical boxes and independent shared crop-mark geometry', () => {
  const project = createDefaultProject();
  const item = project.items[0]!;
  const { container } = render(
    <svg>
      <GeometryLayers
        project={project}
        layers={{ trim: true, bleed: true, safe: true, marks: true, guides: true }}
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

test('clips a fill-mode runtime preview to its bleed box without persisting the URL', () => {
  const project = makeProject();
  const { container } = render(
    <svg>
      <GeometryLayers
        project={project}
        previewUrls={{ 'asset-1': 'blob:preview-1' }}
        layers={{ trim: true, bleed: true, safe: true, marks: false, guides: true }}
        selectedItemIds={[]}
        imageEditItemId={undefined}
      />
    </svg>,
  );

  const image = container.querySelector('.item-preview');
  const clip = container.querySelector('clipPath rect');
  expect(image?.getAttribute('href')).toBe('blob:preview-1');
  expect(image?.getAttribute('preserveAspectRatio')).toBe('xMidYMid slice');
  expect(image?.getAttribute('clip-path')).toContain('image-clip-item-1');
  expect(image?.getAttribute('x')).toBe('7');
  expect(image?.getAttribute('y')).toBe('7');
  expect(image?.getAttribute('width')).toBe('106');
  expect(image?.getAttribute('height')).toBe('154');
  expect(clip?.getAttribute('x')).toBe('7');
  expect(clip?.getAttribute('y')).toBe('7');
  expect(clip?.getAttribute('width')).toBe('106');
  expect(clip?.getAttribute('height')).toBe('154');
  expect(JSON.stringify(project)).not.toContain('blob:preview-1');
});
