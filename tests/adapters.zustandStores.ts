import { createRequire } from 'node:module';
import type { ZustandStore } from '../src/adapters/zustand';

/**
 * The tests run against every release of Zustand the adapter supports, and the way a
 * store is made changed between them: `createStore` of `zustand/vanilla` and `create` of
 * `zustand` are named exports from Zustand 4.3 on and default exports before; there is no
 * `zustand/vanilla` before Zustand 3; and before Zustand 3 `create()` returns
 * `[useStore, api]`, where `api` is the store. So Zustand is loaded here, not imported
 * by name.
 */

export type SetState<State> = (
  partial: Partial<State> | ((state: State) => Partial<State>),
  replace?: boolean,
) => void;
export type StoreCreator = <State>(createState: (set: SetState<State>) => State) => unknown;

/** A store as the tests use it. `setState` is missing before Zustand 0.1. */
export interface TestStore<State> extends ZustandStore {
  getState(): State;
  setState?: SetState<State>;
}

/**
 * The function an entry of Zustand exports under `name`, or as its default export. A
 * CommonJS entry loaded with `import()` may hold its default export one level down.
 */
function findCreator(entry: unknown, name: string): StoreCreator | undefined {
  if (typeof entry !== 'object' || entry === null) {
    return undefined;
  }
  const exported = entry as Record<string, unknown>;
  if (typeof exported[name] === 'function') {
    return exported[name] as StoreCreator;
  }
  if (typeof exported.default === 'function') {
    return exported.default as StoreCreator;
  }
  return findCreator(exported.default, name);
}

/**
 * `undefined` where the `zustand` entry cannot be loaded as it is published: from 3.0.0
 * to 3.5.3 it needs `@babel/runtime` or a global `regeneratorRuntime`, which an app of
 * that time had and this repository does not. `zustand/vanilla` loads in those releases,
 * and its store is what the tests then use.
 */
/**
 * Loads an entry of Zustand, by a name Vite does not read: a release that has no
 * `zustand/vanilla` would otherwise fail every file that imports this one, in the React
 * tests too, before any of it runs.
 */
const importZustand = (specifier: string): Promise<unknown> => import(/* @vite-ignore */ specifier);

export const createHook = findCreator(
  await importZustand('zustand')
    // (3.4.0 and 3.5.3 load, and throw as `create()` is first called)
    .then((entry) => (findCreator(entry, 'create')?.(() => ({})), entry))
    .catch(() => undefined),
  'create',
);
const createVanillaStore = findCreator(
  await importZustand('zustand/vanilla').catch(() => undefined),
  'createStore',
);

export function createTestStore<State>(
  createState: (set: SetState<State>) => State,
): TestStore<State> {
  if (createVanillaStore !== undefined) {
    return createVanillaStore(createState) as TestStore<State>;
  }
  return ((createHook as StoreCreator)(createState) as [unknown, TestStore<State>])[1];
}

/** From Zustand 3 on, the hook `create()` returns is a store as well. */
export const hookIsAStore = createHook !== undefined && !Array.isArray(createHook(() => ({})));

/** From Zustand 3 on, `setState(state, true)` replaces the state instead of merging into it. */
export function canReplace<State>(store: TestStore<State>): boolean {
  return (store.setState?.length ?? 0) >= 2;
}

// (Read with a string: `version` is an internal name of the engine, which the run with
// the short names shortens wherever it is written as a property)
const zustandVersion = (
  createRequire(import.meta.url)('zustand/package.json') as Record<string, string>
)['version'];

/** `true` when the Zustand installed is `version` or later. */
export function isZustandAtLeast(version: string): boolean {
  const installed = zustandVersion.split('.').map(Number);
  const wanted = version.split('.').map(Number);
  const firstDifference = installed.findIndex((part, index) => part !== wanted[index]);
  return firstDifference === -1 || installed[firstDifference] > wanted[firstDifference];
}

/** A function of `zustand/middleware`, called as an app calls it; the tests read the store it makes. */
export type ZustandMiddleware = (...middlewareArguments: unknown[]) => unknown;

/** A `set` with the third argument Zustand's `devtools` and `redux` pass: the action. */
export type NamedSet<State> = (
  partial: Partial<State> | ((state: State) => Partial<State>),
  replace?: boolean,
  action?: unknown,
) => void;

/** What the middlewares put on a store, as the tests use it. */
export interface MiddlewareStore<State> extends TestStore<State> {
  setState: NamedSet<State>;
  getInitialState?: () => State;
  dispatch?: (action: { type: string; [field: string]: unknown }) => unknown;
  persist?: {
    rehydrate(): Promise<void>;
    hasHydrated(): boolean;
    /** From Zustand 3.6.5. */
    onFinishHydration?: (listener: () => void) => () => void;
  };
}

async function loadMiddlewares(path: string): Promise<Record<string, ZustandMiddleware>> {
  const entry = (await import(/* @vite-ignore */ path).catch(() => ({}))) as Record<
    string,
    unknown
  >;
  // (A CommonJS entry loaded with `import()` may hold its exports one level down)
  return { ...(entry.default as object), ...entry } as Record<string, ZustandMiddleware>;
}

/**
 * Zustand's middlewares, where the release installed has them: `devtools` and `redux`
 * from 1.0.0, `combine` and `persist` from 3.2.0, `subscribeWithSelector` from 3.6.0,
 * `createJSONStorage` from 4.2.0, `immer` from 4.0.0 (and only with `immer` installed).
 * Those of 3.0.0 to 3.5.x need `@babel/runtime`, which is not installed here, and are
 * missing as well.
 */
export const middlewares: Partial<Record<string, ZustandMiddleware>> = {
  ...(await loadMiddlewares('zustand/middleware')),
  immer: (await loadMiddlewares('zustand/middleware/immer')).immer,
};

/** A store made with middlewares, by `createStore` where the release has it. */
export function createMiddlewareStore<State>(createState: unknown): MiddlewareStore<State> {
  return createTestStore(createState as (set: SetState<State>) => State) as MiddlewareStore<State>;
}

/** Storage of strings that answers at once, as `localStorage` does. */
export function createSyncStorage(stored: Record<string, string> = {}) {
  return {
    getItem: (name: string): string | null => stored[name] ?? null,
    setItem: (name: string, value: string) => {
      stored[name] = value;
    },
    removeItem: (name: string) => {
      delete stored[name];
    },
  };
}

/** Storage of strings that answers when the test says, as React Native's `AsyncStorage` does. */
export function createAsyncStorage(stored: Record<string, string> = {}) {
  const pendingReads: Array<() => void> = [];
  return {
    // (What the storage held as it was asked: the writes made while it answers come later)
    getItem: (name: string): Promise<string | null> => {
      const value = stored[name] ?? null;
      return new Promise((resolve, reject) => {
        pendingReads.push(() =>
          name === 'broken' ? reject(new Error('storage failed')) : resolve(value),
        );
      });
    },
    setItem: async (name: string, value: string) => {
      stored[name] = value;
    },
    removeItem: async (name: string) => {
      delete stored[name];
    },
    /** Answers every read waiting, and lets what the answers start run. */
    async answerReads(): Promise<void> {
      pendingReads.splice(0).forEach((answer) => answer());
      await new Promise((resolve) => setTimeout(resolve, 0));
    },
  };
}

/** The options of `persist` for a storage of strings: `storage` from 4.2.0, `getStorage` before. */
export function persistOptions(name: string, storage: object, more: object = {}): object {
  const createJSONStorage = middlewares.createJSONStorage;
  if (createJSONStorage !== undefined) {
    return { name, storage: createJSONStorage(() => storage), ...more };
  }
  return { name, getStorage: () => storage, ...more };
}

/**
 * `true` when `persist` hydrates a store from synchronous storage as it creates it. Zustand
 * 4.2.0, the first release with the `storage` option, waits for a promise of what storage
 * held even when it answers at once (`Promise.resolve(storage.getItem(...))` in
 * `middleware/persist`, made `toThenable` again in 4.3.0): its store is hydrated after
 * it is created.
 */
export function hydratesAsCreated(): boolean {
  const persist = middlewares.persist;
  // (Before 3.6.3 `persist` has no `hasHydrated` to ask, and hydrates as it creates the
  // store; the one of 3.2.0 to 3.5.x cannot even be called without `regeneratorRuntime`)
  if (persist === undefined || !isZustandAtLeast('3.6.3')) {
    return true;
  }
  const store = createMiddlewareStore<object>(
    persist(() => ({}), persistOptions('probe', createSyncStorage())),
  );
  return store.persist?.hasHydrated() !== false;
}

/** Waits for the hydration `persist` started as it created the store, if it has not ended. */
export function untilHydrated(store: MiddlewareStore<unknown>): Promise<void> {
  const persistApi = store.persist;
  if (persistApi === undefined || persistApi.hasHydrated()) {
    return Promise.resolve();
  }
  return new Promise((resolve) => persistApi.onFinishHydration?.(() => resolve()));
}
