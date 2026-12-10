import { React } from './reactNamespace';
import type { EqualityComparator, PodSource, UsePodValueOptions } from '../types';
import { isHydratingRender, isMakingString, storeFor, useStore } from './readerStore';
import { readTrackerWhenHydrating, RenderTracker, type RenderSource } from './renderTracker';
import { SelectorStore } from './selectorStore';

/**
 * Implementation of `<Satellite>`: evaluates `source` during this render while
 * recording the pods it reads, and re-renders the component when one changes.
 */
export function useTrackedRender<Result>(
  source: RenderSource<Result>,
  identify: string | undefined,
): Result {
  // The React Compiler would cache this call for as long as `source` is the same
  // pod or function. A tracked render must run on every render: what it returns
  // depends on the pods it reads, which the compiler cannot see. (An app's own code
  // is unaffected; this only matters when a bundler compiles this package as well.)
  'use no memo';
  const trackerRef = React.useRef<RenderTracker | undefined>(undefined);
  let tracker = trackerRef.current;
  const isFirstRender = tracker === undefined;
  if (tracker === undefined) {
    tracker = new RenderTracker();
    trackerRef.current = tracker;
  }
  // Rendered before React is handed `subscribeStore`: a render that read fewer pods than
  // the one before it has just replaced that function (see `RenderTracker`)
  let result: Result | undefined;
  let failure: { error: unknown } | undefined;
  try {
    result = tracker.renderTracked(source, identify);
  } catch (error) {
    // Thrown below, unless this render hydrates server HTML: the server had a value
    // to render, and that is what this render is to give (see `hydration.ts`)
    failure = { error };
  }
  const readCurrentValue = (): Result => {
    if (failure !== undefined) {
      throw failure.error;
    }
    return result as Result;
  };
  // React asks the tracker for its counter while it hydrates, twice in a row in
  // development, and expects one answer: what the render is to give, which may move
  // the counter, is worked out once the hook call is over
  useStore(tracker, isFirstRender);
  return isHydratingRender
    ? readTrackerWhenHydrating(tracker, source, readCurrentValue)
    : readCurrentValue();
}

/**
 * Subscribes a component to a pod or to a selector function.
 *
 *  - `usePodValue(state$.theme)` — re-renders when that pod changes.
 *  - `usePodValue(() => id === state$.selected.get())` — re-renders only when the
 *    selector's result changes.
 *  - A second argument — an equality function, or `{ isEqual, identify }` — lets
 *    structurally equal results skip the re-render.
 */
export function usePodValue<T>(
  source: PodSource<T>,
  isEqualOrOptions?: EqualityComparator<T> | UsePodValueOptions<T>,
): T {
  // `useSyncExternalStore` (built into React 18+, supplied by `syncExternalStore.ts`
  // on React 16.8 and 17) guarantees tear-free reads under concurrent rendering and
  // StrictMode.
  //
  // A store belongs to one selector, one equality function and one label. A render
  // that passes the same ones (a pod, a function declared outside the component)
  // keeps its store; one that passes another gets a new store, and React moves its
  // subscription over when it commits that render. The store on screen is never
  // touched by a render, and a render that is never committed leaves nothing for the
  // next one either: a new store is compared with the store on screen, and a render
  // that passes the screen's selector again gets the screen's store back.
  //
  // (Not for the React Compiler: it calls a hook inside an `if`, see `useStore`)
  'use no memo';
  const hasEqualityOnly = typeof isEqualOrOptions === 'function';
  const storeRef = React.useRef<SelectorStore<T> | undefined>(undefined);
  const latestStore = storeRef.current;
  const store = storeFor(
    latestStore,
    SelectorStore,
    source,
    hasEqualityOnly ? isEqualOrOptions : isEqualOrOptions?.isEqual,
    hasEqualityOnly ? undefined : isEqualOrOptions?.identify,
  ) as SelectorStore<T>;
  storeRef.current = store;
  const value = useStore<T>(store, latestStore === undefined);
  // (While a string is made, React asked the store what the server rendered, as it
  // does when it hydrates; a string is made from what the pods hold now)
  return isMakingString ? store.getSnapshot() : value;
}
