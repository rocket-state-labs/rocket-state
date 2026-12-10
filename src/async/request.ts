import { runUntracked } from '../tracking';
import type { AsyncFetcher, CancelReason, CancelRequest } from '../types';

type CancelReasonName = keyof CancelReason;

function createCancelReason(name: CancelReasonName): CancelReason {
  return Object.freeze({
    replaced: name === 'replaced',
    cancelled: name === 'cancelled',
    reset: name === 'reset',
    unmounted: name === 'unmounted',
  });
}

// The four reasons are created once and shared, so cancelling a request allocates nothing
export const REPLACED = /* @__PURE__ */ createCancelReason('replaced');
export const CANCELLED = /* @__PURE__ */ createCancelReason('cancelled');
export const RESET = /* @__PURE__ */ createCancelReason('reset');
export const UNMOUNTED = /* @__PURE__ */ createCancelReason('unmounted');

/** One call of the fetcher, from the moment it starts until it settles or is cancelled. */
export interface AsyncRequest {
  /** What the fetcher registered with `onCancel()`. Stays `undefined` for a fetcher that never did. */
  cancelFunctions: CancelRequest[] | undefined;
  /** Why the request was cancelled, once it has been. */
  cancelReason: CancelReason | undefined;
  /** Resolves the promise that `.fetch()` / `.refetch()` returned for this request. */
  finishRequest: () => void;
  readonly settledPromise: Promise<void>;
}

export function createRequest(): AsyncRequest {
  // Assigned synchronously by the Promise constructor, before `createRequest` returns
  let finish!: () => void;
  const promise = new Promise<void>((resolve) => {
    finish = resolve;
  });
  return {
    cancelFunctions: undefined,
    cancelReason: undefined,
    finishRequest: finish,
    settledPromise: promise,
  };
}

/**
 * The request whose fetcher is being called right now. It is set only for the
 * synchronous part of that call, which is why `onCancel()` must run before the
 * fetcher's first `await`: afterwards nothing says which request is asking.
 */
let requestBeingStarted: AsyncRequest | undefined;

/**
 * Called inside a fetcher to say how to cancel the request it is starting:
 *
 *     const controller = new AbortController();
 *     onCancel(() => controller.abort());
 *
 * Any library fits, because the fetcher supplies the cancelling. The function is
 * told why it is called (`reason.replaced`, `.cancelled`, `.reset`, `.unmounted`),
 * so the developer decides which of those should really abort the work.
 */
export function onCancel(cancelRequest: CancelRequest): void {
  const request = requestBeingStarted;
  if (request === undefined) {
    throw new Error('Rocket State: call onCancel() in a fetcher, before its first await');
  }
  if (typeof cancelRequest !== 'function') {
    // Said here, where the mistake is, and not when the request is cancelled
    throw new TypeError('Rocket State: onCancel() takes a function');
  }
  const cancelReason = request.cancelReason;
  if (cancelReason !== undefined) {
    // The fetcher started the request that replaced this one before it came here
    // (a callback it called fetched again). Nobody will cancel this request later:
    // it is over already, and the function is told so now.
    runUntracked(() => cancelRequest(cancelReason));
    return;
  }
  if (request.cancelFunctions === undefined) {
    request.cancelFunctions = [];
  }
  request.cancelFunctions.push(cancelRequest);
}

/**
 * Calls the fetcher for `request` and takes up what it returned: `settle` is told,
 * once, whether the request was fulfilled and with what, or failed and why.
 *
 * Whatever goes wrong between calling the fetcher and hearing from what it returned
 * is a failure of the request, like a rejection: a fetcher that throws, a `then`
 * that throws as it is read or called. `then` is read once and called directly, so
 * a native promise is heard from as soon as it settles, and a `then` that calls
 * back twice is heard once. A value that is no thenable is a success.
 *
 * All of it untracked: a pod the fetcher reads, or a `then` getter of a transport
 * adapter, is not a dependency of the satellite or the computed pod that happened
 * to call `.fetch()`, which would otherwise start the request again whenever that
 * pod changes.
 */
export function callFetcher<Data, Args extends ReadonlyArray<unknown>>(
  fetcher: AsyncFetcher<Data, Args>,
  args: Args,
  request: AsyncRequest,
  settle: (isFulfilled: boolean, outcome: unknown) => void,
): void {
  let hasAnswered = false;
  const answer = (isFulfilled: boolean, outcome: unknown): void => {
    if (!hasAnswered) {
      hasAnswered = true;
      settle(isFulfilled, outcome);
    }
  };
  // Heard a moment later, as a rejection is, never in the middle of `.fetch()`
  const answerLater = (isFulfilled: boolean, outcome: unknown): void =>
    void Promise.resolve().then(() => answer(isFulfilled, outcome));
  runUntracked(() => {
    // A fetcher may start another async pod's request: remember whose turn it was
    const outerRequest = requestBeingStarted;
    requestBeingStarted = request;
    try {
      let result: unknown;
      try {
        result = fetcher(...args);
      } finally {
        // Restored in `finally` so a throwing fetcher never leaves `onCancel()` pointing at it
        requestBeingStarted = outerRequest;
      }
      const then = (result as PromiseLike<Data> | null | undefined)?.then;
      if (typeof then === 'function') {
        then.call(
          result,
          (value) => answer(true, value),
          (reason: unknown) => answer(false, reason),
        );
      } else {
        answerLater(true, result);
      }
    } catch (error) {
      answerLater(false, error);
    }
  });
}

/** The request settled on its own: there is nothing left to cancel. */
export function settleRequest(request: AsyncRequest): void {
  request.cancelFunctions = undefined;
  request.finishRequest();
}

/**
 * Stops waiting for `request` and tells every function it registered why.
 * Each function is called exactly once, even if an earlier one throws; the first
 * error is then rethrown to whoever caused the cancellation.
 */
export function cancelRequest(request: AsyncRequest, reason: CancelReason): void {
  const cancelFunctions = request.cancelFunctions;
  request.cancelFunctions = undefined;
  request.cancelReason = reason;
  request.finishRequest();
  if (cancelFunctions === undefined) {
    return;
  }
  const errors: unknown[] = [];
  for (const cancelFunction of cancelFunctions) {
    try {
      // Untracked: a pod the function reads is not a dependency of the satellite
      // that happened to replace or cancel the request
      runUntracked(() => cancelFunction(reason));
    } catch (error) {
      errors.push(error);
    }
  }
  if (errors.length > 0) {
    throw errors[0];
  }
}
