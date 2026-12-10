---
title: Debug with Redux DevTools
description: See every labelled pod, reaction and component update in Redux DevTools, and which pod change made each one run.
---

# Debug with Redux DevTools

<p class="lede">Turn on one bridge, give the things you care about a name, and watch them in the Redux DevTools browser extension: every change, every reaction, and the pods that caused it.</p>

Below, a small checkout with its labels, and under it a recreation of the Redux DevTools inspector, fed by the library's own reports. Run a line, or let the page run them.

<LiveStage demo="devtools-stage" :lines="14" />

```ts
import { pod, satellite } from 'rocket-state';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable();
}

const cart$ = pod({ items: [] as string[] }, { identify: 'Cart' });
const itemCount$ = pod(() => cart$.items.get().length, { identify: 'Item count' });

satellite(() => console.log(itemCount$.get()), { identify: 'Count logger' });

cart$.items.push('rocket');
```

The extension shows these actions, in this order:

```text
satellite/Count logger    { triggeredBy: [] }
computedPod/Item count    { triggeredBy: [] }
pod/Cart
computedPod/Item count    { triggeredBy: ['Cart.items'] }
satellite/Count logger    { triggeredBy: ['Item count'] }
```

The first two are the satellite's first run (a satellite is a function that re-runs when the pods it
read change) and the first calculation of the computed pod it reads. Then the cart changes, the
count is recalculated because `Cart.items` changed, and the logger runs again because `Item count`
changed. The state tree beside the actions holds `{ Cart: { items: ['rocket'] }, 'Item count': 1 }`.

## `identify` {#identify}

**Anything created with `{ identify }` is reported once the bridge is enabled. Nothing else is.**
There is no store to wrap and no registration step. Add a label where you want to see something,
leave it out where you do not.

| Where the label goes | Example |
| :-- | :-- |
| A pod or a computed pod | `pod(value, { identify: 'Cart' })`, `pod(() => ..., { identify: 'Total' })` |
| A satellite | `satellite(effect, { identify: 'Saver' })` |
| A liftoff | `liftoff(source, { identify: 'Ready' })`, `liftoff(source, onReady, { identify: 'Ready' })` |
| A change listener | `cart$.onChange(listener, { identify: 'Cart listener' })` |
| A reducer or async pod | `reducerPod(reducer, state, { identify: 'Counter' })`, `asyncPod(fetcher, { identify: 'User' })` |
| A hook | `usePodValue(source, { identify })`, `usePod(value, { identify })`, `useSyncedPod(value, { identify })`, `useSatellite(effect, { identify })`, `useReducerPod(..., { identify })`, `useAsyncPod(..., { identify })` |
| A component | `<Satellite identify="Cart badge">` |

`identify` combines with every other option, for example
`pod(0, { identify: 'Score', shouldUpdate: (next, previous) => next > previous, persist: persist('score') })`.
While the bridge is disabled a label costs one comparison per event, so labels can stay in
production code.

## `rocketStateReduxDevTools` {#rocketstatereduxdevtools}

```ts
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

rocketStateReduxDevTools.enable(); // connect, as "Rocket State"
rocketStateReduxDevTools.enable({ name: 'Checkout app' }); // or under your own instance name
rocketStateReduxDevTools.isEnabled(); // true while it reports
rocketStateReduxDevTools.disable(); // stop reporting and disconnect
```

| Method | What it does |
| :-- | :-- |
| `enable(options?)` | Connects to the extension under `options.name` (default `"Rocket State"`). Does nothing when the extension is not installed, on a server, or when already enabled. With [`mcp`](/learn/practice/mcp#mcp-option) it also reports to an MCP server, extension or not |
| `disable()` | Stops reporting, clears the state tree, and disconnects |
| `isEnabled()` | `true` while it reports: to the extension, to the MCP server, or to both |

The extension is looked up when `enable()` is called, never when the module is imported, so the
import is safe on a server and in React Native. React Native has no browser extension, so there
`enable()` connects only if your debugging setup provides the Redux DevTools global; otherwise it
does nothing. (To see your state from React Native, or to let a coding agent see it, use
[`enable({ mcp })`](/learn/practice/mcp), which needs no extension.) Guard it with `__DEV__`:

```ts
if (__DEV__) rocketStateReduxDevTools.enable();
```

Call `enable()` early, before the pods you want to see change: the state tree is built from the
reports, so a pod appears in it after its first change that follows `enable()`.

## Out of your production build {#production}

Put `enable()` behind a check your bundler settles at build time, and a production build carries
none of the bridge: not the code that talks to the extension, not the code that reports to the MCP
server. The import can stay at the top of the file.

```ts
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable();
}
```

| Your build | Write the check as |
| :-- | :-- |
| Next.js, webpack, esbuild, Parcel | `process.env.NODE_ENV !== 'production'` |
| Vite | `import.meta.env.DEV` |
| React Native (Metro) | `if (__DEV__) { require('rocket-state/devtools').rocketStateReduxDevTools.enable(); }` |

- **The check has to be known at build time.** Behind a value read at run time (a feature flag, a
  query parameter) the bridge ships, because the bundler cannot tell that it is never used.
- **It follows the mode you build in.** A build run with `NODE_ENV=test` or `development` in its
  environment is not a production build to the bundler, and keeps the bridge.
- **Metro does not drop an unused import**, so in React Native the `require` goes inside the
  `__DEV__` block.
- **The `identify` labels stay.** They are a few bytes each, and nothing reads them while the
  bridge is not there.
- The project's own build check bundles an app this way and fails if anything of the bridge is
  left in the production build.

## What appears

The action type names the API that created the thing, then its label. A hook shows up under the
hook's name.

| Created with `identify` | Action type | Payload | In the state tree |
| :-- | :-- | :-- | :-- |
| `pod(value)`, also with `persist` | `pod/<name>` | none | The root value after each change |
| `refPod(value)` | `refPod/<name>` | none | The root value after each change |
| `pod(() => ...)` | `computedPod/<name>` | `{ triggeredBy }` | The value after each recalculation that stored a new value |
| `usePod(...)` | `usePod/<name>` | none (`{ triggeredBy }` for a computed one) | The pod's value after each change |
| `useRefPod(...)` | `useRefPod/<name>` | none | The pod's value after each change |
| `useSyncedPod(...)` | `useSyncedPod/<name>` | none | The mirrored value after each change |
| `reducerPod(...)` | `reducerPod/<name>` | The dispatched action | The next state after each dispatch |
| `useReducerPod(...)` | `useReducerPod/<name>` | The dispatched action | The next state after each dispatch |
| `asyncPod(...)` | `asyncPod/<name>` | `{ status, args }` | `{ data, error, isLoading, isReady }` |
| `useAsyncPod(...)` | `useAsyncPod/<name>` | `{ status, args }` | `{ data, error, isLoading, isReady }` |
| `satellite(...)` | `satellite/<name>` | `{ triggeredBy }` | no |
| `useSatellite(...)` | `useSatellite/<name>` | `{ triggeredBy }` | no |
| `liftoff(...)` | `liftoff/<name>` | `{ value, triggeredBy }` | no |
| `.onChange(...)` | `onChange/<name>` | `{ value, triggeredBy }` | no |
| `usePodValue(...)` | `usePodValue/<name>` | `{ value, triggeredBy }` | no |
| `<Satellite identify>` | `Satellite/<name>` | `{ triggeredBy }`, plus `value` when the child is a pod | no |
| [`broadcast(name, payload)`](#broadcast), no `identify` needed | `broadcast/<name>` | The payload, or none | no |

::: details The `status` of an async pod's report

An async pod's `status` is one of:

| `status` | Sent when |
| :-- | :-- |
| `'loading'` | A request starts (`initialArgs`, `.fetch()`, `.refetch()`, or the mount of a `useAsyncPod`) |
| `'success'` | The newest request resolved |
| `'error'` | The newest request rejected |
| `'cancelled'` | `.cancel()` stopped a request in flight |
| `'reset'` | `restorePods()` put the pod back to its initial state |

`args` are the arguments the pod remembers at that moment, for example `{ status: 'loading', args: ['ada', 2] }`.

:::

The state tree is an object keyed by label. A new tree object is sent with every action, so the
extension can diff states and step through them.

::: details When each one is reported

| Source | Reports |
| :-- | :-- |
| A pod | When its root value changes, through a child pod, `.push()`, `.remove()`, `.reset()`, `.restore()`, `.hydrate()` or `restorePods()` |
| A computed pod | When it is recalculated to a value its comparator accepts. Computed pods are lazy, so one that nothing reads reports only when something reads it |
| A satellite or `useSatellite()` | Every run, the first one included |
| `liftoff()` | Once, when it fires |
| `.onChange()` | Each call of the listener (once per launch) |
| `usePodValue()` | When the value it hands to React changes. Not on the first render |
| `<Satellite>` | On each render caused by a pod it read. Not on the first render |
| A reducer pod | Once per dispatch, even when the state did not change |
| An async pod | Once per status change listed above |

:::

## What triggered it {#what-triggered-it}

Every reaction says why it ran. `triggeredBy` lists the pods it had read that changed, each written
as the label of its root pod followed by the path inside it.

```ts
const cart$ = pod({ items: [{ name: 'rocket', quantity: 1 }], coupon: '' }, { identify: 'Cart' });

satellite(() => console.log(cart$.items[0].quantity.get()), { identify: 'Quantity logger' });

cart$.items[0].quantity.set(2);
// satellite/Quantity logger   { triggeredBy: ['Cart.items[0].quantity'] }
```

| Trigger | Written as |
| :-- | :-- |
| A labelled root pod | Its label: `Cart` |
| A child pod | Root label, then the keys: `Cart.items` |
| A list item | With its position: `Cart.items[0].name` |
| A key code cannot write after a dot | In brackets, as code writes it: `Rollout["eu.west"]` |
| An entry of a `Map`, its `size`, its `has(key)` | As code reads them, the key in JSON's spelling: `Users.get("u1").name`, `Scores.get(42)`, `Users.size`, `Users.has("u1")` |
| A root whose label holds a `.` or a `[` | Its label in brackets: `["Catalog.preview"].summary` |
| A computed pod | Its own label: `Item count` |
| A pod whose root has no label | `(unlabelled pod)`, listed once however many changed |
| Nothing, because this is a first run | `[]` |

- Only pods that really changed are listed. A pod the reaction read that kept its value is left out.
- A computed pod is listed when its new value was already worked out for a reader. Reporting
  never works one out itself: with DevTools on or off, the same functions run the same number of
  times, and a reaction depends on the same pods. (What a `toJSON()` reads while a report is
  written down is not a dependency of anything.)
- Several pods changed in one launch (a batch: many updates, one reaction) are all listed, in the
  order the reaction read them.
- A reaction that read both a pod and a child of it lists both: `['User', 'User.name']`.
- An `.onChange()` listener lists the pod it is attached to.
- `liftoff()` (wait until something is true, then run once) reports **once, when it fires**, never
  while it waits. Its `value` is the truthy value it fired with. If the source was already truthy,
  it fires at once with `triggeredBy: []`.

Label the pods you want to see by name: `(unlabelled pod)` tells you a pod changed, not which one.

## `origin()` {#origin}

`identify` names a thing where it is created. [`origin()`](/learn/practice/origin#origin) names the place a write was made from, and the action ends with `[origin]` and that name:

```ts
cart$.items.push({ name: 'fuel', quantity: 1 }, origin('CheckoutButton'));
// pod/Cart [origin] CheckoutButton
```

A write made inside a labelled satellite, listener or liftoff names it by itself (`[origin] satellite/Save draft`). [Name where a change came from](/learn/practice/origin) has every write that takes one, groups of writes and requests.

## `broadcast()` {#broadcast}

A refused payment changes no pod. Neither does a route the user entered or a socket that dropped,
and then the list of actions says nothing happened. `broadcast()` puts the event in the list, with
what you send along and where it came from:

```ts
import { origin } from 'rocket-state';
import { broadcast } from 'rocket-state/devtools';

declare const socket: WebSocket;

export function startCheckout(cartId: string) {
  broadcast('checkout started', { cartId }, origin('PayButton'));
}

socket.addEventListener('close', (event) => {
  broadcast('socket closed', { code: event.code });
});
```

```text
broadcast/checkout started [origin] PayButton   { cartId: 'c1' }
broadcast/socket closed                         { code: 1006 }
```

The state tree beside it is the one before it: a broadcast changes nothing and wakes nothing. Its
name is its label, so it needs no `identify`, and the payload is any value, shown as it is. Run the
`broadcast(...)` line of the checkout at the top of this page: the cart stays as it was, and the
inspector lists it.

- **Call it where something happens**: an event handler, an effect, a satellite, a listener, a
  reducer pod's middleware, a fetcher. Not in a component's render, which React may run twice, or
  run and throw away: each render would be one more report of something that happened once.
- **It names where it came from as a write would.** Without an `origin()`, a broadcast inside a
  labelled satellite shows `[origin] satellite/<label>`, and one inside
  `launchPods(work, origin('Checkout'))` shows `[origin] Checkout`.
- **It costs one comparison while the bridge is off**, and keeps nothing for later: what was
  broadcast before `enable()` is never shown. Behind the [build-time check](#production), a
  production build has none of the bridge, whatever calls it.
- **Pass a value, not a pod**: `broadcast('cart checked', cart$.peek())`.

Every rule is on [`broadcast()`](/reference/devtools#broadcast). Your coding agent reads the same
events: [Let a coding agent see your state](/learn/practice/mcp#broadcast).

## `reducerPod`'s `devtools` option

A labelled reducer pod reports every dispatch. `devtools: false` silences it while keeping the label
in the code:

```ts
import { reducerPod } from 'rocket-state/reducer';

type Action = { type: 'tick' };

const clock$ = reducerPod((state: number, _action: Action) => state + 1, 0, {
  identify: 'Clock',
  devtools: false, // dispatched 60 times a second: keep it out of the timeline
});
```

`devtools` is an opt-out only. `devtools: true` without `identify` reports nothing.

## Good to know

- Labels of things that carry state (pods, computed pods, reducer pods, async pods and the local
  versions) share one state tree. Two of them with the same label overwrite each other's entry.
- **Time travel is read-only by design.** Stepping back in the extension shows you a past state
  and leaves your app as it is, so a debugger can never put your app in a state your code did not
  make. To go back in the app itself, use [`.restore()`](/learn/state/restore#restore); the
  [time-travel recipe](/recipes/state#time-travel) builds undo and redo on it.
- A reducer pod reset by `restorePods()` sends no action, because the reset does not go through
  `dispatch()`. Its entry in the state tree shows the last dispatched state until the next dispatch.
- A `useAsyncPod` whose component unmounts sends nothing: its request is told
  `reason.unmounted` and nothing is written.
- `<Satellite.Each>` takes no `identify`. Label a `<Satellite>` or a `usePodValue()` inside a row instead.
- Persisted pods report as `pod/<name>`, like any other pod.
- Leave the bridge out of production builds: see [Out of your production build](#production). The labels can stay.

**Recipes:** [one log of every change](/recipes/structure#change-log) built on the bridge, and [five apps](/recipes/apps) with it wired in.

<p class="next">Next <a href="/learn/practice/origin">Name where a change came from</a></p>
