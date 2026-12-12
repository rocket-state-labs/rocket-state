---
title: What the agent reads back
description: Every field of an event - type, origin, action, what changed, what triggered a reaction, errors, state changed in place, labels that end - and how values JSON cannot hold arrive.
---

# What the agent reads back

<p class="lede">An event says which store changed, every path before and after, and, where they are named, who changed it and what the library says caused it. The agent reads it as data, so it reasons about your state instead of about a screenshot of it.</p>

<EventAnatomy />

## Fields of an event {#reading-events}

| The event has | It means |
| :-- | :-- |
| `type` | Where it came from: the source, then the label. `redux/Shop`, `pod/Cart`, `broadcast/checkout started`, `error/uncaught` |
| `origin` | Who made the change. [Below](#origin) |
| `action` | What the library says caused it. [Below](#action) |
| `changed`, or `changes` with `detail: "changes"` | The paths that hold another value; with `changes`, each `before` and `after`. A side that is missing did not exist |
| `triggeredBy` | What woke a reaction: the paths it had read that changed. `[]` is its first run |
| `inserted`, `removed`, `reordered` | A list whose items moved, compared item by item. [Below](#lists) |
| `error` | Something threw, `"<name>: <message>"`. It changed no state. [Below](#error) |
| `changedInPlace` | A store's state mutated in place, which its subscribers missed. [Below](#changed-in-place) |
| `ended` | The label's report stopped. [Below](#ended) |
| `id`, `msSinceSessionStart` | Its place: `get_event` takes the `id`, and a gap in ids is an event that never arrived |

## Event types {#event-types}

| Event type | Comes from | `action` |
| :-- | :-- | :-- |
| `redux/<label>` | `reduxReporter()`, `reportReduxStore()` | The Redux action, from the middleware |
| `zustand/<label>` | `zustandReporter()`, `reportZustandStore()` | The name given to `set()`, through the middleware |
| `mobx/<label>` | `reportMobxObservable()` | `{ type, args?, via? }`, the outermost MobX action |
| `valtio/<label>` | `reportValtioProxy()` | none |
| `jotai/<label>` | `reportJotaiAtoms()`, `reportJotaiFamily()` | `{ type, args? }`, the atom written |
| `recoil/<label>` | `<ReportRecoilState />` | none |
| `legend/<label>` | `reportLegendObservable()` | none; `origin` is `sync` or `persist` where Legend-State 3 says so |
| `xstate/<label>` | `xstateInspector()`, `reportXStateActor()` | The event; `origin` is the actor that sent it |
| `xstateStore/<label>` | `reportXStateStore()` | The event the store was sent |
| `tanstackQuery/<label>` | `reportQueryClient()` | The action of the cache: `fetch`, `success`, `invalidate`, ... |
| `useState/<label>`, `useMemo/<label>`, `useReport/<label>` | The hooks of `rocket-state/adapters/react` | none |
| `useReducer/<label>` | `useReducer` of `rocket-state/adapters/react` | The action; `{ batched: [...] }` for several in one render |
| `useActionState/<label>`, `useOptimistic/<label>` | The React 19 hooks of the same entry | The payload dispatched; what the setter was given |
| `store/<label>` | [`reportStore()`](/agent/any-store) | What `describeChange` returns |
| `pod/<label>`, `computedPod/<label>`, `satellite/<label>`, ... | Rocket State's [pods and reactions](/learn/practice/devtools#identify) | A reducer pod's action, an async pod's status and arguments |
| `broadcast/<name>` | [`broadcast()`](/agent/broadcast) | The payload |
| `error/<kind>` | [`reportErrors()`, `reportRootErrors()`](/agent/errors), the MobX adapter | `{ message, name, ... }`, and `error` |

The `source` filter takes the part before the slash: `source: "tanstackQuery"`.

## `origin`: who made it {#origin}

An origin names the code a change came from, where something names it:

- **An `origin()` the app passed** with a pod's write: `cart$.items.push('rocket', origin('AddButton'))`. [Name where a change came from](/learn/practice/origin).
- **The labelled reaction that wrote**: `satellite/SaveCart`.
- **A library of its own**: `sync` and `persist` in Legend-State 3, `persist` for a Zustand hydration, `setQueryData` for a write of your own into TanStack Query's cache.
- **The actor that sent an XState event**, and, on React 19.1 and later in development, **the component whose element made the call** to a React hook's setter.
- **The name you give** `broadcast()` and `reportStore()`'s `describeChange`.

## `action`: what caused it {#action}

What the library itself says caused a change, where it names one. Redux, Zustand through its middleware, MobX, Jotai, XState, XState Store, TanStack Query and React's reducer hooks each do. Valtio, Recoil, Legend-State and `useState` name no cause, and the server shows what changed. A list of events shows an action three levels deep; `get_event` shows all of it.

## What changed {#changes}

The adapter sends what the store holds; the server works out what changed, path by path, as each event arrives. So the paths and the values before and after are the same for every library.

- **The first report of a label** changes the whole label. A store is reported as it is connected, before any action, so the cursor `status` gives comes after it. A pod is reported at its first write: act twice to see a clean before and after of a pod.
- **A report that changed nothing, and names no action and no origin,** is counted, not stored (a named write that changed nothing, and every write of a pod, is kept: it is worth seeing): a component that reports an object it makes anew on every render would otherwise fill the buffer. `status` counts them (`unchangedRepeats` per label), because a value made anew on every render is often the very bug: an unstable memo or dependency.
- **What a store holds is written down the moment it is reported**, so each event shows the store as it was then, also in a library that changes its objects in place.

### Lists whose items moved {#lists}

A list whose items can be told apart (primitives by their value, objects by an `id` or a `key` that every item has) is compared item by item once one of its items has moved. One item added at the front is one change, not a change at every position:

```json
{ "path": "Todos[0]", "after": { "id": 0, "title": "Plan" }, "inserted": true }
```

An item taken out is one change at the position it had, with `"removed": true`. A new order is one change at the list's path, `before` and `after` naming the items in each order, and an item that also changed is a change of its own:

```json
[
  { "path": "Todos[2].title", "before": "Fuel", "after": "Fuel done" },
  { "path": "Todos", "before": [0, 1, 2], "after": [2, 0, 1], "reordered": true }
]
```

## `error`: something threw {#error}

An event with `error` changed no state. On a store's event (`redux/Shop` with its action) the action failed and the state stayed as it was. As `error/uncaught`, `error/unhandled rejection`, `error/mobx reaction` or `error/react caught`, it is an error that belongs to no label:

```json
{
  "id": 10546892754018,
  "msSinceSessionStart": 857,
  "type": "redux/Shop",
  "action": { "type": "cart/broken" },
  "error": "TypeError: Cannot read properties of undefined (reading 'title')"
}
```

The name and the message, never the stack nor the error itself. `status` counts them, and `wait_for_event` with `error: true` waits for the next one: [Tell the agent what threw](/agent/errors).

## `changedInPlace` {#changed-in-place}

A Redux reducer that changed the state in place leaves the same object after the action, so Redux's subscribers, which compare the object, are never told. The screen does not move. The server holds the content before and after, and marks the event:

```json
{
  "id": 55101763446030,
  "msSinceSessionStart": 2611,
  "type": "redux/Orders",
  "action": { "type": "cart/pushedInPlace", "item": { "id": 1 } },
  "changedInPlace": true,
  "changes": [{ "path": "Orders.cart.items[0]", "after": { "id": 1 } }]
}
```

`get_event` adds a `hint` that says what it means. It is the most common Redux bug, and the one no screenshot shows.

## `ended` {#ended}

A label ends when its report stops: a component that reported a hook unmounted, a store's report was ended, TanStack Query removed a query from its cache. The server lists one event with `"ended": true`, takes the label out of the state, and `status` marks it. `get_state` answers a path of it with `ended`, not with "nothing at", so the agent never reads an unmounted component's state as current. A later report under the label makes it live again.

## Values JSON cannot hold {#tags}

A value JSON has no form for arrives as a tag, `{ "__type": ..., "value": ... }`, so nothing is lost without a word and nothing a store holds can make a report fail:

| `__type` | Stands for |
| :-- | :-- |
| `Map`, `Set` | Its entries, its members. An entry is read as code reads it: `Users.get("u1").name`, `Users.size`, `Tags.has("red")` |
| `Date`, `BigInt`, `Number`, `Function`, `Symbol`, `Error` | Its text, its name, `"<name>: <message>"` |
| `Promise` | Its `status`, `value` and `reason` where React's `use()` or Valtio wrote them |
| `ReactElement`, `DOMNode` | `<li key="3" />` (never its props), `DIV#cart-badge` |
| `URLSearchParams`, `File`, `Blob` | Its text; a file's name, size and type, never its content |
| `Circular` | A value that contains itself, where it meets itself again |
| `Redacted` | A value the app kept, by the name of its key: [What never leaves the page](/agent/redaction) |
| `Undefined` | A label that holds `undefined`, told from one that holds `null` |
| `Unserializable` | A value that cannot be read at all: a getter that throws, a revoked `Proxy` such as a finished Immer draft |
| `Object` | An object of your own that has a `__type` field, so it is never taken for one of these |

A `FormData` arrives as its fields. Inside an object or a list JSON's own rule applies: a field that holds `undefined` is left out, and an item is `null`. Every tag and what its `value` holds: [the reference](/reference/mcp#mcp).

## Paths {#paths}

A path is written as code writes it: the label, then `.name`, `[0]` for a position, and `["eu.west"]` for a name that cannot follow a dot (`Rollout["eu.west"]`, never `Rollout.eu.west`, which is another field). A label with a dot or a bracket in it is quoted the same way: the pod labelled `Catalog.preview` is `["Catalog.preview"]`, and `Catalog.preview` is the field `preview` of the label `Catalog`. Every path a tool returns reads back through `get_state` as it is.

<p class="next">Next <a href="/agent/redaction">What never leaves the page</a></p>
