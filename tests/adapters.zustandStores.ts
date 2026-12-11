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
export const createHook = findCreator(
  await import('zustand')
    // (3.4.0 and 3.5.3 load, and throw as `create()` is first called)
    .then((entry) => (findCreator(entry, 'create')?.(() => ({})), entry))
    .catch(() => undefined),
  'create',
);
const createVanillaStore = findCreator(
  await import('zustand/vanilla').catch(() => undefined),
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
