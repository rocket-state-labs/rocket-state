---
title: rocket-state/adapters/valtio reference
description: Every export of rocket-state/adapters/valtio - reportValtioProxy() and ReportValtioProxyOptions - with its signature, both options, and what it reports of each kind of value, exactly.
---

# `rocket-state/adapters/valtio`

```ts
import { reportValtioProxy } from 'rocket-state/adapters/valtio';
import type { ReportValtioProxyOptions } from 'rocket-state/adapters/valtio';
```

Reports a Valtio `proxy()` state to [the MCP server](/reference/mcp), where a coding agent reads it. It imports `subscribe` and `snapshot` from `valtio/vanilla`, which loads no React, and nothing of Rocket State's engine. It does nothing until a session is on: [`rocketStateMcp.enable()`](/agent/session#rocketstatemcp) of `rocket-state/adapters`, or `rocketStateReduxDevTools.enable({ mcp })` in an app that has pods. Learn: [Connect your proxy](/libraries/valtio/setup).

## `reportValtioProxy()` {#reportvaltioproxy}

```ts
import type { ReportValtioProxyOptions } from 'rocket-state/adapters/valtio';

declare function reportValtioProxy<State extends object>(
  proxyObject: State,
  options: ReportValtioProxyOptions<State>,
): () => void;
```

Reports what the proxy holds, and every change of it, as the event `valtio/<identify>`. Returns the function that ends the report.

| Option | Type | Default | What it does |
| :-- | :-- | :-- | :-- |
| `identify` | `string` | required | The label: the proxy's name in the session, in its events' type and in every path |
| `select` | `(snapshot: State) => unknown` | the whole snapshot | What of the state is reported, made from its snapshot (read-only, of the state's shape). Called only while a session is on. A report it throws for is not made. [With what the agent reads before and after](/libraries/valtio/options#select) |

**When it reports**, while a session is on:

| When | What |
| :-- | :-- |
| As it is called | What the proxy holds: its first event changes the whole label |
| As a session starts | What the proxy holds by then |
| After a turn of mutations | What it holds after the turn: one event for every write made in it, however often Valtio calls its subscriber |
| As a promise it reported settles (Valtio 2) | What it holds then, with the promise's value or `{ promiseRejectedWith: reason }` in its place |
| As it is ended | One event with `ended: true`, if it holds the label |

A turn that leaves what is reported the same is sent and not stored by the server, which counts it under the label in `status`.

**What it reports of each value**, in Valtio's snapshot or in what `select` returns:

| In the state | Reported |
| :-- | :-- |
| Objects, arrays, class instances Valtio made proxies of | Plain data: their own enumerable fields |
| A getter of an object | The value it gives |
| A getter of a class | Nothing: it is on the prototype, and the snapshot leaves it out. `select` can read it |
| A getter that throws | In Valtio's snapshot, Valtio's `snapshot()` throws with it, and that report is not made. In what `select` returns, or in a plain object inside a `ref()`, `{ "getterThrew": <the error> }` in its place, and the rest is reported |
| `proxyMap()`, `proxySet()` | A `Map`, a `Set` (`{}` on Valtio 1.2.9 to 1.7.2, whose own JSON of them is that) |
| A `ref()`, a `Map`, a `Set` or a `Date` of the language | As it is when a change is reported. Valtio announces no change made inside one |
| A promise | Pending: `{ "__type": "Promise" }` on Valtio 2, left out on Valtio 1. Settled: [by release](/libraries/valtio/promises#valtio-1) |
| A value met again inside itself | `{ "__type": "Circular" }` |

- **Report the proxy `proxy()` made**, not one inside it: `reportValtioProxy(state.items)` hears nothing more once `state.items = []` puts another proxy there.
- **An object that is not a proxy** reports nothing and throws nothing (Valtio prints a warning in development).
- **One subscription**, with Valtio's `subscribe(proxy, callback)` and never its third argument: the adapter waits for the end of the turn itself. It does not read the list of operations Valtio may hand a subscriber, nor turn on `unstable_enableOp`: the server works out what changed from the values, before and after.
- **A promise is waited on once**, only while a session is on, and only if it was reported. The handler handles a rejection: the app is not told of it as unhandled while a session watches it.
- **The function it returns** stops listening to the proxy and, while a session is on, tells the server the label ended, if this report holds it. Nothing is reported of the turn it was called in, nor of a promise that settles after. A second call does nothing.
- **Two reports under one label**: the label shows the one reported or changed last; in development, while a session is on, a warning says so, once per label, for the first three labels of a program.
- **In Node**, it watches the proxy with the copy of Valtio the app loaded, whether the app `import`s Valtio or `require`s it.
- It never writes to the proxy or its snapshot, and never throws into the app.

## Types {#types}

```ts
/** The options of `reportValtioProxy()`. */
interface ReportValtioProxyOptions<State extends object = object> {
  /** The name the MCP server shows the state under. */
  identify: string;
  /** What of the state is reported, made from its snapshot. Without it, the whole snapshot. */
  select?: (snapshot: State) => unknown;
}
```

- **`State`** is inferred from the proxy: `select` is handed its snapshot, typed as your state.
- **`proxyObject`** takes a proxy of any object, a `proxyMap()` and a `proxySet()` included, and refuses what is not an object.

## What the agent reads {#events}

| Field of an event | When |
| :-- | :-- |
| `type` | `valtio/<identify>` |
| `changes`, `changed` | What the event changed, worked out by the server |
| `ended` | The report was stopped |

No event of the Valtio adapter has an `action`, an `origin` or an `error`: Valtio names no cause for a write. How the server shows every field: [What an event says](/agent/events#reading-events). The session's options (`port`, `only`, `except`, `redact`, ...): [the session](/agent/session#mcp-option).

<p class="next">Next <a href="/libraries/valtio/releases">Tested releases</a></p>
