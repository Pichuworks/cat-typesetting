import { describe, expect, test } from 'vitest';
import {
  paperToPrintablePoint,
  paperToPrintableRect,
  printableToPaperPoint,
  printableToPaperRect,
} from './coordinates';

const printable = { x: 3, y: 5, width: 204, height: 287 };

describe('Paper-global and Printable-local coordinates', () => {
  test('translates points without changing units', () => {
    expect(paperToPrintablePoint({ x: 24.5, y: 33 }, printable)).toEqual({
      x: 21.5,
      y: 28,
    });
    expect(printableToPaperPoint({ x: 21.5, y: 28 }, printable)).toEqual({
      x: 24.5,
      y: 33,
    });
  });

  test('translates rectangle origins and preserves dimensions', () => {
    const paperRect = { x: 24.5, y: 33, width: 155, height: 225 };
    const localRect = { x: 21.5, y: 28, width: 155, height: 225 };
    expect(paperToPrintableRect(paperRect, printable)).toEqual(localRect);
    expect(printableToPaperRect(localRect, printable)).toEqual(paperRect);
  });
});
