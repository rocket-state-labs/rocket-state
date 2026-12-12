---
title: rocket-state/devtools
description: Reference for rocketStateReduxDevTools, broadcast() and defaultRedactedKeys - the Redux DevTools bridge, its action types and payloads, events of your own, and what the MCP server is never sent.
---

# `rocket-state/devtools`

```ts
import { rocketStateReduxDevTools, broadcast, defaultRedactedKeys } from 'rocket-state/devtools';
import type {
  RocketStateReduxDevTools,
  ReduxDevToolsOptions,
  InstrumentationEvent,
  InstrumentationSource,
} from 'rocket-state/devtools';
```

Names every change: whatever is created with `identify` is reported to the Redux DevTools extension, to [a coding agent's server](/reference/mcp), or to both. [`broadcast()`](#broadcast) reports an event of your own beside them, one that changes no state. Run the line, and read under the panel what that one write sends:

<LiveStage chapter="why" />

## `rocketStateReduxDevTools` {#rocketstatereduxdevtools}

```ts
const rocketStateReduxDevTools: RocketStateReduxDevTools;

interface RocketStateReduxDevTools {
  enable(options?: ReduxDevToolsOptions): void;
  disable(): void;
  isEnabled(): boolean;
}

interface ReduxDevToolsOptions {
  name?: string | undefined;
  mcp?: McpOptions | undefined;
}

interface McpConnectionOptions {
  port?: number | undefined;
  host?: string | undefined;
  lru?: number | undefined;
  redact?: false | ReadonlyArray<string | RegExp> | undefined;
}

type McpOptions = McpConnectionOptions &
  (
    | { only?: ReadonlyArray<string>; except?: undefined }
    | { except?: ReadonlyArray<string>; only?: undefined }
  );
```

| Method | Description |
| :-- | :-- |
| `enable(options?)` | Connects to the Redux DevTools extension under `options.name` (default `"Rocket State"`) and sends an empty initial state. With `options.mcp` it also sends every report to the MCP server. Does nothing when already enabled, or when there is neither an extension nor an `mcp` option |
| `disable()` | Stops reporting, clears the state tree, and disconnects (calls the extension's `disconnect()` when it has one) |
| `isEnabled()` | `true` from a call to `enable()` that connected to the extension, the MCP server or both, until `disable()` |

`McpConnectionOptions` says where the MCP server is (`port`, `host`), how many events it keeps
(`lru`), and which keys' values never leave the app (`redact`): [the options](/reference/mcp#mcp).

### `defaultRedactedKeys` {#defaultredactedkeys}

```ts
const defaultRedactedKeys: ReadonlyArray<string | RegExp>;
```

```ts
import { defaultRedactedKeys, rocketStateReduxDevTools } from 'rocket-state/devtools';

rocketStateReduxDevTools.enable({
  mcp: { redact: [...defaultRedactedKeys, 'iban', /^card/] },
});
```

The keys whose values the MCP server is sent as `{ "__type": "Redacted" }` when `redact` is not
given: `'password'`, `'passwd'`, `'pwd'`, `'secret'`, `'credential'`, `'authorization'`,
`'api_key'`, `'private_key'`, `'jwt'`, `'card_number'`, `'cvc'`, `'cvv'`, `/token$/` and
`/^(set-)?cookies?$/`. A list given as `redact` replaces it, so spread it to add to it. Also
exported by `rocket-state/adapters`. The rules: [What is never sent](/reference/mcp#redact).

- The extension (`__REDUX_DEVTOOLS_EXTENSION__`) is looked up inside `enable()`, never at import,
  so the module is safe on a server and in React Native.
- Once enabled, everything created with `identify` is reported; nothing else is. While disabled,
  each labelled event costs one comparison.
- Each report is sent as an action `{ type: '<source>/<identify>', payload? }` together with the
  whole state tree, a new object every time. The tree is keyed by `identify` and holds the latest
  value of every labelled pod that changed since `enable()`.
- The bridge only sends. Time travel in the extension does not write into pods.

### Action types and payloads

| `source` | Created with | Payload | Updates the state tree |
| :-- | :-- | :-- | :-- |
| `pod` | `pod(value, { identify })`, also persisted | none | yes |
| `computedPod` | `pod(() => ..., { identify })` | `{ triggeredBy }` | yes |
| `usePod` | `usePod(..., { identify })` | none, or `{ triggeredBy }` for a computed one | yes |
| `refPod` | `refPod(value, { identify })`, also persisted | none | yes |
| `useRefPod` | `useRefPod(value, { identify })` | none | yes |
| `useSyncedPod` | `useSyncedPod(value, { identify })` | none | yes |
| `reducerPod` | `reducerPod(..., { identify })` | the dispatched action | yes |
| `useReducerPod` | `useReducerPod(..., { identify })` | the dispatched action | yes |
| `asyncPod` | `asyncPod(fetcher, { identify })` | `{ status, args }` | yes |
| `useAsyncPod` | `useAsyncPod(fetcher, { identify })` | `{ status, args }` | yes |
| `satellite` | `satellite(effect, { identify })` | `{ triggeredBy }` | no |
| `useSatellite` | `useSatellite(effect, { identify })` | `{ triggeredBy }` | no |
| `liftoff` | `liftoff(source, { identify })`, `liftoff(source, onReady, { identify })` | `{ value, triggeredBy }` | no |
| `onChange` | `.onChange(listener, { identify })` | `{ value, triggeredBy }` | no |
| `usePodValue` | `usePodValue(source, { identify })` | `{ value, triggeredBy }` | no |
| `Satellite` | `<Satellite identify="...">` | `{ triggeredBy }`, plus `value` for a pod child | no |
| `broadcast` | [`broadcast(name, payload?, origin?)`](#broadcast), no `identify`: the name is the label | the payload; none when none is given | no |

- An async pod's `status` is `'loading'`, `'success'`, `'error'`, `'cancelled'` or `'reset'`;
  `args` are its remembered arguments.
- `triggeredBy` lists the pods the reaction had read that changed: the label of the root pod and
  the path inside it (`Cart.items[0].name`, `Users.get("u1").name` for an entry of a `Map`), a
  computed pod's own label, `(unlabelled pod)` for a pod
  whose root has no label (listed once), and `[]` on a first run.
- `reducerPod`'s `devtools: false` silences a labelled reducer pod.
- A report of state (`pod`, `usePod`, `refPod`, `useRefPod`, `reducerPod`, `useReducerPod`, `asyncPod`,
  `useAsyncPod`) made with an [`origin()`](/reference/core#origin), or inside a labelled
  reaction, has its action type extended: `pod/Cart [origin] CheckoutButton`,
  `pod/Total [origin] satellite/Recalculate total`. So does a `broadcast`:
  `broadcast/checkout started [origin] CheckoutButton`.

### `InstrumentationEvent`

The shape of one report before it becomes an action:

```ts
interface InstrumentationEvent {
  source: InstrumentationSource;
  identify: string;
  value?: unknown;
  action?: unknown;
  triggeredBy?: ReadonlyArray<string>;
  origin?: string;
  ended?: true;
  error?: string;
  sameObject?: true;
}

type InstrumentationSource =
  | 'pod'
  | 'computedPod'
  | 'usePod'
  | 'refPod'
  | 'useRefPod'
  | 'useSyncedPod'
  | 'reducerPod'
  | 'asyncPod'
  | 'useReducerPod'
  | 'useAsyncPod'
  | 'satellite'
  | 'useSatellite'
  | 'liftoff'
  | 'onChange'
  | 'usePodValue'
  | 'Satellite'
  | 'broadcast'
  // Something that threw and belongs to no label: `identify` says what kind
  | 'error'
  | AdapterSource;

// A store of another library, reported by an adapter
type AdapterSource =
  | 'redux'
  | 'zustand'
  | 'mobx'
  | 'valtio'
  | 'jotai'
  | 'recoil'
  | 'legend'
  | 'xstate'
  | 'xstateStore'
  | 'useState'
  | 'useReducer'
  | 'useMemo'
  | 'useActionState'
  | 'useOptimistic'
  | 'useReport'
  | 'tanstackQuery'
  | 'store';
```

A `broadcast` event has `identify` (its name), `action` (its payload, absent when none was given)
and `origin`; never `value` or `triggeredBy`. The `error` source and the `AdapterSource` ones are
those of [the adapters](/reference/adapters#every-adapter), which report to the MCP server only,
and so are the last three fields: `ended` (the label's report stopped, and it holds nothing
now), `error` (something threw, `"<name>: <message>"`) and `sameObject` (a store's state is the
very object it was before the action). What the server makes of each:
[What an event says](/reference/mcp#events).

Learn: [Debug with Redux DevTools](/learn/practice/devtools#rocketstatereduxdevtools),
[`identify`](/learn/practice/devtools#identify), [What triggered it](/learn/practice/devtools#what-triggered-it).

- An extension that throws (from `connect`, `send` or `disconnect`) never fails `enable()`,
  `disable()` or a write: it is treated as an extension that is not there.
- `enable({ mcp })` reports to a coding agent instead of, or as well as, the extension. Its options,
  the command and the tools are on [The MCP server](/reference/mcp).

## `broadcast()` {#broadcast}

```ts
function broadcast(name: string, payload?: unknown, origin?: Origin): void;
```

```ts
import { origin } from 'rocket-state';
import { broadcast } from 'rocket-state/devtools';

declare const cartId: string;

broadcast('page shown');
broadcast('checkout started', { cartId }, origin('CheckoutButton'));
broadcast('draft saved', origin('Editor')); // an origin, no payload
```

Reports something that happened and changed no state: a checkout that started, a payment that was
refused, a route that was entered, a socket that closed. It goes to the same places as every
labelled report, in the order it was made among them.

| Argument | What it is |
| :-- | :-- |
| `name` | What happened, in your words. It is the event's label: the action type is `broadcast/<name>`, and `only` / `except` match it whole. No `identify` is needed |
| `payload` | Any value, sent with it. `undefined` is no payload |
| `origin` | An [`origin(name)`](/reference/core#origin): where it was made from. Last, as for every write; given in the payload's place, it is the origin and there is no payload |

Returns nothing.

| Where | What it shows |
| :-- | :-- |
| Redux DevTools | One action, `{ type: 'broadcast/checkout started [origin] CheckoutButton', payload: { cartId: 'c1' } }`, with the state tree as it was. Without a payload, no `payload` key: `{ type: 'broadcast/page shown' }` |
| The MCP server | One event of the type `broadcast/<name>`, with `origin` and the payload as `action`. `list_events` and `wait_for_event` show `action` three levels deep, `get_event` whole. It changes nothing `get_state` returns. See [the tools](/reference/mcp#tools) |

- **It does nothing until `enable()`.** While the bridge is off a call is one comparison, and
  nothing is kept for later: what was broadcast before `enable()` is never sent.
- **Without an `origin()`, it is named as a write made in the same place would be.** Inside
  `launchPods(work, origin('OpenButton'))`: `[origin] OpenButton`. In a labelled satellite,
  `.onChange()` listener, `liftoff()` callback or `useSatellite()`: `[origin] satellite/<label>`,
  `onChange/<label>`, `liftoff/<label>`, `useSatellite/<label>`. In a reducer pod's middleware: the
  dispatch's origin. In an async pod's fetcher: the origin of the launch `.fetch()` was called in;
  the origin given to `.fetch()` names the async pod's own reports, and no write or broadcast of the
  fetcher. Anywhere else, an unlabelled satellite included, it has no origin.
- **Pass a value, not a pod.** `broadcast('cart', cart$.peek())`. Redux DevTools is given the very
  object; the MCP server gets it as JSON, with the [`{ __type, value }` tags](/reference/mcp#mcp)
  for a `Map`, a `Set`, a `Date`, a `bigint`, a function, a promise, a file, a React element or a
  value that contains itself, and the value under a key like `password` or `token`
  [redacted](/reference/mcp#redact). A pod given in its place arrives as
  `{ "__type": "Unserializable" }`.
- **It is never seen by the code that calls it.** It reads no pod, adds no dependency to the
  satellite, computed pod or component it runs in, writes nothing and wakes nothing. It never
  throws into its caller, also when the extension throws or the payload cannot be read.
- **Call it where something happens**: an event handler, an effect, a satellite, a listener, a
  middleware, a fetcher, any callback. **Not in a component's render**: it would be reported once per
  render, twice under `<StrictMode>` in development, and also for a render React never commits.
- **Out of production with the bridge.** Behind the
  [build-time check](/learn/practice/devtools#production) around `enable()`, a production build
  carries none of the bridge, whatever calls `broadcast()`. Each call stays as a call that does one
  comparison; Rollup and Vite remove the calls as well.

Learn: [Debug with Redux DevTools](/learn/practice/devtools#broadcast),
[Events of your own](/agent/broadcast#broadcast).

<p class="next">Next <a href="/reference/mcp">The MCP server</a></p>
