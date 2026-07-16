import { render } from '@testing-library/react';
import { expect, test } from 'vitest';
import { CanvasRulers } from './CanvasRulers';

test('positions horizontal and vertical ruler ticks from the same CSS millimetre scale', () => {
  const { container, rerender } = render(
    <CanvasRulers widthMm={30} heightMm={40} cssPxPerMm={2} />,
  );
  const horizontalTen = container.querySelector('.ruler--horizontal [data-mm="10"]');
  const verticalTwenty = container.querySelector('.ruler--vertical [data-mm="20"]');
  expect((horizontalTen as HTMLElement | null)?.style.left).toBe('20px');
  expect((verticalTwenty as HTMLElement | null)?.style.top).toBe('40px');
  expect(horizontalTen?.textContent).toBe('10');

  rerender(<CanvasRulers widthMm={30} heightMm={40} cssPxPerMm={2.2} />);
  expect(
    container.querySelector<HTMLElement>('.ruler--horizontal [data-mm="10"]')?.style.left,
  ).toBe('22px');
});
