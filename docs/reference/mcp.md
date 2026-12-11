---
title: The MCP server
description: Reference for enable({ mcp }) and the rocket-state mcp command - its options and flags, who may reach it, and what each tool takes and returns.
---

# The MCP server

The package ships a server that shows a coding agent what your running app's state is doing: every labelled change, who made it and what it woke, and every event the app [broadcasts](/reference/devtools#broadcast). The app reports to it with `enable({ mcp })`, or, for state kept in another library, with [`rocketStateMcp.enable()` and an adapter per store](/reference/adapters); an MCP client reads it through seven tools. Learn: [Let a coding agent see your state](/learn/practice/mcp).

<div class="rs-visual vp-raw rs-bay">
<AgentScene />
</div>

## `enable({ mcp })` {#mcp}

```ts
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

rocketStateReduxDevTools.enable({ name: 'My app', mcp: { port: 7717 } });
```

Sends every report to the server started with `npx rocket-state mcp`, where an MCP client reads it.
It needs no browser extension, so it works in a browser an agent drives, in Node and on a phone.

| Option | Type | Default | Description |
| :-- | :-- | :-- | :-- |
| `port` | `number` | `7717` | The port the server listens on |
| `host` | `string` | `'127.0.0.1'` | The machine the server runs on, as the app reaches it |
| `lru` | `number` | `100` | How many events the server keeps before it drops the oldest |
| `only` | `ReadonlyArray<string>` | none | Report only what carries one of these `identify` labels, `broadcast()` names or origin names, each matched whole |
| `except` | `ReadonlyArray<string>` | none | Report everything but what carries one of these |

- `only` and `except` together are a type error, and throw
  `Rocket State: mcp takes "only" or "except", not both` before anything is connected.
- Reports made in one launch leave as one request (`POST http://<host>:<port>/events`, JSON sent as
  `text/plain`). A request that finds no server is dropped; the next one that arrives carries the
  latest value of every labelled pod that was reported. After a request that did not arrive, what
  was reported while it was on its way and what is reported in the next second (two, after a
  second failure) wait and leave as one request, at most the newest hundred reports.
- Each `enable()` is a new session, which empties the server. The server is told of it at once,
  with a request that carries no event. `disable()` drops what was still waiting to be sent. A
  session the server had let go of (a second tab of the app that reports again) is answered with
  `409`, and sends its whole state at once; the server shows that session from then on. A request
  of a session that was disabled since, still on its way when the next one began, changes nothing
  the server shows.
- A `Map`, `Set`, `Date`, `BigInt`, `Error`, function, symbol, non-finite number and a value that
  contains itself are sent as `{ __type, value }`. A value that cannot be read at all is sent as
  `{ __type: 'Unserializable' }`, and a pod that holds `undefined` as `{ __type: 'Undefined' }`,
  so `get_state` shows it the same way whichever request brought it. Inside an object or a list,
  JSON's own rule applies: a field that holds `undefined` is left out, an item is `null`.
- An object of the app's own that has a `__type` field is sent under the tag `Object`, as `persist`
  stores it: `{ __type: 'Object', value: [its __type, its other fields] }`. So every object with a
  `__type` that a tool shows is a tag, and the server takes a tag as one value. When it works out
  what changed, a `Map` is the one tag it looks into: a change of an entry is written at the entry's path,
  `Users.get("u1").name`, when every key of the `Map` has a spelling in JSON; otherwise, and for a
  `Set`, the change is the whole value's, at its path.
- `only` and `except` match a label or an origin name whole: `except: ['Catalog']` leaves out the
  pod labelled `Catalog` and every path inside it, and still reports a pod labelled
  `Catalog.preview`. A pod that is left out is written `(not reported)` where it woke a reaction.
- A path is written as code writes it: the label, then `.name` for a name that may follow a dot,
  `[0]` for a position in a list and `["eu.west"]` (JSON's quoting) for any other name
  (`Rollout["eu.west"]`, `Board.byIndex["0"]`). An entry of a `Map` is `.get(<key>)` with the key
  in JSON's spelling (`Users.get("u1").name`, `Scores.get(42)`), and `.size` and `.has(<key>)`
  follow a `Map` or a `Set` (`Tags.has("red")`). A label that holds a `.` or a `[`, or is empty,
  is quoted the same way as the first step: `["Catalog.preview"].summary`, while `Catalog.preview`
  is always the field `preview` of the pod `Catalog`. Every other label is written as it is
  (`Cart total.amount`). `get_state` reads every path a tool returned. It also reads the older
  spelling with dots only (`Cart.items.0.name`); and when no pod has the label a bare path
  begins with (up to its first `.` or `[`), it takes the longest label that fits, so
  `app.config.theme` still finds a pod labelled `app.config` as long as there is no pod `app`.

## `npx rocket-state mcp` {#command}

```bash
npx rocket-state mcp [--port 7717] [--host 127.0.0.1] [--no-stdio] [--allow-origin <origin>]
```

| Flag | Environment variable | Default | Description |
| :-- | :-- | :-- | :-- |
| `--port` | `ROCKET_STATE_MCP_PORT` | `7717` | Port to listen on. `0` lets the system choose; the command prints it |
| `--host` | `ROCKET_STATE_MCP_HOST` | `127.0.0.1` | Address to listen on |
| `--no-stdio` | | off | Speak MCP over HTTP only. Standard input and output are used when the input is not a terminal, which is how a client that starts the command talks to it |
| `--allow-origin` | | none | An origin whose pages may report, besides the local ones. May be given more than once |
| `--help`, `-h` | | | Print the usage. So does the command with no arguments, and `rocket-state help` |
| `--version`, `-v` | | | Print the version |

- A flag and its value may be written as one word: `--port=7717`.
- MCP over HTTP is at `http://<host>:<port>/mcp`.
- A port held by a `rocket-state mcp` started earlier is taken over, whatever its version. Held by
  anything else, also by a program that takes the connection and never answers, the command stops
  within a second and says so.
- Clients with a handshake (revisions up to `2025-11-25`) and clients without one (`2026-07-28`)
  are both answered.
- The command writes nothing but protocol messages to standard output; what it has to say goes to
  standard error.

### Who may reach it {#who-may-reach-it}

One rule for both directions: a program on your machine, and a page you are developing. A page of any other site is refused.

| Request | Accepted from | Otherwise |
| :-- | :-- | :-- |
| `POST /events` (an app reports) | A request with no `Origin` header (a program); a page on `localhost`, a name ending in `.localhost` or `.test`, a loopback address or a private-network address (`10.`, `172.16.` to `172.31.`, `192.168.`); an origin given with `--allow-origin` | `403`. The command says so once per origin on standard error, and `status` lists it under `refusedReportsFrom` |
| `POST /mcp` (a client reads) | A request with no `Origin` header, or a local one | Refused: what it returns is your app's state |

## The tools {#tools}

| Tool | Arguments | Returns |
| :-- | :-- | :-- |
| `status` | none | `running`, `url` and `appsReportTo` (or `stopped` when it is not running), `connected`, `app`, `sessionStarted`, `lastReportReceived`, `cursor`, `eventsHeld`, `eventLimit`, `eventsDroppedOverLimit`, `eventsNeverReceived`, `labelledPods` (twenty of them, with `moreLabelledPods`), the filters in force, `quiet` when nothing has arrived for half a minute, and `refusedReportsFrom` when a page was turned away |
| `start_server` | `port?` (1 to 65535; default: the port the server had) | `running`, `url`, `appsReportTo`, and `note` when it was already running there |
| `stop_server` | none | `running: false`, `stopped`, and `note` when it was already stopped |
| `get_state` | `path?`, `depth?` | `cursor`, `state` |
| `list_events` | `since?`, `match?`, `limit?` (default 20, at most 100) | `events`, `cursor`, and `hasMore`, `notHeld`, `sessionRestarted` when they apply |
| `get_event` | `id`, `depth?` | The event with `changes` (`path`, `before`, `after`), its `action` and its `value` |
| `wait_for_event` | `since?`, `match?`, `timeoutMs?` (default 5000, at most 30000) | `events`, `cursor`, `timedOut`, and `hasMore`, `notHeld`, `sessionRestarted` when they apply |

- An event in a list: `id`, `msSinceSessionStart`, `type` (`<source>/<identify>`), and where they
  apply `origin`, `triggeredBy` (twenty names, with `moreTriggers`; two hundred in `get_event`),
  `action`, `changed` (paths), `moreChanges`.
- The `<source>` of a type is one of `pod`, `computedPod`, `usePod`, `refPod`, `useRefPod`,
  `useSyncedPod`, `reducerPod`, `useReducerPod`, `asyncPod`, `useAsyncPod`, `satellite`,
  `useSatellite`, `liftoff`, `onChange`, `usePodValue`, `Satellite` (the
  [action types](/reference/devtools#action-types-and-payloads)), `broadcast` for an event the
  app sent with [`broadcast()`](/reference/devtools#broadcast), or, for a store of another library,
  `redux`, `zustand`, `mobx`, `valtio`, `jotai`, `recoil`, `legend`, `useState`, `useReducer` or
  `useMemo` ([the adapters](/reference/adapters#every-adapter)). A store's value is state, as a
  pod's is: `get_state` returns it, and `status` lists its label among `labelledPods`.
- A broadcast has `origin` and `action` (its payload) where it was given them, and never
  `triggeredBy` or `changed`; `get_event` returns its whole `action`, and no `changes` or `value`.
  It changes nothing `get_state` returns. `status` counts it in `eventsHeld` and never lists it
  among `labelledPods`. `match: "broadcast/"` finds every one, and its name or its origin finds it
  too:

  ```json
  {
    "id": 33371467310002,
    "msSinceSessionStart": 18,
    "type": "broadcast/checkout started",
    "origin": "CheckoutButton",
    "action": {
      "cartId": "c1",
      "items": ["{object with 2 keys}"],
      "total": 12
    }
  }
  ```
- `path` begins with a label, as `status` lists it, whatever the label has in it: `app.config.theme`
  reads `theme` of the pod labelled `app.config`.
- `match` is part of a type or an origin, in any case. `depth` is how many levels of a value are
  shown (default 4, at most 12); in `get_event` it applies to the `action` too, which a list of
  events shows two levels of.
- A cursor of a session that is over returns the events of the new session, with `sessionRestarted`.
  A cursor is a server's own: one kept from before the server was restarted is such a cursor too.
- An event's `id` is a number of this server's own: each server starts from a number it draws at
  random (`28549034117000`, say), and a new session (a reload, another `enable()`) goes on
  counting where the one before stopped. So an `id` or a cursor kept from an earlier session, or
  from before the server was restarted, never finds another event, whatever the machine's clock
  says: `get_event` says that it is not held. A gap in the numbers is an event that never arrived.
- `notHeld` counts the events between the cursor and the last one a result covers that the server
  does not have: those let go of over `lru`, and those that never arrived (a request that failed),
  also between two events it returns. `hasMore` is there only when another event follows the page.
- `--host` and the `host` option take an IPv6 address with or without its brackets (`::1`,
  `[::1]`).

<p class="next">Next <a href="/reference/adapters">rocket-state/adapters</a></p>
