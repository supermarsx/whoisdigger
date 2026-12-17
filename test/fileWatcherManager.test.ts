import { FileWatcherManager, type WatchFn } from '../app/ts/utils/fileWatcher';

test('replaces existing watcher', async () => {
  const closeFirst = jest.fn();
  const closeSecond = jest.fn();
  const watchFn: WatchFn = jest
    .fn()
    .mockResolvedValueOnce({ close: closeFirst })
    .mockResolvedValueOnce({ close: closeSecond });

  const mgr = new FileWatcherManager(watchFn);
  await mgr.watch('a', '/tmp/1', {}, () => {});
  await mgr.watch('a', '/tmp/2', {}, () => {});

  expect(closeFirst).toHaveBeenCalled();
  mgr.close();
  expect(closeSecond).toHaveBeenCalled();
});

test('a late registration cannot replace the current file watcher', async () => {
  const closeFirst = jest.fn();
  const closeSecond = jest.fn();
  let resolveFirst!: (watcher: { close: () => void }) => void;
  const first = new Promise<{ close: () => void }>((resolve) => {
    resolveFirst = resolve;
  });
  const watchFn = jest.fn().mockReturnValueOnce(first).mockResolvedValueOnce({
    close: closeSecond
  });
  const oldEvent = jest.fn();
  const currentEvent = jest.fn();
  const manager = new FileWatcherManager(watchFn);

  const firstRegistration = manager.watch('a', '/tmp/1', {}, oldEvent);
  await manager.watch('a', '/tmp/2', {}, currentEvent);
  resolveFirst({ close: closeFirst });
  await firstRegistration;

  const change = { event: 'change', filename: null };
  watchFn.mock.calls[0][3](change);
  watchFn.mock.calls[1][3](change);
  expect(oldEvent).not.toHaveBeenCalled();
  expect(currentEvent).toHaveBeenCalledWith(change);
  expect(closeFirst).toHaveBeenCalledTimes(1);
  expect(closeSecond).not.toHaveBeenCalled();
  manager.close();
  expect(closeSecond).toHaveBeenCalledTimes(1);
});

test('closing a pending watch prevents later events and closes its handle', async () => {
  const close = jest.fn();
  let resolve!: (watcher: { close: () => void }) => void;
  const deferred = new Promise<{ close: () => void }>((done) => {
    resolve = done;
  });
  const watchFn = jest.fn().mockReturnValue(deferred);
  const event = jest.fn();
  const manager = new FileWatcherManager(watchFn);

  const registration = manager.watch('a', '/tmp/1', {}, event);
  manager.close();
  resolve({ close });
  await registration;

  watchFn.mock.calls[0][3]({ event: 'change', filename: null });
  expect(close).toHaveBeenCalledTimes(1);
  expect(event).not.toHaveBeenCalled();
});
