import { useRef } from 'react';
import type { Point2d } from './viewport-transform';

export interface PointerTransactionCallbacks {
  begin: () => void;
  update: (deltaMm: Point2d, totalDeltaMm: Point2d) => void;
  commit: () => void;
  cancel: () => void;
}

export function usePointerTransaction(callbacks: PointerTransactionCallbacks) {
  const state = useRef<{ pointerId: number; startMm: Point2d; lastMm: Point2d } | undefined>(
    undefined,
  );
  return {
    active: () => state.current !== undefined,
    start(pointerId: number, pointMm: Point2d) {
      callbacks.begin();
      state.current = { pointerId, startMm: pointMm, lastMm: pointMm };
    },
    move(pointerId: number, pointMm: Point2d) {
      const current = state.current;
      if (current === undefined || current.pointerId !== pointerId) return;
      callbacks.update(
        { x: pointMm.x - current.lastMm.x, y: pointMm.y - current.lastMm.y },
        { x: pointMm.x - current.startMm.x, y: pointMm.y - current.startMm.y },
      );
      current.lastMm = pointMm;
    },
    commit(pointerId: number) {
      if (state.current?.pointerId !== pointerId) return;
      state.current = undefined;
      callbacks.commit();
    },
    cancel() {
      if (state.current === undefined) return;
      state.current = undefined;
      callbacks.cancel();
    },
  };
}
