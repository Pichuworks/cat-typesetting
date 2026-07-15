import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { App } from './App';

test('renders the accessible initialization status', () => {
  render(<App />);

  const main = screen.getByRole('main', { name: 'Print Imposition Studio' });
  expect(main.textContent).toBe('正在初始化 Print Imposition Studio…');
});

test('renders the initialization status independently', () => {
  render(<App />);

  const main = screen.getByRole('main', { name: 'Print Imposition Studio' });
  expect(main.textContent).toBe('正在初始化 Print Imposition Studio…');
});
