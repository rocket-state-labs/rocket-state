---
title: rocket-state/async
description: Reference for asyncPod and onCancel - remembered arguments, the newest-request guard, and cancellation that works with any request library.
---

# `rocket-state/async`

```ts
import { asyncPod, onCancel } from 'rocket-state/async';
import type {
  AsyncFetcher,
  AsyncPodOptions,
  AsyncPodState,
  AsyncPod,
  CancelReason,
  CancelRequest,
} from 'rocket-state/async';
```

Works without React. For an async pod owned by one component, see
[`useAsyncPod()`](/reference/react#useasyncpod).

## `asyncPod()` {#asyncpod}

```ts
function asyncPod<Data, Args extends ReadonlyArray<unknown>>(
  fetcher: AsyncFetcher<Data, Args>,
  options?: AsyncPodOptions<Data, Args>,
): AsyncPod<Data, Args>;

type AsyncFetcher<Data, Args extends ReadonlyArray<unknown>> = (...args: Args) => Promise<Data>;
```

| Option | Type | Default | Description |
| :-- | :-- | :-- | :-- |
| `initialArgs` | `Args` | none | Starts the first fetch at once with these arguments, and remembers them |
| `initialData` | `Data` | `undefined` | The value of `data` before the first fetch resolves |
| `identify` | `string` | none | Reports each status change as `asyncPod/<identify>` with `{ status, args }` |

### Guarantees

<RequestLife />

- Only the newest request can write `data` or `error`. A replaced, cancelled or reset request's
  response is discarded, whether it resolved or rejected.
- The rejection of a cancelled request (an `AbortError`, say) never reaches `error`.
- The promise from `.fetch()` and `.refetch()` never rejects. It resolves when its request settles
  or is cancelled.
- A fetcher that throws synchronously is treated as a rejection, and so is a returned promise whose
  `then` throws as it is read or called. A `then` that calls back twice is heard once.
- A rejection with `undefined` is stored as an `Error`
  (`Rocket State: the request was rejected without a reason`), so `error !== undefined` always
  means the last request failed. Any other reason, `null` included, is stored as it is. `error`
  stays while the next request loads.
- The fetcher runs untracked: a pod it reads with `.get()` is not a dependency of the satellite or
  computed pod that called `.fetch()`. Nor is a pod read while the promise it returned is taken up
  (a `then` getter, a subclass of `Promise`).
- Each status change is one write, so a reader of several fields reacts once.
- `.cancel()` with nothing in flight does nothing.
- A function registered with `onCancel()` that throws is rethrown from what caused the cancellation,
  after the other registered functions ran and any new request started. After `.cancel()`,
  `isLoading` is `false` all the same. When a listener of that throws too, the cancel function's
  error, which came first, is the one thrown.
- A cancel function may start a request. That request is then the one in flight: `.cancel()` leaves
  the pod loading, and a `.fetch()` that was replacing the old request gives way to it (its promise
  resolves, and the fetcher is not called for it). It gives way just the same when the cancel
  function cancels that request again at once, or resets the pod: what was asked for last stands.

### Members

| Member | Type | Description |
| :-- | :-- | :-- |
| `state` | `ReadonlyPod<AsyncPodState<Data>>` | All four fields as one read-only pod. What to list in `restorePods({ only })` or `{ except }` |
| `data` | `ReadonlyPod<Data \| undefined>` | The result of the latest successful request, or `initialData`. Kept when a request fails |
| `error` | `ReadonlyPod<unknown>` | The rejection reason of the latest request, or `undefined`. Cleared on success |
| `isLoading` | `ReadonlyPod<boolean>` | `true` while a request is in flight |
| `isReady` | `ReadonlyPod<boolean>` | `true` once a request has succeeded |
| `fetch(...args)`, `fetch(...args, origin)` | `(...args: Partial<Args>) => Promise<void>` | Starts a request with new arguments and remembers them |
| `refetch(origin?)` | `(origin?: Origin) => Promise<void>` | Starts a request with the remembered arguments |
| `cancel(origin?)` | `(origin?: Origin) => void` | Stops waiting for the request in flight. `data` and `error` keep their values |

An [`origin()`](/reference/core#origin) is never a fetcher argument and is never remembered. The one
given to `fetch` or `refetch` (or the one active when they are called) is shown on every report of
that request; a `cancelled` report shows the one given to `cancel`.

`data`, `error`, `isLoading` and `isReady` are child pods of `state`, and have child pods of their
own: `user$.data.name.get()`.

### Remembered arguments

| Event | Remembered arguments | Request in flight | State |
| :-- | :-- | :-- | :-- |
| Created with `initialArgs` | `initialArgs` | Started | `isLoading: true` |
| Created without | None | None | Idle |
| `.fetch(...args)` | Replaced by position; `undefined` or an omitted trailing argument keeps the old value | Told `replaced`; a new one starts | `isLoading: true` |
| `.refetch()` | Unchanged (with nothing remembered, the fetcher is called with no arguments) | Told `replaced`; a new one starts | `isLoading: true` |
| `.cancel()` | Unchanged | Told `cancelled` | `isLoading: false`; `data` and `error` kept |
| Reset by `restorePods()` | Back to `initialArgs`, or none | Told `reset` | The initial state. No new fetch starts |
| Owning component unmounts (`useAsyncPod`) | n/a | Told `unmounted` | Nothing is written |

Learn: [`asyncPod()`](/learn/async/fetch-data#asyncpod), [`.fetch()`](/learn/async/fetch-data#fetch),
[`.refetch()`](/learn/async/fetch-data#refetch), [`.cancel()`](/learn/async/fetch-data#cancel).

## `onCancel()` {#oncancel}

```ts
function onCancel(cancelRequest: CancelRequest): void;

type CancelRequest = (reason: CancelReason) => void;

interface CancelReason {
  readonly replaced: boolean;
  readonly cancelled: boolean;
  readonly reset: boolean;
  readonly unmounted: boolean;
}
```

Called inside a fetcher to say how to cancel the request it is starting:

```ts
const posts$ = asyncPod((userId: string) => {
  const controller = new AbortController();
  onCancel(() => controller.abort());
  return fetch(`/api/users/${userId}/posts`, { signal: controller.signal }).then((response) =>
    response.json(),
  );
});
```

| Flag | `true` when |
| :-- | :-- |
| `replaced` | A newer `.fetch()` or `.refetch()` took over |
| `cancelled` | `.cancel()` was called |
| `reset` | `restorePods()` reset the pod |
| `unmounted` | The component that owns the pod (`useAsyncPod`) unmounted |

- Must be called during the synchronous start of a fetcher, before its first `await`. Anywhere else
  it throws `Rocket State: call onCancel() in a fetcher, before its first await`.
- Given anything but a function it throws a `TypeError`, `Rocket State: onCancel() takes a function`,
  where it is called.
- May be called more than once per request; every registered function is called.
- Each function is called at most once, and never after its request settled.
- Exactly one flag is `true`. The four reason objects are created once, frozen and shared.
- No library is assumed: anything that can be cancelled (`fetch` with `AbortController`, axios,
  gRPC, RxJS, XHR) fits. Read the flags to decide, for example `if (!reason.replaced) controller.abort()`.

Learn: [`onCancel()`](/learn/async/fetch-data#oncancel).

<p class="next">Next <a href="/reference/reducer">rocket-state/reducer</a></p>
