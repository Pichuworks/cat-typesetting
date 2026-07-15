import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { App } from './App';

test('renders the accessible imaging engine diagnostic', () => {
  render(<App />);

  expect(screen.getByRole('main', { name: 'Print Imposition Studio' })).toBeTruthy();
  expect(screen.getByRole('heading', { name: '专业影像引擎' })).toBeTruthy();
  expect(screen.getByRole('button', { name: /运行影像引擎检测/ })).toBeTruthy();
  expect(screen.getByRole('status').textContent).toContain('尚未检测');
});
