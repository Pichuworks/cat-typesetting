import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { App } from './App';

test('renders the accessible studio shell', () => {
  render(<App />);

  expect(screen.getByRole('main', { name: 'Print Imposition Studio' })).toBeTruthy();
  expect(screen.getByRole('region', { name: '拼版画布' })).toBeTruthy();
  expect(screen.getByRole('button', { name: '导出' })).toBeTruthy();
});
