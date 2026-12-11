---
name: rocket-state-mcp
description: See the live state of a running app, and what every change caused, through the rocket-state MCP server (tools status, get_state, list_events, get_event, wait_for_event). Works for an app built with rocket-state and, through rocket-state's adapters, for one whose state is in Redux, Redux Toolkit, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State or React's useState / useReducer / useMemo. Use when you run, debug or verify such an app, when a change "does nothing" on screen, or when asked to set the server up.
---

# The Rocket State MCP server

`npx rocket-state mcp` is an MCP server that a running app reports to. It shows you the current
value of every labelled pod, and every write and reaction as an event: who made the write
(`origin`), which paths changed, and what each reaction was triggered by. Use it to know what an
action did, instead of guessing from the screen or adding `console.log`.

If your tool list already has `status`, `get_state`, `list_events`, `get_event` and
`wait_for_event` from a server named `rocket-state`, skip to "The loop".

## Set it up (once per project)

State kept in another library (Redux, Zustand, MobX, ...): steps 1 and 2 are in "State kept in
another library" below; step 3 is the same.

**1. The app reports.** In the app's entry file, before the pods are written:

```ts
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

// Behind a build-time check, so a production build carries none of it
if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ mcp: {} });
}
```

Vite: `import.meta.env.DEV`. React Native: `if (__DEV__) { require('rocket-state/devtools').rocketStateReduxDevTools.enable({ mcp: {} }); }`,
with `mcp: { host: '<the computer's address>' }` on a phone. It works in a Node process too.

**2. Things have names.** Only what was created with `identify` is reported, and a write shows
where it came from only when it is given an `origin`:

```ts
import { origin, pod, satellite } from 'rocket-state';

const cart$ = pod({ items: 0 }, { identify: 'Cart' });
satellite(() => void cart$.items.get(), { identify: 'Save cart' });

cart$.items.set(1, origin('AddToCartButton'));
```

An event that changes no state reaches the server when the app broadcasts it:
`broadcast('checkout started', { cartId }, origin('CheckoutButton'))`, imported from
`rocket-state/devtools`; it needs no label.

`identify` is also an option of computed pods, `.onChange`, `usePodValue`, `usePod`,
`useSatellite`, `reducerPod`, `asyncPod` and a prop of `<Satellite>`. If state you need is missing
from `get_state`, add a label to it: that is a normal, small code change.

**3. The client starts the server.** The command is `npx rocket-state mcp`.

- Claude Code: `claude mcp add rocket-state -- npx rocket-state mcp`
- Any client with a JSON configuration (`.mcp.json`, Cursor, Codex, ...):

```json
{
  "mcpServers": {
    "rocket-state": { "command": "npx", "args": ["rocket-state", "mcp"] }
  }
}
```

- By URL: `http://127.0.0.1:7717/mcp` (start `npx rocket-state mcp` yourself).

The app sends to port 7717 on this machine unless told otherwise: `enable({ mcp: { port } })` and
`npx rocket-state mcp --port <port>` must agree. Adding the server to a client's configuration is
the user's decision: propose it, do not do it silently.

The server takes reports from programs (Node, React Native) and from pages served from this
machine or the private network (`localhost`, `*.localhost`, `*.test`, `192.168.x.x`, ...). A page
served from anywhere else is refused: `status` then lists it under `refusedReportsFrom`, and the
fix is `npx rocket-state mcp --allow-origin <that origin>`.

## State kept in another library

The server shows the state of Redux (and Redux Toolkit), Zustand, MobX 6+, Valtio, Jotai, Recoil,
Legend-State 2 and 3, and React's `useState` / `useReducer` / `useMemo` through adapters, which load
none of Rocket State's engine. To see that state, connect its store to its adapter; do not move it
into pods. In the entry file, the session first, then one line per store, all behind the
build-time check:

```ts
import { configureStore, createSlice } from '@reduxjs/toolkit';
import { create } from 'zustand';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reduxReporter } from 'rocket-state/adapters/redux';
import { reportZustandStore } from 'rocket-state/adapters/zustand';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable(); // takes `port`, `host`, `only`, `except` as `mcp: {}` does, and `name`
}

const cart = createSlice({
  name: 'cart',
  initialState: { items: [] as string[] },
  reducers: { added: (state, action: { payload: string }) => void state.items.push(action.payload) },
});

export const store = configureStore({
  reducer: { cart: cart.reducer },
  // Last in the chain: it reports what reaches the reducers, with each action
  middleware: (getDefaultMiddleware) =>
    process.env.NODE_ENV !== 'production'
      ? getDefaultMiddleware().concat(reduxReporter({ identify: 'Shop' }))
      : getDefaultMiddleware(),
});

export const useSettings = create(() => ({ theme: 'dark' }));
if (process.env.NODE_ENV !== 'production') {
  reportZustandStore(useSettings, { identify: 'Settings' });
}
```

| Library | Import from | Connect |
| :-- | :-- | :-- |
| Redux, Redux Toolkit | `rocket-state/adapters/redux` | `reduxReporter({ identify })`, the last middleware. `reportReduxStore(store, { identify })` only for a store you cannot add a middleware to: it reports no action |
| Zustand | `rocket-state/adapters/zustand` | `reportZustandStore(useCart, { identify })` |
| MobX | `rocket-state/adapters/mobx` | `reportMobxObservable(cartStore, { identify })` |
| Valtio | `rocket-state/adapters/valtio` | `reportValtioProxy(cart, { identify })` |
| Jotai | `rocket-state/adapters/jotai` | `reportJotaiAtoms(store, { Cart: cartAtom })`, with the `<Provider>`'s store or `getDefaultStore()`. It mounts the atoms |
| Recoil | `rocket-state/adapters/recoil` | `<ReportRecoilState />` inside each `<RecoilRoot>`, rendered in development only: its atoms, under their keys. Selectors are not reported |
| Legend-State | `rocket-state/adapters/legend-state` | `reportLegendObservable(state$, { identify })` |
| React hooks | `rocket-state/adapters/react` | `useState`, `useReducer`, `useMemo` imported from here, with `{ identify: 'Checkout form' }` as one more, last argument; without it each is React's own hook |

Each `report...()` returns the function that ends it.

- **Several libraries:** one `rocketStateMcp.enable()`, one line per store; they share its session.
- **Pods as well:** the session is the one `rocketStateReduxDevTools.enable({ mcp: {} })` starts
  (step 1 above); do not also call `rocketStateMcp.enable()` (it would do nothing). Enable it before
  the stores are connected, and the adapters report into it beside the pods.
- **Labels are the names in `get_state`**: give no store the label of a pod or of another store.
- `broadcast(name, payload?, originName?)` of an app without pods comes from
  `rocket-state/adapters`; its origin is a plain string.

## The loop

1. `status`: is the server listening, and is an app connected? If no app is connected, the app is
   not running, did not call `enable({ mcp })` (or `rocketStateMcp.enable()`), or uses another port.
2. `get_state`: the labelled pods and connected stores now. **Keep the `cursor` it returns.**
3. Act in the app (a click in the browser, a request, a test).
4. `wait_for_event` with `since: <cursor>`: returns as soon as the app has reacted. Do not sleep for
   a fixed time.
5. `list_events` with `since: <cursor>`: everything the action caused, oldest first. Keep the new
   cursor for the next round.
6. `get_event` with an event's `id`: the value before and after for every path it changed.

## The tools

| Tool | Arguments | Returns |
| :-- | :-- | :-- |
| `status` | none | Listening or not, the app's name, how many events are held, how many never arrived |
| `get_state` | `path?` (`"Cart"`, `"Cart.items[2].qty"`), `depth?` (default 4) | The value of every labelled pod, or of one path, and a `cursor` |
| `list_events` | `since?` (a cursor), `match?` (part of a type or an origin), `limit?` (default 20) | Events after the cursor, the next `cursor`, and `notHeld` if some after the cursor were dropped or never arrived |
| `get_event` | `id`, `depth?` | One event in full: each changed path with its value before and after |
| `wait_for_event` | `since?`, `match?`, `timeoutMs?` (default 5000) | The next event and those that came with it (with `notHeld` as `list_events` has it), or that it timed out |
| `stop_server`, `start_server` | `port?` on start | Turn the server's listening off and on. They never touch the app |

No tool changes the app's state. To change state, act in the app or change its code.

## Reading an event

```text
{ "id": 28549034117012, "type": "pod/Cart", "origin": "AddToCartButton", "changed": ["Cart.items[0].quantity"] }
{ "id": 28549034117013, "type": "computedPod/Cart total", "triggeredBy": ["Cart.items[0].quantity"] }
{ "id": 28549034117014, "type": "satellite/Save cart", "triggeredBy": ["Cart total"] }
```

- `type` is `<what made it>/<its label>`: `pod`, `computedPod`, `usePod`, `reducerPod`, `asyncPod`,
  `satellite`, `useSatellite`, `onChange`, `liftoff`, `usePodValue`, `Satellite`, and `broadcast`.
- A write (`pod/...`, `reducerPod/...`, `asyncPod/...`) has `origin` (who) and `changed` (what).
  Without an `origin(...)` the origin is the reaction that made the write, or absent.
- A reaction has `triggeredBy`: the pods it had read that changed. `[]` means its first run.
- A reducer pod's event carries the dispatched action; an async pod's carries `status` and `args`.
- A `broadcast/<name>` event is one the app sent itself with `broadcast()`: something happened that
  changed no state (`broadcast/checkout started`). Its `action` is the payload (two levels deep in
  a list; whole in `get_event`), its `origin` where it came from. It never has `changed` or
  `triggeredBy`, and `get_state` does not move for it. `match: "broadcast/"` waits for one.
- A store's event is `<adapter>/<label>`: `redux/Shop`, `zustand/Cart`, `mobx`, `valtio`, `jotai`,
  `recoil`, `legend`, and for the hooks `useState`, `useReducer/Checkout form`, `useMemo`. It has
  `changed` as a write does, never `triggeredBy`. Its `action` is the Redux action (from
  `reduxReporter` only), MobX's outermost action (`{ "type": "addLine", "args": [7, 12] }`), or
  the `useReducer` action (`{ "batched": [...] }` when one commit applied several). The other
  libraries name no cause: the event says what changed, not who asked. Legend-State 3 gives
  `origin` `sync` or `persist` for a change made by its sync or persistence plugin.

## What the result tells you

- **The state is right and the screen is wrong**: the fault is in rendering. Look for a `.get()` in
  a component body that is not inside `usePodValue`, `<Satellite>` or a `<Satellite.Each>` row.
- **No event followed the action**: the action never reached the state (the handler did not run, it
  wrote a copy, or the pod has no `identify`). An action that is not meant to change state (a
  request sent, a page handed over to) leaves an event only where the app calls `broadcast()`.
  For a store of another library: it is not connected (or another instance of it is), or the
  change is one its adapter does not see (a Recoil selector; a MobX field that is not observable).
- **One event for several writes** of a store: a Valtio turn, a MobX action and a Legend-State
  `batch()` are reported once each, as their own reactions see them. That is not a fault.
- **The write is there and an expected reaction is not**: that reaction did not read the changed
  path with `.get()` (it used `.peek()`, read after an `await`, or reads a different pod).
- **A reaction ran that should not have**: its `triggeredBy` names what woke it; it is reading
  wider than it needs (`state$.get().a` where `state$.a.get()` would do).
- **Too many events for one action**: writes that belong together are not inside `launchPods()`.
- **`triggeredBy` names a whole pod (`["Session"]`) and not a path inside it**: the reaction read
  the whole pod (`session$.get().cart`), so every write to it wakes the reaction.
- **`triggeredBy` holds `(not reported)`**: the pod that woke the reaction is left out by the
  app's `only` / `except` filter. **`(unlabelled pod)`**: it has no `identify`.
- **A value is `{ "__type": "Unserializable" }`**: the pod holds something that cannot be read
  (a revoked Proxy, such as a finished Immer draft; a getter that throws). That is usually the bug.
  **`{ "__type": "Undefined" }`** is a pod that holds `undefined` (not `null`); it is not a fault.
  **`{ "__type": "Object", "value": [type, fields] }`** is an object of the app's own with a
  `__type` field: every other object with a `__type` is a value JSON has no form for.
- **A path with brackets and quotes** (`Rollout["eu.west"]`): a key that cannot follow a dot,
  written as code writes it. A path that starts with one (`["Catalog.preview"].summary`) begins
  with a label that holds a dot or a bracket; `Catalog.preview` is the field `preview` of the pod
  `Catalog`. Pass the path to `get_state` exactly as a tool returned it.
- **A later, unrelated write lists a path nobody wrote, with no value before**: something changed
  the stored value in place (`items$.peek().push(x)`, a mutated object) without a write. That is
  also why no event followed the action that did it.

Two things to expect on a first look:

- A pod is listed only once it has been written after `enable()`. Its first write reports the
  whole pod as changed, with no value before. To see a clean before and after, act twice. A store
  connected with an adapter is listed as soon as it is connected, if the session is on by then.
- The tools say what triggered a reaction, never what it depends on. A missing reaction is your
  evidence that it does not read the path that changed.

## Limits

- One server shows one app. A second app on the same port replaces the first; give a server
  process and a browser their own ports.
- A page reload or a new `enable()` starts a new session: older events are gone, and an old cursor
  returns everything of the new session. Event numbers are a server's own and go on counting, so
  an `id` from before the reload, or from before the server was restarted, finds nothing: list
  the events again.
- The server keeps the last 100 events (`enable({ mcp: { lru } })`) and always the latest value of
  every labelled pod. Large values are cut, and say by how much: ask with `path` and `depth`.
- Reports made while no server listens are lost; `status` says how many. `status` cannot tell an
  idle app from a closed one: it says `quiet` when nothing has arrived for half a minute.
- Long lists of names are cut: `triggeredBy` shows twenty names and `moreTriggers`; `get_event`
  shows two hundred.

More: <https://rocket-state.com/learn/practice/mcp> and <https://rocket-state.com/reference/devtools>.
