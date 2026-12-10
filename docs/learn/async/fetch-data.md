---
title: Fetch data
description: Turn an async function into reactive data, error and loading pods, with remembered arguments, out-of-order protection and cancellation that works with any library.
---

# Fetch data

<p class="lede">Wrap any async function and get <code>data</code>, <code>error</code>, <code>isLoading</code> and <code>isReady</code> as pods. Arguments are remembered, a slow old response can never overwrite a newer one, and cancelling works with whatever request library you use.</p>

```ts
import { asyncPod } from 'rocket-state/async';

const user$ = asyncPod((userId: string) => fetch(`/users/${userId}`).then((response) => response.json()));

user$.fetch('ada'); // isLoading is true, then data holds the user
user$.fetch('grace'); // replaces the first request: only this one may write
user$.refetch(); // 'grace' again
```

Ask twice and watch which answer lands:

<LiveStage chapter="async" />

In an app, with a request that can be aborted and a component for each piece of the state:

```tsx
import React from 'react';
import { asyncPod, onCancel } from 'rocket-state/async';
import { Satellite, usePodValue } from 'rocket-state/react';

interface Post {
  id: string;
  title: string;
}

export const posts$ = asyncPod(
  (userId: string, page: number): Promise<Post[]> => {
    const controller = new AbortController();
    onCancel(() => controller.abort());
    return fetch(`/posts/${userId}?page=${page}`, { signal: controller.signal }).then((response) =>
      response.json(),
    );
  },
  { initialArgs: ['ada', 1], identify: 'Posts' },
);

function Posts() {
  const posts = usePodValue(posts$.data);
  return <ul>{posts?.map((post) => <li key={post.id}>{post.title}</li>)}</ul>;
}

export function PostList() {
  // PostList renders once: the notice and the list each follow their own pod
  return (
    <section>
      <Satellite>{() => (posts$.isLoading.get() ? <p>Loading…</p> : null)}</Satellite>
      <Satellite>{() => (posts$.error.get() !== undefined ? <p>Could not load the posts.</p> : null)}</Satellite>
      <Posts />
      <button onClick={() => posts$.fetch(undefined, 2)}>Page 2</button>
      <button onClick={() => posts$.refetch()}>Refresh</button>
      <button onClick={() => posts$.cancel()}>Stop</button>
    </section>
  );
}
```

## `asyncPod()` {#asyncpod}

```ts
asyncPod(fetcher)
asyncPod(fetcher, { initialArgs, initialData, identify })
```

A **pod** is a reactive value. `asyncPod()` from `rocket-state/async` gives you a group of read-only pods that follow one async function, plus three methods to drive it.

| Member | Type | Meaning |
| :-- | :-- | :-- |
| `state` | `ReadonlyPod<AsyncPodState<Data>>` | The whole `{ data, error, isLoading, isReady }` record as one pod |
| `data` | `ReadonlyPod<Data \| undefined>` | Result of the latest successful fetch, or `initialData` |
| `error` | `ReadonlyPod<unknown>` | Rejection reason of the latest fetch, or `undefined` |
| `isLoading` | `ReadonlyPod<boolean>` | `true` while a request is in flight |
| `isReady` | `ReadonlyPod<boolean>` | `true` once any fetch has succeeded |
| `fetch(...args)` | `(...args: Partial<Args>) => Promise<void>` | Starts a request with new arguments and remembers them |
| `refetch()` | `() => Promise<void>` | Starts a request with the remembered arguments |
| `cancel()` | `() => void` | Stops waiting for the request in flight |

| Option | Meaning |
| :-- | :-- |
| `initialArgs` | The first arguments. When given, the first fetch starts at once, inside `asyncPod()` |
| `initialData` | The value of `data` before the first fetch resolves |
| `identify` | A label for Redux DevTools |

`data`, `error`, `isLoading` and `isReady` are child pods of `state`. `data` is an ordinary read-only pod, so its own child pods work too: `user$.data.name.get()`.

### The lifecycle

| Moment | `isLoading` | `data` | `error` | `isReady` |
| :-- | :-- | :-- | :-- | :-- |
| Created without `initialArgs` | `false` | `initialData` | `undefined` | `false` |
| Created with `initialArgs` | `true`: the first request has left | `initialData` | `undefined` | `false` |
| Request started | `true` | unchanged | unchanged | unchanged |
| Request resolved | `false` | the result | `undefined` | `true` |
| Request rejected | `false` | **unchanged** (previous data kept) | the reason | unchanged |
| `.cancel()` | `false` | unchanged | unchanged | unchanged |

A failure keeps the previous `data`, so a screen can keep showing the last good result next to an error message. In the same way `error` stays while the next request is loading, and is cleared by the next success. A fetcher that throws synchronously is treated like a rejected promise (so is a returned promise whose `then` throws, as a transport adapter's may), and one that rejects with nothing at all still leaves an `Error` in `error` ([`the request was rejected without a reason`](/learn/practice/errors#rejected-without-reason)), so `error !== undefined` always means "the last request failed". Each transition is one write, so a component or satellite reading several of these pods reacts once.

<RequestLife />

## `.fetch()` {#fetch}

```ts
posts$.fetch(...args)
posts$.fetch(...args, origin('RefreshButton'))
```

An async pod remembers one set of arguments. `initialArgs` sets them, `.fetch()` changes them, and `.refetch()` repeats them.

`.fetch()` replaces arguments **by position**. Pass `undefined`, or leave an argument off the end, to keep the value remembered for that position:

```ts
import { asyncPod } from 'rocket-state/async';

declare function fetchPosts(userId: string, page: number): Promise<string[]>;

const posts$ = asyncPod(fetchPosts); // idle: nothing remembered, nothing fetched
posts$.fetch('ada', 1); // fetchPosts('ada', 1)
posts$.fetch('grace'); // fetchPosts('grace', 1)
posts$.fetch(undefined, 2); // fetchPosts('grace', 2)
posts$.refetch(); // fetchPosts('grace', 2)
```

::: warning `undefined` means "keep"
Because `undefined` means "keep what you have", it cannot be sent on purpose once a position holds a value. Use `null` for "no value" in arguments you may need to clear.
:::

An [`origin()`](/learn/practice/origin#requests) after the last argument (`posts$.fetch('ada', 2, origin('RefreshButton'))`) names where the request was started. It is not handed to the fetcher and not remembered, and it is on every report of that request, the `success` or `error` that arrives later included. `.refetch()` and `.cancel()` take one as their only argument.

### Only the newest request can write

Whenever a request is replaced by a newer `.fetch()` or `.refetch()`, cancelled or reset, its response is **discarded** when it arrives, whether it resolved or rejected. A slow, stale response can never overwrite newer state, and the error a cancelled request rejects with (an `AbortError`, say) never lands in `error`.

```ts
search$.fetch('ro');
search$.fetch('rocket'); // if 'ro' answers later, its result is ignored
```

### The promise never rejects

The promise returned by `.fetch()` and `.refetch()` **never rejects**. It resolves once that request settles **or is cancelled**. Read `error` to find out how it ended:

```ts
await posts$.fetch('ada');
if (posts$.error.peek() !== undefined) {
  // show the failure
}
```

## `.refetch()` {#refetch}

```ts
posts$.refetch()
```

`.refetch()` takes no arguments for the fetcher. It starts a new request with the remembered arguments: `initialArgs`, or those of the latest `.fetch()`. With nothing remembered it calls the fetcher with no arguments, which is all a fetcher without parameters needs:

```ts
import { asyncPod } from 'rocket-state/async';

const status$ = asyncPod(() => fetch('/status').then((response) => response.json()));

status$.refetch(); // fetches /status
```

Like `.fetch()`, it replaces any request in flight, and the replaced one is told `reason.replaced`.

## `.cancel()` {#cancel}

```ts
posts$.cancel()
```

`.cancel()` stops waiting for the request in flight. `isLoading` becomes `false`, and `data` and `error` keep their values. The request's cancel functions are told `reason.cancelled`. With nothing in flight it does nothing.

## `onCancel()` {#oncancel}

```ts
onCancel((reason) => { /* stop the work */ })
```

Discarding a response does not stop the network call, and every library stops one differently. Rocket State never assumes how yours does, so any of them fits: the fetcher says how, with `onCancel()` from `rocket-state/async`:

```ts
import { asyncPod, onCancel } from 'rocket-state/async';

const posts$ = asyncPod((userId: string, page: number) => {
  const controller = new AbortController();
  onCancel(() => controller.abort());
  return fetch(`/posts/${userId}?page=${page}`, { signal: controller.signal }).then((response) =>
    response.json(),
  );
});
```

Nothing about `fetch` is assumed. Whatever your library calls "cancel" goes in the function (axios, gRPC, RxJS, XHR all fit):

```ts
import { asyncPod, onCancel } from 'rocket-state/async';

declare const grpcClient: {
  getReport(request: { reportId: string }): { response: Promise<string>; cancel(): void };
};

const report$ = asyncPod((reportId: string) => {
  const call = grpcClient.getReport({ reportId });
  onCancel(() => call.cancel());
  return call.response;
});
```

### You choose when

The function you register is told **why** it is being called. Exactly one flag is `true`:

| Flag | The request stopped being wanted because |
| :-- | :-- |
| `reason.replaced` | a newer `.fetch()` or `.refetch()` took over |
| `reason.cancelled` | `.cancel()` was called |
| `reason.reset` | `restorePods()` reset the pod |
| `reason.unmounted` | the component that owns the pod unmounted ([`useAsyncPod()`](#useasyncpod)) |

```ts
// Let a replaced request finish on the server; abort in every other case
onCancel((reason) => {
  if (!reason.replaced) controller.abort();
});
```

Ignoring the reason, as in the first example, cancels in every case.

### Rules

- **Call `onCancel()` before the fetcher's first `await`.** Called anywhere else it throws `Rocket State: call onCancel() in a fetcher, before its first await`.
- **Give it a function.** `onCancel(controller.abort())` calls `abort` on the spot and hands over `undefined`: that throws `Rocket State: onCancel() takes a function`, there and then.
- You may call it more than once per request. Every function you register is called.
- Each function is called at most once, and never after its request has settled.
- A fetcher that never calls `onCancel()` loses nothing but the aborting: its late response is still discarded.
- A cancel function may reset state (`restorePods()`), also the async pod's own. If it does while its request is being replaced, the request that would have replaced it is not sent: [a reset is final](/reference/caveats#reset-async). The same holds when it starts a request there, also one it cancels again at once: what it asked for came last.

## Resetting

`restorePods()` returns a changed async pod to its initial state:

| | After `restorePods()` |
| :-- | :-- |
| State | Back to the initial state (`initialData`, no error, not loading, not ready) |
| Remembered arguments | Back to `initialArgs`, or to nothing |
| Request in flight | Told `reason.reset`; its response is discarded |
| A new fetch | **Not started.** Call `.refetch()` for that, which repeats `initialArgs` also when it is called in the same `launchPods()` as the reset |

To keep or reset one async pod on purpose, list its `state`: `restorePods({ except: [user$.state] })` or `restorePods({ only: [user$.state] })`. `except: [user$.data]` keeps the data and resets the rest, the request in flight included. See [Undo, reset and restore](/learn/state/restore-pods#restorepods).

## `useAsyncPod()` {#useasyncpod}

```ts
useAsyncPod(fetcher)
useAsyncPod(fetcher, { initialArgs, initialData, identify })
```

`useAsyncPod()` from `rocket-state/react` takes the arguments of `asyncPod()` and gives one async pod per mounted component: the request starts when the component mounts and is told `reason.unmounted` when it goes away.

```tsx
import React from 'react';
import { onCancel } from 'rocket-state/async';
import { Satellite, useAsyncPod, usePodValue } from 'rocket-state/react';

interface Post {
  id: string;
  title: string;
}

export function Posts({ userId }: { userId: string }) {
  const posts$ = useAsyncPod(
    (id: string, page: number): Promise<Post[]> => {
      const controller = new AbortController();
      onCancel(() => controller.abort());
      return fetch(`/posts/${id}?page=${page}`, { signal: controller.signal }).then((response) =>
        response.json(),
      );
    },
    { initialArgs: [userId, 1] },
  );
  const posts = usePodValue(posts$.data);

  return (
    <section>
      <Satellite>{() => (posts$.isLoading.get() ? <p>Loading…</p> : null)}</Satellite>
      <ul>{posts?.map((post) => <li key={post.id}>{post.title}</li>)}</ul>
      <button onClick={() => posts$.fetch(undefined, 2)}>Page 2</button>
    </section>
  );
}
```

| What | When |
| :-- | :-- |
| The first fetch (with `initialArgs`) | When the component mounts, in an effect, never during render |
| `isLoading` | Already `true` on the first render, so there is no flash of an idle state |
| Without `initialArgs` | Idle until you call `.fetch()` or `.refetch()` |
| The fetcher that is called | The one from the latest render React committed, so it may read props, and reads the ones on screen |
| The options | Read once. When a prop changes, call `posts$.fetch(newUserId)` yourself |
| Unmounting | The request in flight is told `reason.unmounted`; nothing is written afterwards, and a `.fetch()` on the pod of a component that is gone starts nothing |
| Mounting again (`<StrictMode>`, `<Activity>`) | A request that unmounting cut short starts again, with the arguments it had. Not after a reset: a pod reset while hidden comes back idle, as one reset on screen stays idle |
| A bare `restorePods()` | Leaves it alone. `restorePods({ only: [posts$.state] })` resets it |

- On a server no effect runs, so nothing is fetched there. With `initialArgs` the pod renders as loading.
- In `<StrictMode>` development builds React mounts, unmounts and mounts again. The first request is told `reason.unmounted` and a new one starts, so exactly one request ends up live and its data lands. That is React checking your cleanup, and it passes.
- Outside React, `await liftoff(user$.isReady)` waits for the first successful load. [Liftoff](/learn/state/liftoff#liftoff) waits until something is true, then runs once.

## One request, on purpose {#one-request}

An async pod holds one request, the newest. That is deliberate: there are no cache keys to design, nothing to invalidate, and two answers can never arrive in the wrong order. Give each resource its own async pod.

| You need | Use |
| :-- | :-- |
| One resource on screen, refetched when its arguments change | An async pod, as on this page |
| The same request under many keys, each kept | [A cache of async pods by key](/recipes/data#keyed-async-cache): a short recipe, yours to change |
| Polling, retry, load more, optimistic updates, Suspense | [The data recipes](/recipes/data#polling-and-retry) |
| A shared cache with refetch on focus, retries and stale times chosen for you | A query library. Its hook's result becomes pods through [`useSyncedPod()`](/learn/react/synced-pod#usesyncedpod), so the tree under it still renders field by field |

[Why one request](/why/trade-offs#requests) has the reasoning.

With `identify`, every transition has a name your [coding agent](/learn/practice/mcp#mcp-option) and [Redux DevTools](/learn/practice/devtools#identify) see: `asyncPod/Posts` with `{ status, args }`, where `status` is `'loading'`, `'success'`, `'error'`, `'cancelled'` or `'reset'`.

## Good to know

- Two components that call `.fetch()` on one async pod with different arguments replace each other's request. Give each resource [its own](#one-request).
- `data` holds the resolved value itself. Do not mutate it; it is shared with every reader.
- A cancel function that throws is rethrown from whatever caused the cancellation (`.fetch()`, `.cancel()`, `restorePods()`), after the others have been called and the new request has started. The pod is left as that cancellation leaves it: after `.cancel()`, `isLoading` is `false`. If a listener of that throws as well, the cancel function's error is the one thrown: it came first.
- **A cancel function may start a request**, to retry for example. That request is then the one in flight: `.cancel()` leaves the pod loading, and a `.fetch()` that was replacing the old request gives way to it. Not when it is told of a reset or of its component unmounting (`reason.reset`, `reason.unmounted`): a fetch asked for then starts nothing.
- **A cancel function is not tracked either**, and one registered after its request was already replaced (the fetcher called something that fetched again first) is called at once.
- **A listener that throws does not stop a request.** A listener of `isLoading` or `data` that throws as the request starts or settles is [reported](/reference/caveats#reported-errors), and the request goes on: it starts, it settles, and `.fetch()` resolves.
- **The fetcher is not tracked.** A pod it reads with `.get()` (a token, a base URL) does not become a dependency of the satellite or computed pod that called `.fetch()`, and neither does one read while the promise it returns is taken up (a `then` getter of a transport adapter, a subclass of `Promise`). What that caller reads itself, to pass as an argument, still does: `satellite(() => results$.fetch(query$.get()))` searches again when the query changes, and not when the token does.
- **Inside a `<Suspense>` boundary, create the async pod above it.** A component that calls `useAsyncPod()` and suspends on its own first request never mounts, so the request never starts. The [Suspense recipe](/recipes/data#suspense) shows the shape that works.
- `asyncPod()` with `initialArgs` at module level fetches as soon as the module is evaluated, which includes a server render.

**Recipes on top of an async pod:** [a cache of requests by key](/recipes/data#keyed-async-cache), [polling and retry](/recipes/data#polling-and-retry), [load more](/recipes/data#load-more), [optimistic updates](/recipes/data#optimistic-update) and [Suspense](/recipes/data#suspense).

<p class="next">Next <a href="/learn/actions/reducers">Redux-style reducers</a></p>
