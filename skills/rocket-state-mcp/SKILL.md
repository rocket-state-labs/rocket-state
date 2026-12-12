---
name: rocket-state-mcp
description: See the live state of a running app, what every change did and what threw, through the rocket-state MCP server (tools status, wait_for_event, list_events, get_event, get_state, find_in_state). Works whatever holds the app's state (Redux, Redux Toolkit, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, XState Store, TanStack Query, React's own hooks or any store with subscribe and getSnapshot, each connected by one call of its adapter, with no pods at all) and for Rocket State's own pods. Use when you run, debug or verify such an app, when a change "does nothing" on screen, or when asked to set the server up or connect a store to it.
---

# The Rocket State MCP server

`npx rocket-state mcp` is an MCP server that a running app reports to, whatever library holds its
state. A store of Redux, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query
or React's own hooks reports through its library's adapter: one call per store, nothing to migrate,
and none of Rocket State's engine in the app. Rocket State's own pods report to it natively. The
server shows you the current value under every label, and every change as an event: which paths
changed and their values before and after, who made it where that is named (`origin`), the library's
action where it has one, what a
reaction was triggered by, and what threw. Use it to know what an action did, instead of guessing
from the screen or adding `console.log`.

If your tool list already has `status` and `wait_for_event` from a server named `rocket-state`,
skip to "The loop".

## Set it up (once per project)

**1. The app opens a session.** In the app's entry file, behind a build-time check:

```ts
import { rocketStateMcp } from 'rocket-state/adapters';

// Behind a build-time check, so a production build carries none of it
if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Shop' }); // also takes `port`, `host`, `lru`, `only`, `except`, `redact`
}
```

An app that has pods as well turns the session on with `rocketStateReduxDevTools.enable({ mcp: {} })`
from `rocket-state/devtools` instead (the same options under `mcp`, and `name` beside it; it also
feeds Redux DevTools); its adapters report into that session. Never both. Vite: `import.meta.env.DEV`. React
Native: `if (__DEV__) { ... }`, with `host: '<the computer's address>'` on a phone. It works in a
Node process too.

**2. Each store reports, under a label.** Only what has a label is reported. Connect each store to
its library's adapter, in one call; do not move it into pods unless the user asks. Behind the same
check:

```ts
import { configureStore, createSlice } from '@reduxjs/toolkit';
import { create } from 'zustand';
import { reduxReporter } from 'rocket-state/adapters/redux';
import { reportZustandStore } from 'rocket-state/adapters/zustand';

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

Every library has pages of its own (setup, every option, what the agent reads, a worked session,
the tested releases), linked in the last column. Read the pages of the project's library before
you connect its store.

| Library | Import from | Connect | Its pages |
| :-- | :-- | :-- | :-- |
| Redux, Redux Toolkit | `rocket-state/adapters/redux` | `reduxReporter({ identify })`, the last middleware. `reportReduxStore(store, { identify })` only for a store you cannot add a middleware to: it reports no action | <https://rocket-state.com/libraries/redux/> |
| Zustand | `rocket-state/adapters/zustand` | `zustandReporter({ identify })` around the store's function, inside the other middlewares: each change with the name given to `set()`. `reportZustandStore(useCart, { identify })` only for a store you cannot change where it is created: it reports no action | <https://rocket-state.com/libraries/zustand/> |
| MobX | `rocket-state/adapters/mobx` | `reportMobxObservable(cartStore, { identify })` | <https://rocket-state.com/libraries/mobx/> |
| Valtio | `rocket-state/adapters/valtio` | `reportValtioProxy(cart, { identify })` | <https://rocket-state.com/libraries/valtio/> |
| Jotai | `rocket-state/adapters/jotai` | `reportJotaiAtoms(store, { Cart: cartAtom })`, with the `<Provider>`'s store or `getDefaultStore()`. It mounts the atoms. `reportJotaiFamily()` for an `atomFamily` | <https://rocket-state.com/libraries/jotai/> |
| Recoil | `rocket-state/adapters/recoil` | `<ReportRecoilState />` inside each `<RecoilRoot>`, rendered in development only: its atoms, under their keys; `<ReportRecoilState selectors />` adds the selectors, by the value Recoil already has | <https://rocket-state.com/libraries/recoil/> |
| Legend-State 1, 2 and 3 | `rocket-state/adapters/legend-state` | `reportLegendObservable(state$, { identify })` | <https://rocket-state.com/libraries/legend-state/> |
| XState, XState Store | `rocket-state/adapters/xstate` | `createActor(machine, { inspect: xstateInspector({ identify }) })`, or `reportXStateActor(actor, { identify })` for an actor already made; `reportXStateStore(store, { identify })` for XState Store | <https://rocket-state.com/libraries/xstate/> |
| TanStack Query | `rocket-state/adapters/tanstack-query` | `reportQueryClient(queryClient, { identify })`: every query and mutation | <https://rocket-state.com/libraries/tanstack-query/> |
| React hooks | `rocket-state/adapters/react` | `useState`, `useReducer`, `useMemo`, `useActionState`, `useOptimistic` imported from here, with `{ identify: 'Checkout form' }` as one more, last argument; without it each is React's own hook | <https://rocket-state.com/libraries/react/> |
| Any other store | `rocket-state/adapters` | `reportStore(subscribe, getSnapshot, { identify })` | <https://rocket-state.com/agent/any-store> |
| Uncaught errors | `rocket-state/adapters`, `rocket-state/adapters/react` | `reportErrors()` once: what nothing caught becomes an `error/uncaught` event. `createRoot(container, { ...reportRootErrors() })`: what React caught or recovered from | <https://rocket-state.com/agent/errors> |

Each `report...()` returns the function that ends it. Give every store a label of its own: two
under one label overwrite each other. `broadcast(name, payload?, origin?)` (from
`rocket-state/adapters` without pods, where the origin is a plain string; from
`rocket-state/devtools` with pods) reports an event that changes no state:
`broadcast('checkout started', { cartId })`.

**Pods** (Rocket State's own state) report natively. A pod or a reaction gets `identify`, and a
write shows where it came from only when it is given an `origin`:

```ts
import { origin, pod, satellite } from 'rocket-state';

const cart$ = pod({ items: 0 }, { identify: 'Cart' });
satellite(() => void cart$.items.get(), { identify: 'Save cart' });

cart$.items.set(1, origin('AddToCartButton'));
```

`identify` is also an option of computed pods, `.onChange`, `usePodValue`, `usePod`,
`useSatellite`, `reducerPod`, `asyncPod` and a prop of `<Satellite>`. If state you need is missing
from `get_state`, add a label to it: that is a normal, small code change.

**3. The client starts the server.** The command is `npx rocket-state mcp`.

- Claude Code: `claude mcp add rocket-state -- npx rocket-state mcp`
- A project's `.mcp.json`, Cursor's `.cursor/mcp.json`, and any client with a JSON configuration:

```json
{
  "mcpServers": {
    "rocket-state": { "command": "npx", "args": ["rocket-state", "mcp"] }
  }
}
```

- Codex: a table in `~/.codex/config.toml`:

```toml
[mcp_servers.rocket-state]
command = "npx"
args = ["rocket-state", "mcp"]
```

- By URL: `http://127.0.0.1:7717/mcp` (start `npx rocket-state mcp` yourself).

The app sends to port 7717 on this machine unless told otherwise: `enable({ port })` (or
`enable({ mcp: { port } })` with pods) and `npx rocket-state mcp --port <port>` must agree. Adding
the server to a client's configuration is the user's decision: propose it, do not do it silently.
A page served from anywhere but this machine or the private network is refused: `status` lists it
under `refusedReportsFrom`, and the fix is `npx rocket-state mcp --allow-origin <that origin>`.

## The loop

1. `status`. Keep its `cursor`: it marks now. Check `connected` and that the labels you need are
   in `labels`.
2. Act in the app (a click in the browser, a request, a test).
3. `wait_for_event` with `cursor: <that cursor>`, `detail: "changes"`, and `settleMs: 300` when the
   action starts a request. It returns the events, oldest first, each change with `before` and
   `after`: usually all you need. Do not sleep for a fixed time. Keep the new `cursor`.
4. `get_event` with an `id` only for more of one event: its whole action, the value deeper, the
   whole value after it (`include: "value"`).

Filters, on `wait_for_event` and `list_events` (all must pass; `except` takes the same and leaves
out what meets any):

- `source: "redux"`: only one library's events (`"pod"`, `"broadcast"`, `"error"`, ...).
- `label: "Shop"`: only one store or pod, by its exact label.
- `path: "Cart.items"`: only events that changed or were triggered at, below or above that path.
- `action: "fulfilled"`: wait until a request is done (part of the action's `type`, any case).
- `error: true`: did anything throw?
- `except: { label: ["Clock"] }`: leave out a store that changes all the time.

On a timeout, `notMatching` counts events your filters left out: the app did act; widen them.
Other tools: `get_state` (`path`, or `paths` for several at once), `find_in_state` (`text` or
`pattern`: where is `ada@example.com`, which label has a `userId`), `list_events` (everything after a
cursor, page by page). An unknown argument is refused with the list of valid ones. No tool changes
the app: act in the app or change its code.

## Reading `status`

- `labels`: every label with its `source` (`pod`, `redux`, `zustand`, `store`, ...), `events`,
  `msSinceLastChange`. `ended`: its report stopped (a component unmounted, a store disconnected);
  it is not in `get_state` until reported again. `warning`: two stores share the label and
  overwrite each other. `unchangedRepeats`: reported again and again with the same content, a
  value made anew on every render (an unstable memo or dependency); those reports are counted in
  `unchangedReportsNotStored`, not stored as events.
- `errorEvents` and `latestError`: something threw since the session began. Read it with
  `get_event`.
- `eventsNeverReceived`: reports lost while no server listened. `quiet`: nothing for half a
  minute, an idle app or a closed one.

## Reading an event

```text
{ "id": 64525922442005, "msSinceSessionStart": 615, "type": "pod/Cart", "origin": "AddButton", "changed": ["Cart.items[1]"] }
{ "id": 64525922442006, "msSinceSessionStart": 615, "type": "satellite/SaveCart", "triggeredBy": ["Cart.items"] }
{ "id": 64525922442007, "msSinceSessionStart": 615, "type": "pod/Saved", "origin": "satellite/SaveCart", "changed": ["Saved.count"] }
```

```text
{ "id": 10546892754004, "msSinceSessionStart": 245, "type": "redux/Shop", "action": { "type": "cart/added", "payload": "rocket" }, "changes": [{ "path": "Shop.cart.items[0]", "after": "rocket" }] }
{ "id": 10546892754018, "msSinceSessionStart": 857, "type": "redux/Shop", "action": { "type": "cart/broken" }, "error": "TypeError: Cannot read properties of undefined (reading 'title')" }
```

- `type` is `<source>/<label>`. A pod write (`pod`, `reducerPod`, `asyncPod`, ...) or a store's
  report (`redux`, `zustand`, `mobx`, `xstate`, `tanstackQuery`, `useState`, `store`, ...) has
  `changed` (paths) or, with `detail: "changes"`, `changes`. A reaction (`satellite`,
  `computedPod`, `onChange`, `usePodValue`, `Satellite`, ...) has `triggeredBy`: the paths it had
  read that changed, `[]` on its first run.
- `origin`: who wrote (an `origin(...)`, a labelled reaction). `action`: what the library says
  caused it (a Redux action, MobX's outermost action, a reducer pod's action, an async pod's
  `status` and `args`, a broadcast's payload), three levels deep in a list.
- A change in a list whose items have an `id` or a `key`, or are primitives, may be
  `"inserted": true` (at its position now), `"removed": true` (at its position before), or one
  `"reordered": true` at the list's path, `before` and `after` naming the items in each order.
- `error`: something threw, `"<name>: <message>"`. On a store's event (`redux/Shop` with its
  action), that action failed and changed nothing. As `error/uncaught`, `error/unhandled
  rejection` or `error/mobx reaction`: an error nothing caught, or a MobX reaction that threw. As
  `error/react caught`, `error/react uncaught` or `error/react recoverable`: what a React root was
  handed, with the components it was thrown in.
- `changedInPlace: true`: the store's state is the same object with other content: mutated in
  place, so its subscribers were not told. That is the bug when the screen did not update.
- `ended: true`: the label's report stopped; the label left the state.
- `broadcast/<name>`: an event the app sent itself; it changed no state.

## What the result tells you

- **The state is right and the screen is wrong**: the fault is in rendering. With pods, look for a
  `.get()` in a component body that is not inside `usePodValue`, `<Satellite>` or a
  `<Satellite.Each>` row.
- **No event followed the action**: the action did not reach the reported state, unless it changed
  the state in place, the field is not observed (a MobX field that is not observable, a Recoil
  selector), or another instance of the store took it. Otherwise the handler did not run, wrote a
  copy, or the state has no label. An action not meant to change state leaves an event only where
  the app calls `broadcast()`. Check `error: true` too.
- **The write is there and an expected reaction is not**: that reaction did not read the changed
  path with `.get()` (it used `.peek()`, read after an `await`, or reads a different pod).
- **A reaction ran that should not have**: its `triggeredBy` names what woke it. A whole pod
  (`["Session"]`) means it read the whole pod (`session$.get().cart`).
- **Too many events for one action**: pod writes that belong together are not inside
  `launchPods()`. One event for several writes of a store (a Valtio turn, a MobX action, a
  Legend-State `batch()`) is normal.
- **`triggeredBy` holds `(not reported)`**: that pod is left out by `only` / `except`.
  **`(unlabelled pod)`**: it has no `identify`.
- **A later write lists a path nobody wrote, with no value before**: something changed the stored
  value in place without a write (`items$.peek().push(x)`).

Values JSON has no form for are tags, `{ "__type": ..., "value": ... }`, never a fault in
themselves: `Map`, `Set`, `Date`, `BigInt`, `Error`, `Function`, `Promise` (with its `status`
where React's `use()` wrote one), `ReactElement` (`<li key="3" />`), `DOMNode` (`DIV#cart-badge`),
`URLSearchParams`, `File` / `Blob` (name, size, type), `Circular`. A `FormData` is shown as its
fields. `Redacted`: the app keeps that value by its key's name (a password, a token); a change
between two redacted values is not shown, and the app's `redact` option sets the list.
`Undefined`: the label holds `undefined`. `Unserializable`: the value cannot be read at all (a
revoked Proxy such as a finished Immer draft, a getter that throws), which is usually the bug.
`Object`: an object of the app's own with a `__type` field. Pass a path to `get_state` exactly as a
tool returned it (`Rollout["eu.west"]`, `["Catalog.preview"].summary`, `Users.get("u1")`).

## Limits

- A pod is listed once it has been written after `enable()`, a store as soon as it is connected.
  The first report of a label shows the whole label as changed: act twice for a clean before and
  after.
- One server shows one app; a second app on the same port replaces the first. A reload starts a
  new session: an old cursor returns everything of the new one, and an old `id` finds nothing.
- The server keeps the last 100 events (`enable({ mcp: { lru } })`) and always the latest value of
  every label. A result of `get_state`, `list_events`, `get_event` or `wait_for_event` fits
  `maxChars` (24000 by default): a larger one is shown less deep and says so (`shallower`), and a
  whole state too large comes back as an `outline`. Ask with `path`, `paths` or `find_in_state`.
- The tools say what triggered a reaction, never what it depends on. A missing reaction is your
  evidence that it does not read the path that changed.

More: <https://rocket-state.com/agent/> (the server and the loop, for any library),
<https://rocket-state.com/libraries/> (every library's own pages) and
<https://rocket-state.com/reference/mcp> (every flag and every field a tool returns).
