---
title: The MCP server
description: Reference for enable({ mcp }) and the rocket-state mcp command - its options and flags, who may reach it, what never leaves the app, and what each of the eight tools takes and returns.
---

# The MCP server

The package ships a server that shows a coding agent what your running app's state is doing: the value under every label, every change with what it woke and, where the app or its library names one, who made it, every event the app [broadcasts](/reference/devtools#broadcast), and every error it reports. The state may come from Rocket State's pods, from [an adapter](/reference/adapters) of Redux, Redux Toolkit, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query or React's hooks, from `reportStore()` for any other store, or from all of them in one session. An app with pods reports with `enable({ mcp })`, an app without them with [`rocketStateMcp.enable()`](/reference/adapters#rocketstatemcp); an MCP client reads it through eight tools. Learn: [Give your agent your state](/agent/).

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
`rocketStateMcp.enable()` takes the same options, and `name`.

| Option | Type | Default | Description |
| :-- | :-- | :-- | :-- |
| `port` | `number` | `7717` | The port the server listens on |
| `host` | `string` | `'127.0.0.1'` | The machine the server runs on, as the app reaches it |
| `lru` | `number` | `100` | How many events the server keeps before it drops the oldest |
| `only` | `ReadonlyArray<string>` | none | Report only what carries one of these `identify` labels, `broadcast()` names or origin names, each matched whole |
| `except` | `ReadonlyArray<string>` | none | Report everything but what carries one of these |
| `redact` | `false`, or a list of strings and `RegExp`s | `defaultRedactedKeys` | The keys whose values never leave the app: [What is never sent](#redact) |

- `only` and `except` together are a type error, and throw
  `Rocket State: mcp takes "only" or "except", not both` before anything is connected.
- Reports made in one launch leave as one request (`POST http://<host>:<port>/events`, JSON sent as
  `text/plain`). A request that finds no server is dropped; the next one that arrives carries the
  latest value of every label that was reported. After a request that did not arrive, what
  was reported while it was on its way and what is reported in the next second (two, after a
  second failure) wait and leave as one request, at most the newest hundred reports.
- Each `enable()` is a new session, which empties the server. The server is told of it at once,
  with a request that carries no event. `disable()` drops what was still waiting to be sent. A
  session the server had let go of (a second tab of the app that reports again) is answered with
  `409`, and sends its whole state at once; the server shows that session from then on. A request
  of a session that was disabled since, still on its way when the next one began, changes nothing
  the server shows.
- A value JSON has no form for is written in the app as a tag, `{ __type, value }`, so that
  nothing is lost without a word and nothing can make a report throw:

  | `__type` | Stands for | `value` |
  | :-- | :-- | :-- |
  | `Map`, `Set` | A `Map` or a `Set` | Its entries as `[key, value]` pairs, its members |
  | `Date` | A `Date` | Its ISO text |
  | `BigInt`, `Number` | A `bigint`, a number that is not finite | Its text: `12`, `Infinity` |
  | `Function`, `Symbol` | A function, a symbol | Its name, its description |
  | `Error` | An `Error` | `"<name>: <message>"` |
  | `Promise` | A promise | `{ status, value, reason }` where React's `use()` or Valtio wrote a status on it; none otherwise |
  | `ReactElement` | A React element | Its type and key as text, `<li key="3" />`; never its props |
  | `DOMNode` | An element or another DOM node | Its name and id, `DIV#cart-badge` |
  | `URLSearchParams` | A `URLSearchParams` | Its text, `q=rocket&page=2` |
  | `File`, `Blob` | A file or a blob | `{ name, size, type }`; its content is never read |
  | `Circular` | A value that contains itself, where it meets itself again | none |
  | `Redacted` | A value under a key [`redact`](#redact) matches | none |
  | `Undefined` | A pod or a store that holds `undefined` | none |
  | `Unserializable` | A value that cannot be read at all (a getter that throws, a revoked `Proxy`) | none |
  | `Object` | An object of the app's own that has a `__type` field | `[its __type, its other fields]`, as `persist` stores it |

- A `FormData` is written as its fields, a name sent more than once with the list of its values:
  `{ "email": "ada@example.com", "tags": ["tea", "milk"] }`. React's own `$ACTION_...` fields are
  left out, and a file in it is written as any file is.
- Inside an object or a list, JSON's own rule applies: a field that holds `undefined` is left out,
  an item is `null`. So every object with a `__type` that a tool shows is a tag, and the server
  takes a tag as one value. When it works out what changed, a `Map` is the one tag it looks into: a
  change of an entry is written at the entry's path, `Users.get("u1").name`, when every key of the
  `Map` has a spelling in JSON; otherwise, and for a `Set`, the change is the whole value's, at its
  path. Two tags that say the same, a `Date` written again, are no change.
- `only` and `except` match a label or an origin name whole: `except: ['Catalog']` leaves out the
  label `Catalog` and every path inside it, and still reports a pod labelled
  `Catalog.preview`. A pod that is left out is written `(not reported)` where it woke a reaction.
- A path is written as code writes it: the label, then `.name` for a name that may follow a dot,
  `[0]` for a position in a list and `["eu.west"]` (JSON's quoting) for any other name
  (`Rollout["eu.west"]`, `Board.byIndex["0"]`). An entry of a `Map` is `.get(<key>)` with the key
  in JSON's spelling (`Users.get("u1").name`, `Scores.get(42)`), and `.size` and `.has(<key>)`
  follow a `Map` or a `Set` (`Tags.has("red")`). A label that holds a `.` or a `[`, or is empty,
  is quoted the same way as the first step: `["Catalog.preview"].summary`, while `Catalog.preview`
  is always the field `preview` of the label `Catalog`. Every other label is written as it is
  (`Cart total.amount`). `get_state` reads every path a tool returned. It also reads the older
  spelling with dots only (`Cart.items.0.name`); and when no label is the one a bare path begins
  with (up to its first `.` or `[`), it takes the longest label that fits, so
  `app.config.theme` still finds the label `app.config` as long as there is no label `app`.

### What is never sent {#redact}

```ts
import { defaultRedactedKeys, rocketStateReduxDevTools } from 'rocket-state/devtools';

rocketStateReduxDevTools.enable({
  mcp: { redact: [...defaultRedactedKeys, 'iban'] },
});
```

The value under a key that names a secret is written `{ "__type": "Redacted" }` in the app, as the
value is written down, so it never leaves the app: not in the state, an action, a `broadcast()`
payload, or the whole state sent again. `get_state` with `path: "Account"` then returns:

```json
{
  "cursor": "36549300676-36549300675002",
  "path": "Account",
  "state": {
    "owner": "Ada",
    "iban": { "__type": "Redacted" },
    "password": { "__type": "Redacted" },
    "blob": { "__type": "Blob", "value": { "size": 2, "type": "text/plain" } },
    "cookieConsent": true,
    "maxTokens": 4
  }
}
```

| `redact` | What is redacted |
| :-- | :-- |
| not given | `defaultRedactedKeys`: `'password'`, `'passwd'`, `'pwd'`, `'secret'`, `'credential'`, `'authorization'`, `'api_key'`, `'private_key'`, `'jwt'`, `'card_number'`, `'cvc'`, `'cvv'`, `/token$/` and `/^(set-)?cookies?$/` |
| a list | That list, in place of the default. Spread `defaultRedactedKeys` into it to add to it |
| `false` | Nothing: every value is sent |

- A string matches every key it is part of, in any case, and a `_` or `-` in it matches either one
  or none: `'api_key'` matches `apiKey` and `x-api-key`. A `RegExp` is tested against the key, in
  any case. The default leaves ordinary state alone: `/token$/` takes `accessToken` and
  `refresh_token`, not `maxTokens`; the cookie pattern takes `cookie` and `set-cookie`, not
  `cookieConsent`.
- A field of an object, an entry of a `Map` (by its key) and a field of a `FormData` are redacted;
  a position in a list is not a key. Labels, paths and the names of events never are.
- A change from one redacted value to another is no change: the server never sees either.
- `redact` applies to what the MCP server is sent. The Redux DevTools extension, in your own
  browser, is given the values as they are.
- It is a guard by the name of a key, not a guarantee: a secret under another name, or inside a
  string (a URL, a request body), is sent as it is.

`defaultRedactedKeys` is exported by `rocket-state/devtools` and by `rocket-state/adapters`.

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

Six tools read what the app reported; two turn the server's listening off and on. None changes the app.

| Tool | Arguments | Returns |
| :-- | :-- | :-- |
| `status` | none | `running`, `url` and `appsReportTo` (or `stopped` when it is not running), `connected`, `app`, `sessionStarted`, `lastReportReceived`, `cursor` (now), `eventsHeld`, `eventLimit`, `eventsDroppedOverLimit`, `eventsNeverReceived`, `unchangedReportsNotStored`, `errorEvents` and `latestError`, `labels` (twenty, the most recently changed first, with `moreLabels`), `labelledPods` (the names of the labels that hold state), `onlyReporting` or `notReporting` (the filters in force), `quiet` when nothing has arrived for half a minute, and `refusedReportsFrom` when a page was turned away |
| `start_server` | `port?` (1 to 65535; default: the port the server had) | `running`, `url`, `appsReportTo`, and `note` when it was already running there |
| `stop_server` | none | `running: false`, `stopped`, and `note` when it was already stopped |
| `get_state` | `path?`, `paths?` (up to twenty), `depth?`, `maxChars?` | `cursor`, and `state` (with `path` when one was given), or `values` by path and `notFound` for `paths`; `depthUsed` and `shallower` when it was shown less deep to fit; `outline`, `moreLabels` and `tooLarge` in place of `state` when the whole state does not fit; `ended` for a path of a label that ended |
| `find_in_state` | `text` or `pattern` (a regular expression, at most 200 characters), `in?` (`keys`, `values` or `both`, the default), `path?`, `maxResults?` (default 20, at most 100) | `cursor`, `matches` (each `path`, `on`: `key` or `value`, and a short `value`), and `moreMatches`, `searchStopped` when they apply |
| `list_events` | `since?` (or `cursor`), `match?`, [the filters](#filters), `detail?` (`paths` or `changes`), `limit?` (default 20, at most 100), `maxChars?` | `events`, `cursor`, and `hasMore`, `notHeld`, `sessionRestarted`, `shallower`, `cut` when they apply |
| `get_event` | `id`, `depth?`, `include?` (`value`), `maxChars?` | The event with `changes`, its whole `action`, what triggered it (two hundred names), what a reaction produced as `value`, and `hint` when it is `changedInPlace`. For a report of state, `valueNotShown`, or with `include: "value"` the whole `value` the label held after it |
| `wait_for_event` | `since?` (or `cursor`), `match?`, [the filters](#filters), `detail?`, `timeoutMs?` (default 5000, at most 30000), `settleMs?` (default 0, at most 10000), `maxChars?` | What `list_events` returns, with `timedOut`, and `notMatching` on a timeout when the filters left events out |

- **An argument a tool does not take is refused**, with the list of those it does:
  `list_events does not take "sinc". Its arguments: since, cursor, match, source, label, path, action, error, except, detail, limit, maxChars`.
  `cursor`, the name every result gives a cursor, is taken as `since`.
- **`wait_for_event` returns the events.** It waits for the first one after the cursor (after now,
  without one) that the filters take, and returns it with those that came with it. With
  `settleMs` it goes on collecting until that long passes with no further event, so a click, its
  request and the answer come back in one call; the call lasts 30 seconds at most, and returns at
  most twenty events.
- **`detail: "changes"`** gives each event `changes` in place of `changed`: every path with its
  value before and after, so no `get_event` is needed.
- An event in a list: `id`, `msSinceSessionStart`, `type` (`<source>/<label>`), and where they
  apply `origin`, `triggeredBy` (twenty names, with `moreTriggers`), `action` (three levels deep),
  `ended`, `error`, `changedInPlace`, `changed` (paths) or `changes`, and `moreChanges` beyond
  twenty.
- The `<source>` of a type is one of `pod`, `computedPod`, `usePod`, `refPod`, `useRefPod`,
  `useSyncedPod`, `reducerPod`, `useReducerPod`, `asyncPod`, `useAsyncPod`, `satellite`,
  `useSatellite`, `liftoff`, `onChange`, `usePodValue`, `Satellite` (the
  [action types](/reference/devtools#action-types-and-payloads)), `broadcast` for an event the
  app sent with [`broadcast()`](/reference/devtools#broadcast), `error` for something that threw
  and belongs to no label, or, for a store of another library, `redux`, `zustand`, `mobx`,
  `valtio`, `jotai`, `recoil`, `legend`, `xstate`, `xstateStore`, `tanstackQuery`, `useState`,
  `useReducer`, `useMemo`, `useActionState`, `useOptimistic`, `useReport` or `store`
  (`reportStore()`) ([the adapters](/reference/adapters#every-adapter)). A store's value is state,
  as a pod's is: `get_state` returns it, and `status` lists its label.
- A broadcast has `origin` and `action` (its payload) where it was given them, and never
  `triggeredBy` or `changed`; `get_event` returns its whole `action`, and no `changes` or `value`.
  It changes nothing `get_state` returns. `status` counts it in `eventsHeld` and never lists it
  among `labels`. `source: "broadcast"` finds every one, and `match` finds one by its name or its
  origin:

  ```json
  {
    "id": 36549300675002,
    "msSinceSessionStart": 106,
    "type": "broadcast/checkout started",
    "origin": "CheckoutButton",
    "action": {
      "cartId": "c1",
      "items": [{ "id": 7, "qty": 1 }],
      "total": 12
    }
  }
  ```
- `path` begins with a label, as `status` lists it, whatever the label has in it: `app.config.theme`
  reads `theme` of the label `app.config`.
- `match` is part of a type or an origin, in any case. `depth` is how many levels of a value are
  shown (default 4, at most 12); in `get_event` it applies to the `action` too.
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

### Filters {#filters}

`list_events` and `wait_for_event` take the same filters. An event must pass every one given, and
none of those under `except`. Each but `error` takes one value or a list of alternatives.

| Filter | An event passes when | For example |
| :-- | :-- | :-- |
| `source` | Its source is one of these. Any other is refused, with the list | `"redux"`, `["pod", "broadcast"]`, `"error"` |
| `label` | Its label is one of these, exactly | `"Shop"` |
| `path` | It changed something at, below or above one of these paths, or was triggered there. An event that ended, or changed more than twenty paths, is taken to touch its whole label | `"Cart.items"` takes a change of `Cart.items[3].qty` and of the whole `Cart` |
| `action` | Its action's `type` (or its action, when that is a string) contains one of these, in any case. An action with no `type` of its own, as `{ batched: [...] }` of React's reducer hooks, never matches, nor is left out by `except`: use `label`, `source` or `match` | `"fulfilled"`: a request finished |
| `error` | It carries an error. Takes `true` only | `true` |
| `except` | It meets none of these, read as the filters of the same names | `{ "action": "tick" }`, `{ "label": ["Clock", "Mouse"] }` |
| `match` | Its type or its origin contains this, in any case | `"AddButton"` |

On a timeout, `wait_for_event` says how many events arrived after the cursor that the filters
left out:

```json
{
  "events": [],
  "cursor": "64525922443-64525922442015",
  "timedOut": true,
  "notMatching": "1 events arrived after the cursor that the filters left out: the app did act"
}
```

### What an event says {#events}

| Field | When | What it means |
| :-- | :-- | :-- |
| `changed`, `changes` | A report of state | The paths that hold another value than before; with `changes`, each with `before` and `after`. A side that is absent did not exist. The first report of a label changes the whole label |
| `inserted`, `removed`, `reordered` | A change in a list whose items moved | See below |
| `ended` | A label whose report was stopped: a component unmounted, a store's report was ended | The label leaves the state. `get_state` answers a path of it with `ended`, and `status` marks it. A later report under the label makes it live again |
| `error` | Something threw: a store's action (a Redux reducer), a MobX reaction, an error nothing caught that [`reportErrors()`](/reference/adapters) reports, or one React caught that [`reportRootErrors()`](/agent/errors#reportrooterrors) reports | `"<name>: <message>"`, never the stack. It changes no state: the event of a store's action carries the action and no change; one of the source `error` is `error/uncaught`, `error/unhandled rejection`, `error/mobx reaction`, `error/react caught`, `error/react uncaught` or `error/react recoverable` |
| `changedInPlace` | A store whose state is the same object after the action, with other content | The state was mutated in place, and the store's subscribers, which compare the object, were not told. `get_event` adds a `hint` that says so |

A list whose items can be told apart (primitives by their value, objects by an `id` or a `key`
field every item has, no two alike) is compared item by item once one of its items has moved.
One item added at the front is one change, at its position now:

```json
{ "path": "Todos[0]", "after": { "id": 0, "title": "Plan" }, "inserted": true }
```

An item taken out is one change at the position it had, `{ "path": "Todos[1]", "before": { "id": 0, "title": "Plan" }, "removed": true }`.
A new order is one change at the list's path, with what tells the items apart in each order, and
an item that changed as well is a change of its own at its position now:

```json
[
  { "path": "Todos[2].title", "before": "Fuel", "after": "Fuel done" },
  { "path": "Todos", "before": [0, 1, 2], "after": [2, 0, 1], "reordered": true }
]
```

A list whose items cannot be told apart, or whose items only changed in place or were added or
removed at the end, is compared by position.

**A store's report that changed nothing is counted, not stored**: one of another library's store
that names no action and no origin, after its label's first. Many of them are a value made anew
on every render. `status` counts them in `unchangedReportsNotStored`, and per label, since its last
change, in `unchangedRepeats`. A pod's report is always an event.

### What `status` says {#status}

Called first, and whenever a result is unexpectedly empty. Here, of an app with no pods that reports to a server started with `--port 7797`:

```json
{
  "running": true,
  "url": "http://127.0.0.1:7797",
  "appsReportTo": "http://127.0.0.1:7797/events",
  "connected": true,
  "app": "Orbit Supply",
  "sessionStarted": "2026-12-11T07:27:44.263Z",
  "lastReportReceived": "2026-12-11T07:27:44.424Z",
  "cursor": "59433540845-59433540844019",
  "eventsHeld": 7,
  "eventLimit": 100,
  "eventsDroppedOverLimit": 0,
  "eventsNeverReceived": 0,
  "unchangedReportsNotStored": 12,
  "errorEvents": 1,
  "latestError": {
    "id": 59433540844019,
    "type": "error/uncaught",
    "error": "TypeError: Cannot read properties of undefined (reading 'price')"
  },
  "labels": [
    { "label": "Shop", "source": "redux", "events": 2, "msSinceLastChange": 204 },
    {
      "label": "Checkout",
      "source": "zustand",
      "events": 2,
      "msSinceLastChange": 204,
      "ended": "at event 59433540844018: its report was stopped, and get_state no longer shows it"
    },
    { "label": "Ui", "source": "zustand", "events": 1, "msSinceLastChange": 344 },
    {
      "label": "Search",
      "source": "store",
      "events": 1,
      "msSinceLastChange": 344,
      "unchangedRepeats": "Reported 12 more times with the same content since its last change, the last 0 s ago (not stored as events): a value made anew on every render, an unstable memo or dependency, reads like this"
    }
  ],
  "labelledPods": ["Shop", "Ui", "Search"]
}
```

- `labels` lists every label the app reported state under, with its `source`, its `events`, how long since it
  changed, `ended` when it ended, `unchangedRepeats` when it keeps being reported with the same
  content, and `warning` when two stores report under it:
  `"Reported by store and zustand: stores under one label overwrite each other. Give each a label of its own."`
- `errorEvents` counts the events held that carry an error, and `latestError` names the newest.
- `labelledPods` is the names of the labels that hold state now, under the name the field had
  first.

### Results that fit {#sizes}

Every result of `get_state`, `list_events`, `get_event` and `wait_for_event` fits a total size,
`maxChars` (default 24000 characters, from 2000 to 60000), and says what it left out:

- Long lists (twenty items), wide objects (forty keys) and long strings (300 characters) are cut
  at every level, and each cut says how much is left: `"… (+2980 more items)"`. A level below
  `depth` is summed up: `"[list of 3000]"`, `"{object with 5 keys}"`.
- A result that does not fit is shown less deep, with `depthUsed` and `shallower`:
  `"Shown 1 levels deep instead of 6 to fit \"maxChars\": ask for a deeper part with \"path\", or raise \"maxChars\" (up to 60000)"`.
- A whole state that does not fit two levels deep comes back as an outline: each label's
  `source`, its `kind` and `size`, and its first twenty keys, with `tooLarge` saying how to read on.
- The four tools that take `maxChars` declare its largest value in the list of tools, as
  `_meta["anthropic/maxResultSizeChars"]: 60000`. Claude Code saves a text result longer than
  50,000 characters to a file unless the tool declares a size, so a result asked for with
  `maxChars: 60000` is shown in the conversation. A client that does not know the key ignores it.
- A page of events that does not fit one level deep keeps the events that fit, and `cut` says how
  many more there are: the cursor goes on from the last one shown.

```json
{
  "cursor": "12653761084-12653761083003",
  "outline": {
    "Shop": { "source": "redux", "kind": "object", "size": 3, "keys": ["cart", "products", "orders"] },
    "Messages": {
      "source": "store",
      "kind": "object",
      "size": 120,
      "keys": ["message0", "message1", "message2", "message3", "message4", "message5", "message6", "message7", "message8", "message9", "message10", "message11", "message12", "message13", "message14", "message15", "message16", "message17", "message18", "message19"]
    },
    "Help": {
      "source": "store",
      "kind": "object",
      "size": 120,
      "keys": ["message0", "message1", "message2", "message3", "message4", "message5", "message6", "message7", "message8", "message9", "message10", "message11", "message12", "message13", "message14", "message15", "message16", "message17", "message18", "message19"]
    }
  },
  "tooLarge": "The whole state is 27278 characters even 2 levels deep, over \"maxChars\" (24000): this is its outline. Give \"path\" (a label, or a label and keys) or \"paths\" to read parts of it, or find_in_state to find where a value is."
}
```

<p class="next">Next <a href="/reference/adapters">rocket-state/adapters</a></p>
