import { afterEach, expect, test, vi } from 'vitest';
import { makeProject } from '../tests/builders';
import {
  bindProjectAutosaveToPageLifecycle,
  createProjectAutosave,
  PersistenceError,
  type AutosaveVisibilityTarget,
} from './autosave';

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

test('flushes the newest pending project when the document becomes hidden', async () => {
  vi.useFakeTimers();
  const save = vi
    .fn<(project: ReturnType<typeof makeProject>) => Promise<void>>()
    .mockResolvedValue();
  const visibility = new EventTarget() as EventTarget & AutosaveVisibilityTarget;
  Object.defineProperty(visibility, 'visibilityState', { configurable: true, value: 'visible' });
  const page = new EventTarget();
  const autosave = createProjectAutosave({ save });
  const unbind = bindProjectAutosaveToPageLifecycle(autosave, { visibility, page });
  autosave.schedule({ ...makeProject(), name: 'Hidden latest' });

  visibility.dispatchEvent(new Event('visibilitychange'));
  await Promise.resolve();
  expect(save).not.toHaveBeenCalled();

  Object.defineProperty(visibility, 'visibilityState', { configurable: true, value: 'hidden' });
  visibility.dispatchEvent(new Event('visibilitychange'));
  await vi.waitFor(() => expect(save).toHaveBeenCalledOnce());
  expect(save.mock.calls[0]?.[0].name).toBe('Hidden latest');
  expect(autosave.isPending()).toBe(false);
  unbind();
});

test('flushes on pagehide and stops listening after unbind', async () => {
  vi.useFakeTimers();
  const save = vi
    .fn<(project: ReturnType<typeof makeProject>) => Promise<void>>()
    .mockResolvedValue();
  const visibility = new EventTarget() as EventTarget & AutosaveVisibilityTarget;
  Object.defineProperty(visibility, 'visibilityState', { configurable: true, value: 'visible' });
  const page = new EventTarget();
  const autosave = createProjectAutosave({ save });
  const unbind = bindProjectAutosaveToPageLifecycle(autosave, { visibility, page });
  autosave.schedule({ ...makeProject(), name: 'Leaving' });

  page.dispatchEvent(new Event('pagehide'));
  await vi.waitFor(() => expect(save).toHaveBeenCalledOnce());
  expect(save.mock.calls[0]?.[0].name).toBe('Leaving');

  unbind();
  autosave.schedule({ ...makeProject(), name: 'After unbind' });
  page.dispatchEvent(new Event('pagehide'));
  await Promise.resolve();
  expect(save).toHaveBeenCalledOnce();
  autosave.cancel();
});
