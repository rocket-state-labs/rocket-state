/**
 * What Rocket State promises, asked of the engine this file runs on.
 *
 * It uses nothing but the library and plain JavaScript, so the very same checks run in
 * Node (from `check.mjs`, where they must all pass before anything else is tried) and
 * inside the React Native app on Hermes. A check that passes in Node and fails in the
 * app is therefore a difference between the two engines.
 */
import { launchPods, liftoff, origin, persist, pod, restorePods, satellite } from 'rocket-state';
import { asyncPod, onCancel } from 'rocket-state/async';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';
import { reducerPod } from 'rocket-state/reducer';

function expectEqual(actual, expected, what) {
  const actualText = JSON.stringify(actual);
  const expectedText = JSON.stringify(expected);
  if (actualText !== expectedText) {
    throw new Error(`${what}: expected ${expectedText}, got ${actualText}`);
  }
}

function expectTrue(condition, what) {
  if (condition !== true) {
    throw new Error(`${what}: expected true, got ${String(condition)}`);
  }
}

function expectThrows(work, messagePart, what) {
  try {
    work();
  } catch (error) {
    if (!String(error.message).includes(messagePart)) {
      throw new Error(`${what}: threw "${error.message}", expected "${messagePart}"`);
    }
    return;
  }
  throw new Error(`${what}: did not throw`);
}

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

/** Storage whose every answer is a Promise, as React Native's AsyncStorage gives. */
export function createAsyncMemoryStorage() {
  const stored = new Map();
  return {
    stored,
    getItem: (key) => Promise.resolve(stored.has(key) ? stored.get(key) : null),
    setItem: (key, value) => {
      stored.set(key, value);
      return Promise.resolve();
    },
  };
}

const ENGINE_CHECKS = [
  [
    'a pod stores a value, and a child pod is the same pod every time',
    () => {
      const state$ = pod({ user: { name: 'Ada' }, count: 1 });
      expectEqual(state$.user.name.get(), 'Ada', 'child value');
      expectTrue(state$.user === state$.user, 'object child pod');
      expectTrue(state$.count === state$.count, 'leaf child pod');
      state$.count.set((count) => count + 1);
      expectEqual(state$.count.get(), 2, 'after an updater function');
    },
  ],
  [
    'a write gives the changed branch a new object and keeps the others',
    () => {
      const state$ = pod({ user: { name: 'Ada' }, settings: { theme: 'dark' } });
      const before = state$.get();
      state$.user.name.set('Grace');
      const after = state$.get();
      expectTrue(after !== before, 'root is another object');
      expectTrue(after.user !== before.user, 'changed branch is another object');
      expectTrue(after.settings === before.settings, 'untouched branch is the same object');
      expectEqual(before.user.name, 'Ada', 'the old value');
    },
  ],
  [
    'assigning to a pod, and a method taken off its pod, both throw',
    () => {
      const state$ = pod({ theme: 'dark' });
      expectThrows(
        () => {
          state$.theme = 'light';
        },
        'use .set() to change a pod',
        'assignment',
      );
      const { get } = state$;
      expectThrows(() => get(), '', 'detached method');
      expectEqual(state$.theme.get(), 'dark', 'value after the refused write');
    },
  ],
  [
    'a read-only view reads and has no way to write',
    () => {
      const state$ = pod({ token: 'a' });
      const view$ = state$.readonly();
      expectEqual(view$.token.get(), 'a', 'read through the view');
      expectTrue(view$.set === undefined, 'no set on the view');
      expectTrue(view$.token.set === undefined, 'no set on a child of the view');
      expectThrows(
        () => {
          view$.token = 'b';
        },
        'this pod is read-only',
        'assignment to the view',
      );
      state$.token.set('c');
      expectEqual(view$.token.get(), 'c', 'the view after its pod was written');
      state$.reset();
      expectEqual(view$.token.get(), 'a', 'the view after its pod was reset');
    },
  ],
  [
    'a satellite runs again when what it read changes, once per launch',
    () => {
      const state$ = pod({ a: 1, b: 2, other: 0 });
      const sums = [];
      const [stop] = satellite(() => {
        sums.push(state$.a.get() + state$.b.get());
      });
      launchPods(() => {
        state$.a.set(10);
        state$.b.set(20);
      });
      state$.other.set(1);
      stop();
      state$.a.set(100);
      expectEqual(sums, [3, 30], 'sums seen');
    },
  ],
  [
    'an onChange listener gets the value and the one before, once per launch',
    () => {
      const count$ = pod(0);
      const calls = [];
      const [stop] = count$.onChange((value, previousValue) => calls.push([value, previousValue]));
      launchPods(() => {
        count$.set(1);
        count$.set(2);
      });
      stop();
      expectEqual(calls, [[2, 0]], 'listener calls');
    },
  ],
  [
    'a computed pod is worked out once for two ways to it, and wakes nobody when it comes out equal',
    () => {
      const price$ = pod(10);
      let doubleRuns = 0;
      const double$ = pod(() => {
        doubleRuns += 1;
        return price$.get() * 2;
      });
      const total$ = pod(() => double$.get() + double$.get() + price$.get());
      const isExpensive$ = pod(() => total$.get() > 30);
      const totals = [];
      let expensiveRuns = 0;
      const [stopTotal] = satellite(() => {
        totals.push(total$.get());
      });
      const [stopExpensive] = satellite(() => {
        isExpensive$.get();
        expensiveRuns += 1;
      });
      doubleRuns = 0;
      price$.set(20);
      price$.set(30);
      stopTotal();
      stopExpensive();
      expectEqual(totals, [50, 100, 150], 'totals seen');
      expectEqual(doubleRuns, 2, 'runs of the shared computed pod');
      expectEqual(expensiveRuns, 1, 'runs of the reader of an unchanged computed pod');
      expectTrue(total$.set === undefined, 'no set on a computed pod');
    },
  ],
  [
    'a list is pushed to and removed from, and the pod of an item follows it',
    () => {
      const list$ = pod([{ id: 1 }, { id: 2 }, { id: 3 }]);
      const third$ = list$[2];
      const second$ = list$[1];
      const removed = list$.remove((item) => item.id === 1);
      list$.push({ id: 4 }, origin('a check'));
      expectEqual(removed, [{ id: 1 }], 'what remove() returns');
      expectEqual(list$.get(), [{ id: 2 }, { id: 3 }, { id: 4 }], 'the list');
      expectTrue(list$[1] === third$, 'the pod of the third item is now at index 1');
      expectEqual(third$.id.get(), 3, 'the item its pod reads');
      list$.remove((item) => item.id === 2);
      expectTrue(second$.get() === undefined, 'the pod of a removed item');
      expectEqual(list$.length.get(), 2, 'length');
    },
  ],
  [
    'Date, Map and Set are stored whole, and snapshot() copies them',
    () => {
      const when = new Date(0);
      const state$ = pod({ when, tags: new Set(['a']), byId: new Map([[1, { name: 'Ada' }]]) });
      expectTrue(state$.when.get() === when, 'the Date itself');
      expectThrows(
        () => state$.when.year.set(1),
        'atomic values have no child pods',
        'a key in a Date',
      );
      const copy = state$.snapshot();
      expectTrue(copy.when !== when && copy.when.getTime() === 0, 'copied Date');
      expectTrue(copy.tags !== state$.tags.get() && copy.tags.has('a'), 'copied Set');
      expectTrue(copy.byId.get(1) !== state$.byId.get().get(1), 'copied Map entry');
      expectEqual(copy.byId.get(1), { name: 'Ada' }, 'copied Map entry value');
    },
  ],
  [
    'restore(), reset() and restorePods() put values back',
    () => {
      const profile$ = pod({ name: 'Ada', bio: 'x' });
      const other$ = pod(1);
      const savepoint = profile$.snapshot();
      profile$.name.set('Grace');
      profile$.bio.set('y');
      profile$.restore(savepoint);
      expectEqual(profile$.get(), { name: 'Ada', bio: 'x' }, 'after restore()');
      profile$.name.set('Grace');
      profile$.reset();
      expectEqual(profile$.name.get(), 'Ada', 'after reset()');
      profile$.name.set('Grace');
      other$.set(2);
      restorePods({ except: [other$] });
      expectEqual([profile$.name.get(), other$.get()], ['Ada', 2], 'after restorePods({ except })');
      restorePods();
      expectEqual(other$.get(), 1, 'after restorePods()');
    },
  ],
  [
    'liftoff() resolves when a pod becomes true',
    async () => {
      const ready$ = pod({ ok: false });
      let hasResolved = false;
      const lifted = liftoff(ready$.ok).then(() => {
        hasResolved = true;
      });
      await wait(5);
      expectTrue(hasResolved === false, 'not resolved before the pod is true');
      ready$.ok.set(true);
      await lifted;
      expectTrue(hasResolved, 'resolved');
    },
  ],
  [
    'a persisted pod loads from storage that answers at once, and writes once per launch',
    () => {
      const stored = new Map([['settings', JSON.stringify({ theme: 'dark', size: 1 })]]);
      let writes = 0;
      const storage = {
        getItem: (key) => stored.get(key) ?? null,
        setItem: (key, value) => {
          writes += 1;
          stored.set(key, value);
        },
      };
      const settings$ = pod(
        { theme: 'light', size: 0 },
        { persist: persist({ key: 'settings', storage }) },
      );
      expectEqual(settings$.theme.get(), 'dark', 'loaded value');
      expectTrue(settings$.isHydrated.get(), 'isHydrated');
      launchPods(() => {
        settings$.theme.set('contrast');
        settings$.size.set(2);
      });
      expectEqual(writes, 1, 'writes for one launch');
      expectEqual(JSON.parse(stored.get('settings')), { theme: 'contrast', size: 2 }, 'stored');
    },
  ],
  [
    'a persisted pod loads from storage that answers with Promises, with Map, Set and Date',
    async () => {
      const storage = createAsyncMemoryStorage();
      const first$ = pod(
        { seen: new Set(), when: new Date(0), byId: new Map() },
        { persist: persist({ key: 'saved', storage }) },
      );
      expectTrue(first$.isHydrated.get() === false, 'not hydrated before storage answered');
      await liftoff(first$.isHydrated);
      first$.set({ seen: new Set(['a']), when: new Date(5), byId: new Map([[1, 'one']]) });
      const second$ = pod(
        { seen: new Set(), when: new Date(0), byId: new Map() },
        { persist: persist({ key: 'saved', storage }) },
      );
      await liftoff(second$.isHydrated);
      const loaded = second$.get();
      expectTrue(loaded.seen instanceof Set && loaded.seen.has('a'), 'Set');
      expectTrue(loaded.when instanceof Date && loaded.when.getTime() === 5, 'Date');
      expectTrue(loaded.byId instanceof Map && loaded.byId.get(1) === 'one', 'Map');
    },
  ],
  [
    'a reducer pod takes dispatch((type) => action) and wakes only readers of what changed',
    () => {
      const counter$ = reducerPod(
        (state, action) => {
          if (action.type === 'add') {
            return { ...state, count: state.count + action.payload };
          }
          return state;
        },
        { count: 0, label: 'clicks' },
      );
      let labelRuns = 0;
      const [stop] = satellite(() => {
        counter$.label.get();
        labelRuns += 1;
      });
      counter$.dispatch((type) => ({ type: type.add, payload: 5 }));
      stop();
      expectEqual(counter$.count.get(), 5, 'count');
      expectEqual(labelRuns, 1, 'runs of the reader of the untouched leaf');
      expectThrows(
        () => counter$.dispatch({ type: 'add', payload: 1 }),
        'dispatch() takes a function',
        'the object form',
      );
    },
  ],
  [
    'an async pod fetches, remembers its arguments, and only the newest request writes',
    async () => {
      const calls = [];
      const user$ = asyncPod(
        async (userId, delay) => {
          calls.push(userId);
          await wait(delay);
          return { id: userId };
        },
        { initialArgs: ['user-1', 1] },
      );
      expectTrue(user$.isLoading.get(), 'loading at once');
      await liftoff(user$.isReady);
      expectEqual(user$.data.get(), { id: 'user-1' }, 'first data');
      const slow = user$.fetch('slow', 40);
      const fast = user$.fetch('fast', 1);
      await Promise.all([slow, fast]);
      await wait(60);
      expectEqual(user$.data.id.get(), 'fast', 'data after a slow and then a fast request');
      await user$.refetch();
      expectEqual(calls, ['user-1', 'slow', 'fast', 'fast'], 'arguments of every call');
    },
  ],
  [
    'an async pod reports a rejection in error, and tells a cancelled request why',
    async () => {
      const reasons = [];
      const job$ = asyncPod(async (shouldFail) => {
        onCancel((reason) => reasons.push(reason.cancelled));
        await wait(5);
        if (shouldFail) {
          throw new Error('no');
        }
        return 'done';
      });
      await job$.fetch(true);
      expectEqual(job$.error.get().message, 'no', 'error');
      expectTrue(job$.isLoading.get() === false, 'not loading after a rejection');
      const cancelled = job$.fetch(false);
      job$.cancel();
      await cancelled;
      await wait(15);
      expectEqual(reasons, [true], 'cancel reasons');
      expectTrue(job$.data.get() === undefined, 'a cancelled request wrote nothing');
    },
  ],
  [
    'the DevTools bridge does nothing where there is no extension',
    () => {
      rocketStateReduxDevTools.enable();
      const labelled$ = pod(1, { identify: 'Labelled' });
      labelled$.set(2);
      expectTrue(rocketStateReduxDevTools.isEnabled() === false, 'isEnabled()');
      rocketStateReduxDevTools.disable();
    },
  ],
  [
    'the DevTools bridge reports writes, origins and reactions when the Redux DevTools global exists',
    () => {
      // A stand-in for `__REDUX_DEVTOOLS_EXTENSION__`: React Native has no browser extension
      const sent = [];
      globalThis.__REDUX_DEVTOOLS_EXTENSION__ = {
        connect: ({ name }) => ({
          init: (state) => sent.push(['init', name, state]),
          send: (action, state) => sent.push([action.type, action.payload ?? null, state]),
        }),
      };
      try {
        rocketStateReduxDevTools.enable({ name: 'check' });
        expectTrue(rocketStateReduxDevTools.isEnabled(), 'isEnabled()');
        const cart$ = pod({ items: 0 }, { identify: 'Cart' });
        const [stop] = satellite(
          () => {
            cart$.items.get();
          },
          { identify: 'CartWatcher' },
        );
        cart$.items.set(1, origin('AddButton'));
        stop();
        expectEqual(
          sent,
          [
            ['init', 'check', {}],
            ['satellite/CartWatcher', { triggeredBy: [] }, {}],
            ['pod/Cart [origin] AddButton', null, { Cart: { items: 1 } }],
            ['satellite/CartWatcher', { triggeredBy: ['Cart.items'] }, { Cart: { items: 1 } }],
          ],
          'what the bridge sent',
        );
      } finally {
        rocketStateReduxDevTools.disable();
        delete globalThis.__REDUX_DEVTOOLS_EXTENSION__;
      }
    },
  ],
  [
    'a thousand pods of list items are written in one launch',
    () => {
      const rows$ = pod(Array.from({ length: 1000 }, (_unused, index) => ({ id: index, n: 0 })));
      let runs = 0;
      const [stop] = satellite(() => {
        rows$.get();
        runs += 1;
      });
      launchPods(() => {
        for (let index = 0; index < 1000; index += 1) {
          rows$[index].n.set(index);
        }
      });
      stop();
      expectEqual(runs, 2, 'runs of a reader of the list');
      expectEqual(rows$[999].n.get(), 999, 'last item');
      expectEqual(
        rows$.get().reduce((sum, row) => sum + row.n, 0),
        499500,
        'sum of all items',
      );
    },
  ],
];

/** Which engine this is, as far as it says so itself. */
export function describeEngine() {
  const hermes = globalThis.HermesInternal;
  const hermesVersion = hermes?.getRuntimeProperties?.()['OSS Release Version'];
  const engine = hermes === undefined ? 'not Hermes' : `Hermes ${hermesVersion ?? ''}`.trim();
  const features = ['Proxy', 'WeakRef', 'FinalizationRegistry', 'structuredClone']
    .map((name) => `${name}: ${typeof globalThis[name] === 'function' ? 'yes' : 'no'}`)
    .join(', ');
  return `${engine} (${features})`;
}

/**
 * Runs every check and says how each went: `{ name, passed, detail }`.
 * `extraChecks` are checks only the caller can make (the app adds the device's storage).
 */
export async function runEngineChecks(extraChecks = []) {
  const results = [];
  for (const [name, work] of [...ENGINE_CHECKS, ...extraChecks]) {
    try {
      await work();
      results.push({ name, passed: true, detail: '' });
    } catch (error) {
      results.push({ name, passed: false, detail: String(error?.message ?? error) });
    }
    restorePods();
  }
  return results;
}
