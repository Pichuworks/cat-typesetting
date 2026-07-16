import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { makeProject } from '../tests/builders';
import { StatusBar } from './StatusBar';

const fitStatus = () => screen.getByText(/几何与加工可用|几何不可行|加工条件不足/);

test('shows live geometric and processing feasibility instead of a fixed success', () => {
  const ready = makeProject();
  ready.cropMarks.enabled = false;
  const view = render(<StatusBar project={ready} />);
  expect(fitStatus().textContent).toContain('几何与加工可用');
  expect(fitStatus().getAttribute('data-geometric-fit')).toBe('true');
  expect(fitStatus().getAttribute('data-processing-fit')).toBe('true');

  const processingFailure = makeProject();
  view.rerender(<StatusBar project={processingFailure} />);
  expect(fitStatus().textContent).toContain('加工条件不足');
  expect(fitStatus().getAttribute('data-geometric-fit')).toBe('true');
  expect(fitStatus().getAttribute('data-processing-fit')).toBe('false');

  const geometryFailure = makeProject();
  geometryFailure.cropMarks.enabled = false;
  geometryFailure.printProfile.userSafetyInsetsMm = { top: 5, right: 5, bottom: 5, left: 5 };
  view.rerender(<StatusBar project={geometryFailure} />);
  expect(fitStatus().textContent).toContain('几何不可行');
  expect(fitStatus().getAttribute('data-geometric-fit')).toBe('false');
  expect(fitStatus().getAttribute('data-processing-fit')).toBe('false');
});
