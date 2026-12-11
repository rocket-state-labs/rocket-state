/**
 * Where a change of a Zustand store came from, where the store itself can say: the
 * hydration of the `persist` middleware, or a reset to the state the store was created
 * with. Both are read from the store with strings in brackets, and only if they are
 * there: a store made without `persist`, or by a release that has none of it, has none.
 */

/** The part of `store.persist` read here. Each function is there from a release of its own. */
interface PersistApi {
  /** From Zustand 3.6.3: `false` while a hydration is under way, and after one that failed. */
  hasHydrated?: () => boolean;
  /** From 3.6.5 on, called as a hydration starts (in 3.6.3 and 3.6.4, as it ends). */
  onHydrate?: (listener: () => void) => () => void;
  /** From 3.6.5: called as a hydration ends, never for one that failed. */
  onFinishHydration?: (listener: () => void) => () => void;
  /** From 4.0.0. */
  getOptions?: () => { skipHydration?: boolean };
}

/** The `persist` middleware's API on a store, where the store has one. */
function readPersistApi(store: object): PersistApi | undefined {
  // (A value that is no such API has none of its functions, and is not called)
  return (store as Record<string, PersistApi | undefined>)['persist'];
}

/**
 * `true` while the store's `persist` middleware has not hydrated it: a hydration is under
 * way, or the last one failed, or the app has not started one (`skipHydration`).
 */
export function isHydrationPending(store: object): boolean {
  return readPersistApi(store)?.hasHydrated?.() === false;
}

/**
 * `'reset'` for a change to the very object the store was created with:
 * `store.setState(store.getInitialState(), true)`, the reset Zustand's guides show
 * (`getInitialState` is there from Zustand 4.5.0). A reset that merges, or builds a new
 * object, is not told from any other write. A state that is not an object is never
 * called a reset: a counter back at 0 is a change like another.
 */
export function originOfReset(store: object, stateNow: unknown): string | undefined {
  const getInitialState = (store as Record<string, unknown>)['getInitialState'];
  // (`Object(stateNow)` is a new object for anything but an object)
  if (typeof getInitialState !== 'function' || Object(stateNow) !== stateNow) {
    return undefined;
  }
  try {
    return Object.is(stateNow, getInitialState()) ? 'reset' : undefined;
  } catch {
    // Zustand 5 refuses while the store is still being created
    return undefined;
  }
}

/** Says, once, whether the change just heard of was made by a hydration. */
export interface HydrationWatch {
  /** `true` for the first change heard of since a hydration started, and until it ended. */
  takeHydration(): boolean;
  /** Stops listening to the hydrations. */
  stopWatching(): void;
}

/**
 * Listens to the hydrations of the store's `persist` middleware, from Zustand 3.6.5 on
 * (before, nothing says when one starts): `undefined` for a store that cannot say.
 *
 * Seen from outside the store, a hydration is the time between `onHydrate` and
 * `onFinishHydration`, and the change it makes is the first one in that time. With
 * asynchronous storage the app may write in that time too, and the first write is
 * then taken for the hydration: only `zustandReporter()`, which sees the app's writes,
 * tells the two apart. A hydration that fails never finishes: the first change after
 * it is taken for it, and no later one.
 */
export function watchHydrations(store: object): HydrationWatch | undefined {
  const persistApi = readPersistApi(store);
  // (Zustand has all three from 3.6.5 on)
  if (
    typeof persistApi?.onHydrate !== 'function' ||
    typeof persistApi.onFinishHydration !== 'function' ||
    typeof persistApi.hasHydrated !== 'function'
  ) {
    return undefined;
  }
  // A hydration under way as the store is connected started before anything could
  // listen: with asynchronous storage, the first hydration of a store. One the app
  // skipped (`skipHydration`, 4.5.0 on) is not under way
  let isHydrating = !persistApi.hasHydrated() && persistApi.getOptions?.().skipHydration !== true;
  const stopHearingStarts = persistApi.onHydrate(() => {
    isHydrating = true;
  });
  const stopHearingEnds = persistApi.onFinishHydration(() => {
    isHydrating = false;
  });
  return {
    takeHydration() {
      const wasHydrating = isHydrating;
      isHydrating = false;
      return wasHydrating;
    },
    stopWatching() {
      stopHearingStarts();
      stopHearingEnds();
    },
  };
}
