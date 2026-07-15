import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { createDefaultProject } from '@/app/default-project';
import { GeometryLayers } from './GeometryLayers';

test('renders physical boxes and independent shared crop-mark geometry', () => {
  const project = createDefaultProject();
  const item = project.items[0]!;
  const { container } = render(
    <svg>
      <GeometryLayers
        project={project}
        layers={{ trim: true, bleed: true, safe: true, marks: true }}
        selectedItemIds={[item.id]}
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
