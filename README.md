<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/public/logo-dark.svg">
    <img src="./docs/public/logo-light.svg" alt="The Rocket State logo: a rocket leaving a cloud" width="168">
  </picture>
</p>

<h1 align="center">Rocket State</h1>

<p align="center">
  <strong>State your AI can actually see.</strong><br>
  For the state library you have, and for our own.
</p>

Keep the state library you have. Run one command, and the coding agent driving your app reads what
every interaction did to your state: what changed, what changed it, and what threw. Redux, Zustand,
MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query and React's own hooks each report
with one call per store. And Rocket State's own engine, built from the ground up around the same
server, also tells your agent who made each write you name and what it woke up.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/public/readme/agent-dark.svg">
  <img src="./docs/public/readme/agent-light.svg" alt="A coding agent is told the cart badge stays at 0. It reads Cart.items from the Rocket State MCP server with get_state and keeps the cursor, clicks Add to cart in the running app, then calls wait_for_event with that cursor: pod/Cart changed Cart.items[0] from AddButton, and the write woke satellite/SaveCart and computedPod/Total. The state is right and the screen is not, so it changes CartBadge.tsx from .peek() to usePodValue, and the badge shows 1." width="880">
</picture>

_The replay from [rocket-state.com](https://rocket-state.com), here with Rocket State's own pods: the
agent reads what each click did to the state, and fixes the component that never read it. The home
page plays the same bug for every library._

## Bring your own state

<picture>
  <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="./docs/public/readme/libraries-narrow-dark.svg">
  <source media="(max-width: 600px)" srcset="./docs/public/readme/libraries-narrow-light.svg">
  <source media="(prefers-color-scheme: dark)" srcset="./docs/public/readme/libraries-dark.svg">
  <img src="./docs/public/readme/libraries-light.svg" alt="The libraries the Rocket State MCP server reads: Rocket State, Redux, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query, React hooks, and any other store." width="880">
</picture>

Every library has pages of its own, from the first call to every event the agent reads:
[Redux](https://rocket-state.com/libraries/redux/) ·
[Zustand](https://rocket-state.com/libraries/zustand/) ·
[MobX](https://rocket-state.com/libraries/mobx/) ·
[Valtio](https://rocket-state.com/libraries/valtio/) ·
[Jotai](https://rocket-state.com/libraries/jotai/) ·
[Recoil](https://rocket-state.com/libraries/recoil/) ·
[Legend-State](https://rocket-state.com/libraries/legend-state/) ·
[XState](https://rocket-state.com/libraries/xstate/) ·
[TanStack Query](https://rocket-state.com/libraries/tanstack-query/) ·
[React hooks](https://rocket-state.com/libraries/react/) ·
[any other store](https://rocket-state.com/agent/any-store).

**1. Give your agent the server.** It ships in the package and needs nothing but Node:

```sh
npm install rocket-state
claude mcp add rocket-state -- npx rocket-state mcp
```

Rocket State is in **alpha** (`0.1.0-alpha`). `npm install rocket-state` installs the newest
release.

Cursor, Codex and any other MCP client start the same command:
[Run the server, connect your agent](https://rocket-state.com/agent/connect).
`npx rocket-state skills` teaches your agent the loop.

**2. Report your store.** One switch in the app's entry file, in development only, and one call per
store:

```ts
// main.ts
import { rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable();
}
```

```ts
// store.ts
import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { reduxReporter } from 'rocket-state/adapters/redux';

const cart = createSlice({
  name: 'cart',
  initialState: { items: [] as string[] },
  reducers: {
    added(state, action: PayloadAction<string>) {
      state.items.push(action.payload);
    },
  },
});

export const { added } = cart.actions;

export const store = configureStore({
  reducer: { cart: cart.reducer },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(reduxReporter({ identify: 'Shop' })),
});
```

**3. Ask.** The agent calls `status`, whose cursor marks now, clicks Add to cart, and
`wait_for_event` with that cursor returns what the click did:

```json
{
  "events": [
    {
      "id": 55101763446002,
      "msSinceSessionStart": 411,
      "type": "redux/Shop",
      "action": { "type": "cart/added", "payload": "fuel-cell" },
      "changes": [{ "path": "Shop.cart.items[0]", "after": "fuel-cell" }]
    }
  ],
  "cursor": "55101763447-55101763446002",
  "timedOut": false
}
```

The click reached the state, `cart/added` did it, and if the cart on screen is still empty, the
fault is in the component that reads it. The agent stops guessing from the screen. Every library
reports the same way:

| Library | Import | Connect it with | The agent also sees |
| :-- | :-- | :-- | :-- |
| [Redux, Redux Toolkit](https://rocket-state.com/libraries/redux/) | `rocket-state/adapters/redux` | `reduxReporter()`, the last middleware | Each action, a reducer that threw, state changed in place |
| [Zustand](https://rocket-state.com/libraries/zustand/) | `rocket-state/adapters/zustand` | `zustandReporter()` | The action named in `set()`, a `persist` hydration |
| [MobX](https://rocket-state.com/libraries/mobx/) | `rocket-state/adapters/mobx` | `reportMobxObservable()` | The action by name with its arguments, the reactions that wrote |
| [Valtio](https://rocket-state.com/libraries/valtio/) | `rocket-state/adapters/valtio` | `reportValtioProxy()` | One event per turn of writes |
| [Jotai](https://rocket-state.com/libraries/jotai/) | `rocket-state/adapters/jotai` | `reportJotaiAtoms()`, `reportJotaiFamily()` | The atom written, with its arguments |
| [Recoil](https://rocket-state.com/libraries/recoil/) | `rocket-state/adapters/recoil` | `<ReportRecoilState />` inside the `<RecoilRoot>` | Atoms by key, selectors by their value |
| [Legend-State 1, 2 and 3](https://rocket-state.com/libraries/legend-state/) | `rocket-state/adapters/legend-state` | `reportLegendObservable()` | `sync` and `persist` origins, the sync state and its pending changes |
| [XState, XState Store](https://rocket-state.com/libraries/xstate/) | `rocket-state/adapters/xstate` | `xstateInspector()`, `reportXStateStore()` | Each event and its sender, the events the state handles now |
| [TanStack Query](https://rocket-state.com/libraries/tanstack-query/) | `rocket-state/adapters/tanstack-query` | `reportQueryClient()` | Every query and mutation, with the cache's action |
| [React's hooks](https://rocket-state.com/libraries/react/) | `rocket-state/adapters/react` | `useState`, `useReducer`, `useMemo`, `useActionState`, `useOptimistic`, `useReport`, given `{ identify }` | The component that made the call, the actions of a render |
| [Any other store](https://rocket-state.com/agent/any-store) | `rocket-state/adapters` | `reportStore(subscribe, getSnapshot)` | What changed, and the cause you describe |
| [What threw](https://rocket-state.com/agent/errors) | `rocket-state/adapters`, `/react` | `reportErrors()`, `reportRootErrors()` | Uncaught errors, rejections, what React caught |

- **Every store, one mission control.** Redux for the cart, TanStack Query for the stock, React's
  hooks for a form: each store reports under a label of its own into the one session, and the agent
  reads them all with the same tools, in the order things happened.
- **Alongside pods.** Turn the session on with `rocketStateReduxDevTools.enable({ mcp: {} })` from
  `rocket-state/devtools` instead, and your pods and your other stores appear side by side.
- **Nothing that sends in production.** The adapters load none of Rocket State's engine and send
  nothing until the session is on; behind a development check, a production build carries none
  of them but React's hooks, which your components call and which send nothing there.
- **Secrets stay in the app.** A value under a key such as `password` or `accessToken` is sent as
  `{ "__type": "Redacted" }`.

The whole loop, every tool and every field of an event:
**[Give your agent your state](https://rocket-state.com/agent/)**.

## Flight-tested on every release

Whichever supported version your app is on, its adapter has run against it. Every published release
of each library, from the oldest its adapter supports, is installed in a container of its own and put
through that adapter's tests. This table counts the releases that passed.

<!-- ADAPTER_COMPAT_START -->

| Library | Package | Verified releases | Releases | Newest verified | Verified Date |
| :--- | :--- | :--- | ---: | :--- | :--- |
| Redux | `redux` | `1.0.0` to `5.0.1` | 43 | `5.0.1` | 2026-12-11 |
| Redux Toolkit | `@reduxjs/toolkit` | `1.0.3` to `2.17.0` | 76 | `2.17.0` | 2026-12-23 |
| Zustand | `zustand` | `0.0.1` to `5.1.1` | 125 | `5.1.1` | 2026-12-22 |
| MobX | `mobx` | `6.0.0` to `7.1.9` | 82 | `7.1.9` | 2026-12-26 |
| Valtio | `valtio` | `1.0.0` to `2.3.2` | 74 | `2.3.2` | 2026-12-11 |
| Jotai | `jotai` | `2.0.0` to `3.1.1` | 76 | `3.1.1` | 2026-12-22 |
| Recoil | `recoil` | `0.0.11` to `0.7.7` | 24 | `0.7.7` | 2026-12-11 |
| Legend-State 1 and 2 | `@legendapp/state` | `1.2.0` to `2.1.15` | 62 | `2.1.15` | 2026-12-11 |
| Legend-State 3 (pre-releases) | `@legendapp/state` | `3.0.0-alpha.35` to `3.0.0-next.2` | 58 | `3.0.0-next.2` | 2026-12-18 |
| XState | `xstate` | `5.0.0` to `5.33.5` | 75 | `5.33.5` | 2026-12-11 |
| XState Store | `@xstate/store` | `1.0.0` to `4.3.0` | 60 | `4.3.0` | 2026-12-11 |
| TanStack Query | `@tanstack/query-core` | `4.0.0` to `5.108.10` | 387 | `5.108.10` | 2026-12-26 |
<!-- ADAPTER_COMPAT_END -->

A daily workflow tests each new release of these libraries the day it appears, and records it the
same way: when it passes, a pull request adds it to this table, and a maintainer merges it; when one
fails, it opens an issue. Every pull request runs the adapters against pinned releases of each
library, spread across its major versions. The table is generated from
[`compatibility/verified.json`](./compatibility/verified.json). See
[every release of every library, tested](https://rocket-state.com/why/adapter-compatibility).

## The engine: reactive state for React and TypeScript

_Adapters see your state from outside. We also built an engine that shows it from inside._

Rocket State's own engine is built from the ground up around the MCP server: a write says who made
it once you name it, and what it woke up, with no adapter to add. Put your state in a **pod**. Every field
becomes something a component can read on its own. Change one field and only the code that read
that field runs again: not the list around it, not the component above it.

```tsx
import React from 'react';
import { pod } from 'rocket-state';
import { usePodValue, Satellite } from 'rocket-state/react';

// A pod is a reactive value. Every key of it is a pod of its own.
const cart$ = pod({ items: [] as { name: string; price: number }[], coupon: '' });

export function CartBadge() {
  // Subscribes to the number of items. A new coupon does not re-render this.
  const count = usePodValue(cart$.items.length);
  return <span>{count}</span>;
}

export function Coupon() {
  // <Satellite> re-renders this one piece of text, not the component around it.
  return (
    <p>
      Coupon: <Satellite>{cart$.coupon}</Satellite>
    </p>
  );
}

cart$.items.push({ name: 'Fuel cell', price: 40 }); // from anywhere: no provider, no action
```

No provider, no store to configure, no selector to write for a field. React 16.8 through 19, and
React Native. **[Build something in 5 minutes](https://rocket-state.com/learn/quickstart)**

### Why the engine

| | |
| :-- | :-- |
| **A pod per field** | `state$.user.name` is a pod the moment you reach for it. Components subscribe to exactly the field they read. |
| **Re-render one expression** | `<Satellite>` updates one piece of text without re-rendering its component. `<Satellite.Each>` re-renders one row, not the list. |
| **Plain immutable values** | `.get()` returns ordinary objects, never proxies. A changed value always has a new reference, so `React.memo` and dependency arrays keep working. |
| **Derived state that cannot glitch** | `pod(() => ...)` is lazy and memoized. A value built from two others that change together is calculated once. |
| **React values in the same render** | `useSyncedPod()` mirrors a prop, or a hook you do not control, into a pod during the render that received it. |
| **Requests that cancel with any library** | `asyncPod()` remembers its arguments, lets only the newest request write, and `onCancel()` aborts the real request with any request library. |
| **DevTools that say why and where** | Label something with `identify` and Redux DevTools names the API you called and the pods that triggered it. Pass `origin('CheckoutButton')` to a write and it names the place that made the change. `broadcast('checkout started', { cartId })` puts an event that changes no state in the same list. |
| **Built around the MCP server** | Pods report to it natively: every write with the origin you give it, every reaction with the change that woke it (`triggeredBy`), and every event the app broadcasts. Turn it on with `enable({ mcp: {} })`. No browser extension needed, so it works in React Native too, and the stores your app keeps in other libraries report into the same session. |

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/public/readme/devtools-dark.svg">
  <img src="./docs/public/readme/devtools-light.svg" alt="A recreation of the Redux DevTools inspector listing Rocket State's reports. Each action is named after the API that made it and says which pods triggered it." width="880">
</picture>

_The Redux DevTools inspector, recreated from the library's real DevTools reports by
`pnpm docs:images`._

## Measured in real Chrome

Every state library in the charts ran the same app in the same Chrome on the same machine, with the
steps, warm-ups, CPU slowdowns and file serving of the official runner: the
[js-framework-benchmark](https://github.com/krausest/js-framework-benchmark) that Legend-State
publishes its own results from. Lower is better.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/public/readme/races-speed-dark.svg">
  <img src="./docs/public/readme/races-speed-light.svg" alt="Four benchmark races: selecting one row of 1,000, updating every 10th row, swapping two rows and creating 1,000 rows. In each, every library's time is shown as a bar next to Rocket State's, and Rocket State is fastest or tied." width="880">
</picture>

<!-- COMPARISON_SUMMARY_START -->
_This list is generated from the measurements by `pnpm bench:report`. "State libraries" are the 9 libraries in the charts._

- **Speed:** the fastest of the 9 state libraries on 8 of 9 operations (create rows; replace all rows; partial update; select row; remove row; create many rows; append rows to large table; clear rows), and level with the fastest on swap rows.
- **Memory:** the least memory of the 9 state libraries on 4 of 5 measurements (run memory; update every 10th row for 1k rows (5 cycles); creating/clearing 1k rows (5 cycles); run memory 10k).
- **Size:** the engine adds 8.09 KB gzip to an app. [What those bytes buy](https://rocket-state.com/why/trade-offs#bytes).
<!-- COMPARISON_SUMMARY_END -->

Every operation, every library, the method and the raw numbers are in
[BENCHMARKS.md](./BENCHMARKS.md) and on [rocket-state.com/why/speed](https://rocket-state.com/why/speed).
Run them yourself with `pnpm bench:report`.

### Against Legend-State, the closest library in design

<!-- BENCHMARK_SUMMARY_START -->
_This block is generated from [BENCHMARKS.md](./BENCHMARKS.md) by `pnpm bench:report`; the full tables, the method, and the raw result files are there._

Compared with Legend-State 2.1.15 and 3.0.0-beta.48 on the same machine, in the same runs.

**The 16 metrics of Legend-State's published "Fast" page** (krausest js-framework-benchmark, reproduced in real Chrome; lower is better on every metric):

- **Keyed (Rocket keyed vs Legend 2.x keyed and v3 keyed):** Rocket State is ahead on 13 of 16 and level on 2.
- **Non-keyed (Rocket recycled vs Legend 2.x optimized and v3 optimized):** Rocket State is ahead on 13 of 16 and level on 2.

**Bundle size** (one esbuild + gzip/brotli method for every library): Rocket State is smaller than both Legend-State versions on 4 of 8 measured bundle rows. Unpacked, Rocket State is 192,867 B (24.3%) smaller than the smaller Legend-State package.

**Micro-benchmarks** (Vitest bench): Rocket State is at least as fast as both Legend-State versions on every row.
<!-- BENCHMARK_SUMMARY_END -->

## A tour in two minutes

```ts
import { pod, satellite, liftoff, launchPods, restorePods } from 'rocket-state';

const state$ = pod({ user: { name: 'Ada', age: 36 }, theme: 'dark' });

// A computed pod: lazy, memoized, read-only
const greeting$ = pod(() => `Hello, ${state$.user.name.get()}`);

// A satellite: re-runs when a pod it read changes. No dependency array.
// It returns a pair, to stop it and to start it again.
const [stop, start] = satellite(() => console.log(greeting$.get())); // logs "Hello, Ada"

state$.user.name.set('Grace'); // logs "Hello, Grace"
state$.user.age.set(37); // logs nothing: nothing that ran read age

// liftoff: wait until something is true, then run once
liftoff(
  () => state$.user.age.get() >= 40,
  () => console.log('Forty'),
);

// launchPods: many writes, one reaction
launchPods(() => {
  state$.user.name.set('Linus');
  state$.theme.set('light');
});

restorePods(); // every pod back to the value it was created with (tests, log out)
```

```ts
import { origin, pod } from 'rocket-state';
import { broadcast } from 'rocket-state/devtools';
import { reducerPod } from 'rocket-state/reducer';

type CartAction = { type: 'added'; sku: string } | { type: 'cleared' };

const cart$ = reducerPod(
  (skus: string[], action: CartAction) => (action.type === 'added' ? [...skus, action.sku] : []),
  [],
  { identify: 'Cart' },
);

// The action types arrive with the callback: nothing to import, and `sku` is required
cart$.dispatch((type) => ({ type: type.added, sku: 'rocket' }));

// origin(): say where a change was made from. Redux DevTools shows
// "reducerPod/Cart [origin] CheckoutButton"
cart$.dispatch((type) => ({ type: type.cleared }), origin('CheckoutButton'));

const theme$ = pod('dark', { identify: 'Theme' });
theme$.set('light', origin('SettingsScreen')); // every write takes one

// broadcast(): an event that changes no state, for Redux DevTools and your coding agent
// "broadcast/checkout started [origin] CheckoutButton", payload { cartId: 'c1' }
broadcast('checkout started', { cartId: 'c1' }, origin('CheckoutButton'));
```

```tsx
import React from 'react';
import { asyncPod, onCancel } from 'rocket-state/async';
import { usePodValue } from 'rocket-state/react';

const posts$ = asyncPod((userId: string, page: number) => {
  const controller = new AbortController();
  onCancel(() => controller.abort()); // works with any request library
  return fetch(`/posts/${userId}?page=${page}`, { signal: controller.signal }).then((r) => r.json());
});

posts$.fetch('ada', 1);
posts$.fetch(undefined, 2); // same user, next page
posts$.refetch(); // again, with the same arguments

export function Posts() {
  const isLoading = usePodValue(posts$.isLoading);
  const posts = usePodValue(posts$.data);
  return isLoading ? <p>Loading…</p> : <pre>{JSON.stringify(posts, null, 2)}</pre>;
}
```

## Entry points

| Import | Exports |
| :--- | :--- |
| `rocket-state` | `pod`, `refPod`, `satellite`, `liftoff`, `launchPods`, `restorePods`, `origin`, `persist`, all types |
| `rocket-state/react` | `usePodValue`, `usePod`, `useRefPod`, `useReducerPod`, `useAsyncPod`, `useSyncedPod`, `useSatellite`, `Satellite` (with `Satellite.Each`), `startHydration` |
| `rocket-state/async` | `asyncPod`, `onCancel` |
| `rocket-state/reducer` | `reducerPod` |
| `rocket-state/devtools` | `rocketStateReduxDevTools`, `broadcast` |
| `rocket-state/collections` | `enableMapsAndSets`: a pod per entry of a `Map` or a `Set` |
| `rocket-state/collections/react` | `enableMapsAndSets`, which also lists a `Map` or a `Set` in `Satellite.Each` |
| `rocket-state/adapters` | `rocketStateMcp`, `broadcast`, `reportStore`, `reportErrors`: the MCP session of an app whose state is in another library |
| `rocket-state/adapters/redux`, `/zustand`, `/mobx`, `/valtio`, `/jotai`, `/recoil`, `/legend-state`, `/xstate`, `/tanstack-query`, `/react` | One adapter per library, which reports its state to the MCP server |
| `npx rocket-state mcp` | A command, not an import: the MCP server a coding agent reads your state from |

The core never imports React, and the package declares `"sideEffects": false`, so you ship only
what you import. Every entry point has a gzip budget in [`.size-limit.json`](./.size-limit.json)
that every pull request is held to, and the core has a smaller one still for an app that imports
neither `persist` nor `refPod`: [Bundle size](https://rocket-state.com/why/bundle-size).
React (`>=16.8.0`) is an optional peer dependency, needed only for `rocket-state/react`,
`rocket-state/collections/react` and the React and Recoil adapters. The MobX, Valtio and Recoil
adapters use the copy of that library your app already installs.

## Documentation

**[rocket-state.com](https://rocket-state.com)**, or `pnpm docs:dev` to browse it locally.

- **Agent:** [Give your agent your state](https://rocket-state.com/agent/) ·
  [Run the server, connect your agent](https://rocket-state.com/agent/connect) ·
  [Turn a session on](https://rocket-state.com/agent/session) · [The loop and the tools](https://rocket-state.com/agent/loop) ·
  [What the agent reads back](https://rocket-state.com/agent/events) · [Out of your production build](https://rocket-state.com/agent/production)
- **Libraries:** [Every library your agent can read](https://rocket-state.com/libraries/) ·
  [Redux](https://rocket-state.com/libraries/redux/) · [Zustand](https://rocket-state.com/libraries/zustand/) · [MobX](https://rocket-state.com/libraries/mobx/) ·
  [Valtio](https://rocket-state.com/libraries/valtio/) · [Jotai](https://rocket-state.com/libraries/jotai/) · [Recoil](https://rocket-state.com/libraries/recoil/) ·
  [Legend-State](https://rocket-state.com/libraries/legend-state/) · [XState](https://rocket-state.com/libraries/xstate/) ·
  [TanStack Query](https://rocket-state.com/libraries/tanstack-query/) · [React hooks](https://rocket-state.com/libraries/react/)
- **Why:** [The case for it](https://rocket-state.com/why/) ·
  [Every release of every library, tested](https://rocket-state.com/why/adapter-compatibility) ·
  [Speed, memory and startup](https://rocket-state.com/why/speed) · [Bundle size](https://rocket-state.com/why/bundle-size) ·
  [Feature comparison](https://rocket-state.com/why/comparison) · [Questions people ask](https://rocket-state.com/why/faq)
- **Engine:** [Build something in 5 minutes](https://rocket-state.com/learn/quickstart) ·
  [How it works, in one picture](https://rocket-state.com/learn/how-it-works) · [Install](https://rocket-state.com/learn/install) ·
  [Recipes](https://rocket-state.com/recipes/)
- **Coming from:** [Redux Toolkit](https://rocket-state.com/from/redux-toolkit) · [Zustand](https://rocket-state.com/from/zustand) ·
  [Jotai](https://rocket-state.com/from/jotai) · [MobX](https://rocket-state.com/from/mobx) · [Valtio](https://rocket-state.com/from/valtio) ·
  [Recoil](https://rocket-state.com/from/recoil) · [Context and useState](https://rocket-state.com/from/context) ·
  [Legend-State](https://rocket-state.com/from/legend-state)
- **Reference:** [Every export on one page](https://rocket-state.com/reference/cheat-sheet) ·
  [The MCP server](https://rocket-state.com/reference/mcp) · [rocket-state/adapters](https://rocket-state.com/reference/adapters) ·
  [Errors and what they mean](https://rocket-state.com/learn/practice/errors) · [Caveats](https://rocket-state.com/reference/caveats)

## Trade-offs, and why

Every library is a set of choices. Rocket State spends its bytes on speed, keeps one request per
async pod, and treats loading as state. Each choice, the reason for it and what it comes to in
practice: **[Trade-offs, and why we made them](https://rocket-state.com/why/trade-offs)**.

## React Version Compatibility

<!-- REACT_COMPAT_START -->

| React | Verified releases | Releases | Newest verified | Verified Date |
| :--- | :--- | ---: | :--- | :--- |
| React 16 | `16.8.0` to `16.14.0` | 16 | `16.14.0` | 2026-12-11 |
| React 17 | `17.0.0` to `17.0.2` | 3 | `17.0.2` | 2026-11-22 |
| React 18 | `18.0.0` to `18.3.1` | 5 | `18.3.1` | 2026-11-22 |
| React 19 | `19.0.0` to `19.3.1` | 33 | `19.3.1` | 2026-11-22 |
<!-- REACT_COMPAT_END -->

Every stable release of React from 16.8.0 on has run the whole test suite with its coverage
thresholds, in a container of its own with no network, and this table counts them. A daily
workflow runs each new release the same way: when it passes, the workflow opens a pull request
that adds it to this table, and a maintainer merges it; when one fails, it opens an issue. Every
pull request also runs the suite against React 16.8.0, 17.0.2, 18.3.1 and 19.0.0. See
[every release, with the day it passed](https://rocket-state.com/why/react-compatibility).

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for setup, the verification gates, and commit conventions.

## License

[MIT](./LICENSE)
