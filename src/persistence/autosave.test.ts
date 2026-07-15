import { afterEach, expect, test, vi } from 'vitest';
import { makeProject } from '../tests/builders';
import { createProjectAutosave, PersistenceError } from './autosave';

afterEach(() => {
  vi.useRealTimers();
});

test('debounces saves and flushes the newest validated project', async () => {
  vi.useFakeTimers();
  const save = vi
    .fn<(project: ReturnType<typeof makeProject>) => Promise<void>>()
    .mockResolvedValue();
  const autosave = createProjectAutosave({ save });
  autosave.schedule(makeProject());
  autosave.schedule({ ...makeProject(), name: 'Latest' });
  await vi.advanceTimersByTimeAsync(749);
  expect(save).not.toHaveBeenCalled();
  await autosave.flush();
  expect(save).toHaveBeenCalledOnce();
  expect(save.mock.calls[0]?.[0].name).toBe('Latest');
  expect(autosave.isPending()).toBe(false);
});

test('cancels a pending save when replacing a project', async () => {
  vi.useFakeTimers();
  const save = vi
    .fn<(project: ReturnType<typeof makeProject>) => Promise<void>>()
    .mockResolvedValue();
  const autosave = createProjectAutosave({ save });
  autosave.schedule(makeProject());
  autosave.cancel();
  await vi.advanceTimersByTimeAsync(1000);
  expect(save).not.toHaveBeenCalled();
});

test('surfaces save failures without mutating the scheduled project', async () => {
  const project = makeProject();
  const onError = vi.fn();
  const autosave = createProjectAutosave({
    save: vi.fn().mockRejectedValue(new Error('quota')),
    onError,
  });
  autosave.schedule(project);
  await expect(autosave.flush()).rejects.toBeInstanceOf(PersistenceError);
  expect(project).toEqual(makeProject());
  expect(onError).toHaveBeenCalledOnce();
});

test('flush waits for a save already started by the debounce timer', async () => {
  vi.useFakeTimers();
  let resolveSave: (() => void) | undefined;
  const save = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        resolveSave = resolve;
      }),
  );
  const autosave = createProjectAutosave({ save });
  autosave.schedule(makeProject());
  await vi.advanceTimersByTimeAsync(750);
  expect(save).toHaveBeenCalledOnce();
  expect(autosave.isPending()).toBe(true);
  let flushed = false;
  const flushPromise = autosave.flush().then(() => {
    flushed = true;
  });
  await Promise.resolve();
  expect(flushed).toBe(false);
  resolveSave?.();
  await flushPromise;
  expect(flushed).toBe(true);
  expect(autosave.isPending()).toBe(false);
});
