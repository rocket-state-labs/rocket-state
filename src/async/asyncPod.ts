import {
  emitInstrumentationEvent,
  labelFromHook,
  type InstrumentationLabel,
} from '../instrumentation';
import { getPodNode } from '../handle';
import { takeOrigin } from '../origin';
import type { PodNodeOptions } from '../node';
import { pod } from '../pod';
import { reportUncaughtError } from '../reportError';
import { launchPods, readActiveOrigin, writeUnrecorded } from '../tracking';
import type {
  AsyncFetcher,
  AsyncPod,
  AsyncPodOptions,
  AsyncPodState,
  CancelReason,
  InstrumentationSource,
  Origin,
  PodOptions,
} from '../types';
import {
  callFetcher,
  cancelRequest,
  CANCELLED,
  createRequest,
  REPLACED,
  RESET,
  settleRequest,
  UNMOUNTED,
  type AsyncRequest,
} from './request';

type AsyncStatus = 'loading' | 'success' | 'error' | 'cancelled' | 'reset';

const NO_REASON = 'Rocket State: the request was rejected without a reason';

/** An async pod plus what only its owner may do: `useAsyncPod()` ties these to a component. */
export interface AsyncPodController<Data, Args extends ReadonlyArray<unknown>> {
  readonly pod: AsyncPod<Data, Args>;
  /** The owning component mounted: starts the first fetch, or one that an unmount cut short. */
  mountPod(): void;
  /** The owning component unmounted: the request in flight is told so, and nothing is written. */
  unmountPod(): void;
}

/** Accepts a new state object only if one of its fields differs (avoids waking root readers). */
function hasAnyFieldChanged<Data>(
  nextState: AsyncPodState<Data>,
  previousState: AsyncPodState<Data>,
): boolean {
  return (
    !Object.is(nextState.data, previousState.data) ||
    !Object.is(nextState.error, previousState.error) ||
    nextState.isLoading !== previousState.isLoading ||
    nextState.isReady !== previousState.isReady
  );
}

/**
 * Who made the reset a pod's `resetBy` mark tells of. The mark is the origin itself,
 * `true` for a reset nobody gave an origin, or a pair that starts with one of those
 * when the reset left pods below the root out (`restorePods({ except })`).
 */
function readResetOrigin(resetBy: unknown): unknown {
  const origin: unknown = Array.isArray(resetBy) ? resetBy[0] : resetBy;
  return origin === true ? undefined : origin;
}

/** `undefined`, or an argument left out at the end, keeps the value remembered for that position. */
function mergeArguments(
  rememberedArguments: ReadonlyArray<unknown>,
  givenArguments: ReadonlyArray<unknown>,
): unknown[] {
  const mergedArguments = rememberedArguments.slice();
  givenArguments.forEach((argument, position) => {
    if (argument !== undefined) {
      mergedArguments[position] = argument;
    }
  });
  return mergedArguments;
}

/**
 * Builds an async pod. `readFetcher` is asked for the fetcher on every request, so
 * a hook can hand over the function of its latest render. `hookName` is given by
 * `useAsyncPod()`: the pod is then component-scoped (never reset by a bare
 * `restorePods()`), fetches when its component mounts instead of right away, and
 * is named after the hook in DevTools.
 */
export function createAsyncPod<Data, Args extends ReadonlyArray<unknown>>(
  readFetcher: () => AsyncFetcher<Data, Args>,
  options: AsyncPodOptions<Data, Args> | undefined,
  hookName?: InstrumentationSource,
): AsyncPodController<Data, Args> {
  const isOwnedByComponent = hookName !== undefined;
  const hasInitialArguments = options?.initialArgs !== undefined;
  const initialState: AsyncPodState<Data> = {
    data: options?.initialData,
    error: undefined,
    isLoading: false,
    isReady: false,
  };
  const label: InstrumentationLabel | undefined = isOwnedByComponent
    ? labelFromHook(hookName, options?.identify)
    : options?.identify;
  const stateOptions: PodNodeOptions<AsyncPodState<Data>> = {
    shouldUpdate: hasAnyFieldChanged,
    restorable: !isOwnedByComponent,
    // No `identify`: the async pod reports once per step of a request, not per write
    ownerLabel: label,
  };
  const state$ = pod(initialState, stateOptions as PodOptions<AsyncPodState<Data>>);
  const stateNode = getPodNode(state$);
  const stateView = state$.readonly();

  const initialArguments: ReadonlyArray<unknown> = options?.initialArgs ?? [];
  let rememberedArguments = initialArguments;
  let requestInFlight: AsyncRequest | undefined;
  /** A component-owned pod waits for its component before it fetches. */
  let shouldFetchOnMount = isOwnedByComponent && hasInitialArguments;
  /** `true` for a component-owned pod whose component has left the screen. */
  let isUnmounted = false;
  /** `true` once a request was made, until the next reset: there is something to reset. */
  let hasFetched = false;
  /** `true` while the request in flight is being told of a reset. */
  let isResetting = false;
  /**
   * How many requests were begun and resets applied. A call that sees it move while
   * the request it replaces is told so was overtaken by what a cancel function did.
   */
  let startsAndResets = 0;

  /**
   * One launch: every changed field notifies its readers together, and the step is
   * reported before any of them runs. A listener of `isLoading` may replace or cancel
   * the request that is starting, and what it does is then reported after this step,
   * which still has its own arguments and its own state to show. `writeOrigin` is the
   * origin of the call that caused the step, however long ago.
   */
  function commitState(
    changes: Partial<AsyncPodState<Data>> | undefined,
    status: AsyncStatus,
    writeOrigin?: unknown,
  ): void {
    launchPods(
      () => {
        if (changes !== undefined) {
          state$.set({ ...state$.peek(), ...changes });
        }
        if (label !== undefined) {
          const details = { status, args: rememberedArguments };
          emitInstrumentationEvent('asyncPod', label, undefined, state$.peek(), details);
        }
      },
      writeOrigin as Origin | undefined,
    );
  }

  /**
   * The same, for a step of a request that nobody called: it starts, it settles. A
   * listener that throws then has no caller to throw to, and must not stop the
   * request half way (never started, never settled), so its error is reported.
   */
  function commitStep(
    changes: Partial<AsyncPodState<Data>>,
    status: AsyncStatus,
    writeOrigin: unknown,
  ): void {
    try {
      commitState(changes, status, writeOrigin);
    } catch (error) {
      reportUncaughtError(error);
    }
  }

  /**
   * `restorePods()` reset the state pod, which leaves its mark on the pod's node the
   * moment it happens. That is the signal to forget the remembered arguments and the
   * request in flight as well. Asked before every call and when the pod's readers
   * run, whichever comes first: a `.refetch()` made in the launch of the reset
   * already repeats the initial arguments.
   */
  function applyReset(): void {
    const resetBy = stateNode.resetBy;
    if (resetBy === undefined) {
      return;
    }
    stateNode.resetBy = undefined;
    startsAndResets += 1;
    if (!hasFetched) {
      return;
    }
    hasFetched = false;
    // Nor is the request that a component leaving the screen cut short started when
    // it comes back: a reset starts no fetch, whether the component is on screen or not
    shouldFetchOnMount = false;
    rememberedArguments = initialArguments;
    isResetting = true;
    try {
      commitState(undefined, 'reset', readResetOrigin(resetBy));
      stopWaiting(RESET);
    } finally {
      isResetting = false;
    }
  }

  /** Forgets the request in flight and tells its cancel functions why. */
  function stopWaiting(reason: CancelReason): void {
    const request = requestInFlight;
    if (request !== undefined) {
      requestInFlight = undefined;
      cancelRequest(request, reason);
    }
  }

  /** Calls the fetcher for `request`, which is from now on the one in flight. */
  function beginRequest(request: AsyncRequest, requestOrigin: unknown): void {
    requestInFlight = request;
    hasFetched = true;
    startsAndResets += 1;
    commitStep({ isLoading: true }, 'loading', requestOrigin);
    if (requestInFlight !== request) {
      // A listener of `isLoading` cancelled the request, or replaced it, before its
      // fetcher was called: there is nothing left to fetch for it
      return;
    }
    // Only the request still in flight may write: a replaced, cancelled, reset or
    // unmounted one settles into nothing, whatever it resolves or rejects with
    callFetcher(
      readFetcher(),
      rememberedArguments as unknown as Args,
      request,
      (isFulfilled, outcome) => {
        if (requestInFlight !== request) {
          return;
        }
        requestInFlight = undefined;
        settleRequest(request);
        // `error` is how a reader tells that the request failed, so a rejection
        // without a reason is given one
        commitStep(
          isFulfilled
            ? { data: outcome as Data, error: undefined, isLoading: false, isReady: true }
            : { error: outcome === undefined ? new Error(NO_REASON) : outcome, isLoading: false },
          isFulfilled ? 'success' : 'error',
          requestOrigin,
        );
      },
    );
  }

  /**
   * `true` for a call that starts nothing and changes nothing: one made by a cancel
   * function while its request is told of a reset or of its component leaving the
   * screen, or by code that still holds the pod of a component that is gone. A reset
   * is final: what the cancelled request was fetching belongs to before it. A
   * component that is gone fetches nothing; one that comes back (StrictMode mounts
   * twice) starts the request that its leaving cut short, with the arguments it had.
   */
  function isIgnored(): boolean {
    return isResetting || isUnmounted;
  }

  function startRequest(writeOrigin?: Origin): Promise<void> {
    const request = createRequest();
    // The response arrives long after this call returns, so its origin is kept: the one
    // given, or whatever is making this call (a launch with an origin, a satellite)
    const requestOrigin = writeOrigin ?? readActiveOrigin();
    const startsAndResetsBefore = startsAndResets;
    try {
      stopWaiting(REPLACED);
    } finally {
      // (A cancel function may have reset the pod inside a launch that is still open:
      // its listeners have not run yet, and the reset is applied here)
      applyReset();
      if (startsAndResets !== startsAndResetsBefore) {
        // A cancel function of the replaced request reset the pod (a logout it learned
        // of as it closed), or started a request of its own, whether that one is still
        // in flight or was cancelled at once. A reset is final: what this call asked
        // for belongs to before it. A request started there was asked for last, and so
        // was a cancel of it. Either way this one is over before it began.
        request.finishRequest();
      } else {
        // Started even if a cancel function threw: the newer request must never be lost
        beginRequest(request, requestOrigin);
      }
    }
    return request.settledPromise;
  }

  function fetchWithArguments(...fetchArguments: unknown[]): Promise<void> {
    applyReset();
    if (isIgnored()) {
      // (Its arguments are not remembered either: the next real request repeats the
      // ones from before)
      return Promise.resolve();
    }
    // An `origin(...)` after the last argument is not an argument of the fetcher
    const writeOrigin = takeOrigin(fetchArguments);
    rememberedArguments = mergeArguments(rememberedArguments, fetchArguments);
    return startRequest(writeOrigin);
  }

  state$.onChange(applyReset);

  if (shouldFetchOnMount) {
    // Shown as loading from the first render on; the request itself starts on mount.
    // (Part of creating the pod: a server rendered it this way too, so it is no
    // change for a record of the state that a hydrating page keeps.)
    writeUnrecorded(() => state$.set({ ...initialState, isLoading: true }));
  }

  return {
    pod: {
      state: stateView,
      data: stateView.data,
      error: stateView.error,
      isLoading: stateView.isLoading,
      isReady: stateView.isReady,
      // Typed by the pod's interface: each call site sees the fetcher's own argument list
      fetch: fetchWithArguments as unknown as AsyncPod<Data, Args>['fetch'],
      // Through `takeOrigin`, so `onClick={posts$.refetch}` does not take the event for one
      refetch(...refetchArguments: unknown[]) {
        applyReset();
        return isIgnored() ? Promise.resolve() : startRequest(takeOrigin(refetchArguments));
      },
      cancel(...cancelArguments: unknown[]) {
        applyReset();
        const hadRequest = requestInFlight !== undefined;
        // One launch, so the error of a cancel function is the one thrown: a listener
        // of the idle state that throws too runs as the launch closes, after it
        launchPods(() => {
          try {
            stopWaiting(CANCELLED);
          } finally {
            // Also when a cancel function threw: the request is forgotten either way.
            // But not when one of them started the next request, which is loading now.
            if (hadRequest && requestInFlight === undefined) {
              commitState({ isLoading: false }, 'cancelled', takeOrigin(cancelArguments));
            }
          }
        });
      },
    },
    mountPod() {
      isUnmounted = false;
      if (shouldFetchOnMount) {
        shouldFetchOnMount = false;
        void startRequest();
      }
    },
    unmountPod() {
      // The pod is left exactly as it is; if this component mounts again (StrictMode
      // does that in development), the request that was cut short starts over
      isUnmounted = true;
      if (requestInFlight !== undefined) {
        // Noted before the cancel functions run: one of them may reset the pod
        shouldFetchOnMount = true;
      }
      stopWaiting(UNMOUNTED);
    },
  };
}

/**
 * Wraps an async function in reactive `data` / `error` / `isLoading` / `isReady`
 * pods. It remembers its arguments: `initialArgs` or `.fetch(...)` set them and
 * `.refetch()` repeats them. Only the most recent request may commit its result,
 * so a slower, older response never overwrites newer state.
 */
export function asyncPod<Data, Args extends ReadonlyArray<unknown>>(
  fetcher: AsyncFetcher<Data, Args>,
  options?: AsyncPodOptions<Data, Args>,
): AsyncPod<Data, Args> {
  const asyncPod$ = createAsyncPod(() => fetcher, options).pod;
  if (options?.initialArgs !== undefined) {
    void asyncPod$.refetch();
  }
  return asyncPod$;
}
