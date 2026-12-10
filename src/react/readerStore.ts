import { holdStateRecord } from '../stateRecord';
import {
  NO_DEPENDENCIES,
  type QueuedSubscriber,
  type ReactiveSubscriber,
  type TrackableSource,
} from '../tracking';
import { countHydratedReaders, useIsRenderedToString } from './hydration';
import { useSyncExternalStore } from './syncExternalStore';

type Subscribe = (onStoreChange: () => void) => () => void;

/**
 * What every external store of this package shares (`SelectorStore` for
 * `usePodValue`, `RenderTracker` for `<Satellite>`, `RowList` for
 * `<Satellite.Each>`): how React subscribes to it, which store is on screen, and
 * what it tells hydration.
 *
 * A store is for one set of arguments, for good (its `isFor`). A render that passes
 * others gets another store (`storeFor`), and React moves its subscription over when
 * it commits that render, so a render React never commits (a transition that is
 * replaced, a component that suspends) leaves the store on screen as it was.
 *
 * All fields are assigned in the constructor, in the same order.
 */
export abstract class ReactStore implements ReactiveSubscriber, QueuedSubscriber {
  dependencies: Map<TrackableSource, number>;
  /** `true` between React's subscribe and unsubscribe calls: the store is on screen. */
  isSubscribed: boolean;
  /**
   * `true` for the store of a component whose first render was asked what the server
   * rendered. Such a component calls two more hooks, in every render (see
   * `useIsRenderedToString`), so this never changes after that first render; a store
   * that takes another's place takes it over.
   */
  isFromServerHtml: boolean;
  onStoreChange: (() => void) | undefined;
  /**
   * The store that was on screen when this one was made, which a render that is never
   * committed leaves as it was; `undefined` once this one is on screen. A selector's
   * store is on screen once React subscribes to it (`SelectorStore.connectStore`); a
   * list of rows once React commits a render of it, whatever the subscription (see
   * `RowList`).
   */
  storeOnScreen: ReactStore | undefined;
  /** A stable function identity, as `useSyncExternalStore` requires (see `RenderTracker`). */
  subscribeStore: Subscribe;
  abstract readonly getSnapshot: () => unknown;

  /** `latestStore` is the store of the component's render before, if there was one. */
  constructor(latestStore: ReactStore | undefined) {
    this.dependencies = NO_DEPENDENCIES;
    this.isSubscribed = false;
    this.isFromServerHtml = latestStore !== undefined && latestStore.isFromServerHtml;
    this.onStoreChange = undefined;
    this.storeOnScreen = latestStore?.isSubscribed ? latestStore : latestStore?.storeOnScreen;
    // (Written out, not `subscribeTo(this)`: every page with a store makes one here as
    // it loads, and a function that does not run at load is not compiled then)
    this.subscribeStore = (onStoreChange) => this.connectStore(onStoreChange);
  }

  abstract onDependencyChanged(source: TrackableSource): void;
  abstract run(): void;

  /** What React is given while it hydrates server HTML (and on a server): the snapshot, unless a store says otherwise. */
  readWhenHydrating(): unknown {
    return this.getSnapshot();
  }

  /** React subscribes once it has committed a render that reads this store. */
  connectStore(onStoreChange: () => void): () => void {
    this.onStoreChange = onStoreChange;
    this.isSubscribed = true;
    if (this.isFromServerHtml) {
      countHydratedReaders(1);
    }
    for (const source of this.dependencies.keys()) {
      // A computed pod expects to be up to date at the moment a subscriber attaches.
      // One that fails now is attached to all the same: the store reads it again in
      // React's render, and that is where its error belongs. Thrown from here it would
      // leave the store attached to the pods before this one, with nobody left to
      // detach it.
      try {
        source.refresh();
      } catch {
        // Met again by whoever reads the pod next
      }
      source.addSubscriber(this);
    }
    return () => this.disconnectStore();
  }

  disconnectStore(): void {
    this.isSubscribed = false;
    this.onStoreChange = undefined;
    if (this.isFromServerHtml) {
      countHydratedReaders(-1);
    }
    for (const source of this.dependencies.keys()) {
      source.removeSubscriber(this);
    }
  }
}

/** A new function for React to subscribe with (React subscribes again whenever it is given another). */
export function subscribeTo(store: ReactStore): Subscribe {
  return (onStoreChange) => store.connectStore(onStoreChange);
}

/**
 * The store for a render that passes these arguments, given the store of the
 * component's render before (`undefined` on its first): that one or the one on
 * screen when either is for them, or else a new one. (They can never both be: the
 * newer was made because the older was for other arguments.)
 */
export function storeFor<
  Store extends ReactStore & { isFor(first: First, second: Second, third: Third): boolean },
  First,
  Second,
  Third,
>(
  latestStore: Store | undefined,
  StoreClass: new (
    first: First,
    second: Second,
    third: Third,
    latestStore: Store | undefined,
  ) => Store,
  first: First,
  second: Second,
  third: Third,
): Store {
  if (latestStore?.isFor(first, second, third)) {
    return latestStore;
  }
  const storeOnScreen = latestStore?.storeOnScreen as Store | undefined;
  if (storeOnScreen?.isFor(first, second, third)) {
    return storeOnScreen;
  }
  return new StoreClass(first, second, third, latestStore);
}

/** Reads a pod's node, or a pod look-alike: anything with a tracked `.get()`. */
export function readGet(source: { get(): unknown }): unknown {
  return source.get();
}

/** The store whose hook is being called: who React is asking, when it asks what the server rendered. */
let storeBeingRead: ReactStore | undefined;
/** `true` when React asked, inside the hook call being made, what the server rendered. */
let isAskedWhenHydrating = false;

/**
 * React asks for this only while it hydrates server HTML, or makes a string of a
 * render, and only inside the hook call. (On a server what the pods hold is what is
 * rendered, and nothing is noted.)
 */
function readServerSnapshot(): unknown {
  if (typeof window !== 'undefined') {
    isAskedWhenHydrating = true;
  }
  return (storeBeingRead as ReactStore).readWhenHydrating();
}

/** After `useStore`: `true` when the render in progress makes a string (`renderToString`). */
export let isMakingString = false;
/** After `useStore`: `true` when the render in progress hydrates server HTML. */
export let isHydratingRender = false;

/**
 * Reads `store` through `useSyncExternalStore` (built into React 18+, supplied by
 * `syncExternalStore.ts` on React 16.8 and 17), and says whether the render hydrates
 * server HTML (`isHydratingRender`) or makes a string (`isMakingString`). React asks
 * a store what the server rendered in both, and they need opposite answers: a string
 * is made from what the pods hold now. The first render that really hydrates is
 * where the record of the state starts (`hydration.ts`).
 *
 * A hook inside an `if` is allowed here: whether a component's first render is asked
 * what the server rendered is settled in that render (`isFirstRender`), so every
 * render of a component calls the same hooks, and a component of an app that never
 * hydrates calls none.
 */
export function useStore<Snapshot>(store: ReactStore, isFirstRender: boolean): Snapshot {
  'use no memo';
  storeBeingRead = store;
  isAskedWhenHydrating = false;
  const snapshot = useSyncExternalStore(
    store.subscribeStore,
    store.getSnapshot,
    readServerSnapshot,
  );
  const isAsked = isAskedWhenHydrating && (isFirstRender || store.isFromServerHtml);
  if (isAsked) {
    store.isFromServerHtml = true;
  }
  isMakingString = store.isFromServerHtml && useIsRenderedToString();
  isHydratingRender = isAsked && !isMakingString;
  if (isHydratingRender) {
    // The first render that hydrates starts the record, unless the app has said where
    // hydration starts: this page is being hydrated, and what the pods hold now is
    // what its HTML was made from. (The render need not be committed: a component
    // that waits for data in the part of the page that is hydrated last is the first
    // to be here on a page whose first part reads no pod.) A record held only weakly
    // since the last hydrated component left is held strongly again: this part is
    // hydrated from it, and is on screen from now on. One the garbage collector has
    // taken is gone, and a new one starts here.
    holdStateRecord();
  }
  return snapshot as Snapshot;
}
