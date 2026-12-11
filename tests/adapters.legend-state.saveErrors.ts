import * as legendStateV3 from '@legendapp/state-v3';
import { synced } from '@legendapp/state-v3/sync';

const wait = (milliseconds: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

/**
 * `{ retry: { times: 0 } }` where a failed save sets the sync state's `error` only when
 * retries are asked for, else nothing. The 3.0.0-alpha releases and 3.0.0-beta.0 drop the
 * rejection of a save made without `retry` (`savedPromise.catch(() => ...)` in `sync.mjs`);
 * 3.0.0-beta.1 calls `onError` there. Found out by a failed save, as the module loads.
 */
export const retryWhereSaveErrorsNeedIt: object = await (async () => {
  const probe$ = legendStateV3.observable(
    synced({
      initial: { count: 0 },
      get: () => ({ count: 0 }),
      set: () => Promise.reject(new Error('offline')),
    }),
  );
  probe$.get();
  await wait(5);
  probe$.count.set(1);
  await wait(20);
  return legendStateV3.syncState(probe$).error.peek() === undefined ? { retry: { times: 0 } } : {};
})();
