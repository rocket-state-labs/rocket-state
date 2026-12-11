---
title: Let a coding agent see your state
description: Run one command and an LLM that drives your app in a browser or a simulator can read every state change, where it came from, what it triggered and what threw.
---

# Let a coding agent see your state

<p class="lede">A coding agent that clicks through your app sees pixels. With one option and one command it also sees what each click did to your state: what changed, who changed it, what that woke up, and what threw. Two calls per action, in pods or in the state library you already use.</p>

<div class="rs-visual vp-raw rs-bay">
<AgentScene />
</div>

## The first two minutes {#first-two-minutes}

**1. The app reports.** In its entry file, in development, before the state changes:

```ts
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ mcp: {} });
}
```

**2. The state has names.** Only what carries a label is reported, and a write says where it came from when you tell it:

```ts
import { origin, pod, satellite } from 'rocket-state';

declare function saveCart(items: string[]): void;

const cart$ = pod({ items: [] as string[] }, { identify: 'Cart' });
satellite(() => saveCart(cart$.items.get()), { identify: 'SaveCart' });

cart$.items.push('rocket', origin('AddButton'));
```

**3. The agent gets the server.** `npx rocket-state mcp` is an [MCP](https://modelcontextprotocol.io) server that ships in the package. Your agent's client starts it:

```bash
claude mcp add rocket-state -- npx rocket-state mcp
```

**4. Ask.** Run the app, and ask the agent something it could not answer from the screen: "Add a rocket to the cart and tell me what that changed." It calls `status`, whose `cursor` marks now, clicks, then calls `wait_for_event` with that cursor and `detail: "changes"`. The answer is the events themselves, each change with its value before and after:

```json
{
  "events": [
    {
      "id": 51559294699004,
      "msSinceSessionStart": 156,
      "type": "pod/Cart",
      "origin": "AddButton",
      "changes": [{ "path": "Cart.items[1]", "after": "rocket" }]
    },
    {
      "id": 51559294699005,
      "msSinceSessionStart": 157,
      "type": "satellite/SaveCart",
      "triggeredBy": ["Cart.items"]
    }
  ],
  "cursor": "51559294700-51559294699005",
  "timedOut": false
}
```

It now knows three things the screen cannot tell it:

- **The click reached the state.** `pod/Cart` changed, a `rocket` went in at `Cart.items[1]`, and the write came from `AddButton` (an [`origin()`](/learn/practice/origin#origin)).
- **What that set off.** The satellite `SaveCart` ran because `Cart.items` changed.
- **Where a bug is.** If the cart badge on screen still shows 1, the state is right and the fault is in rendering. If no event followed the click, the click did not reach the reported state, unless it changed the state in place, the field is not observed, or another instance of the store took it.

Nothing here needs the Redux DevTools browser extension, so it also works in a browser an agent controls, in React Native and in a Node process. Other clients (Cursor, Codex, any MCP client) are [below](#the-server), and `npx rocket-state skills` adds two skills that teach an agent the library and this loop.

**State in Redux, Zustand, MobX, XState, TanStack Query or React's own hooks?** Keep it there. One line per store reports it to the same server, with no pods at all, and the agent reads it with the same tools: [Keep your state library, get the MCP server](/learn/practice/adapters).

## `enable({ mcp })` {#mcp-option}

```ts
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

rocketStateReduxDevTools.enable({
  name: 'Checkout app',
  mcp: { port: 7717, lru: 50, only: ['Cart', 'AddButton'] },
});
```

| Option | Default | What it does |
| :-- | :-- | :-- |
| `port` | `7717` | The port `npx rocket-state mcp` listens on |
| `host` | `'127.0.0.1'` | The machine that server runs on, as the app reaches it. A phone needs your computer's address here |
| `lru` | `100` | How many events the server keeps. Beyond that the oldest is dropped. The current value of every label is always kept |
| `only` | none | Send only what carries one of these `identify` labels or origin names |
| `except` | none | Send everything but what carries one of these labels or origin names |
| `redact` | passwords, secrets, tokens and the like | The keys whose values never leave the app. [Below](#security) |

- Every option is optional: `enable({ mcp: {} })` is enough. An app with no pods passes the same options to `rocketStateMcp.enable()`.
- `only` and `except` exclude each other. TypeScript rejects both together, and at runtime `enable()` throws `Rocket State: mcp takes "only" or "except", not both`.
- The filters apply in the app, so what they leave out never leaves the page: not its value, and not its name. A reaction that was woken by a pod that is left out lists it as `(not reported)`.
- A name is matched whole. `except: ['Catalog']` leaves out the label `Catalog`, with every path inside it, and still sends a pod labelled `Catalog.preview`.
- Each `enable()` starts a new session, and so does a page reload. The server is told at once, before anything is reported, and then forgets the session before it, also when it was left running from an earlier day.
- With the browser extension installed too, both receive every report.

## `npx rocket-state mcp` {#the-server}

```bash
npx rocket-state mcp --port 7717 --host 127.0.0.1
```

| Setting | Flag | Environment variable | Default |
| :-- | :-- | :-- | :-- |
| Port | `--port` | `ROCKET_STATE_MCP_PORT` | `7717` |
| Address to listen on | `--host` | `ROCKET_STATE_MCP_HOST` | `127.0.0.1` |
| Another origin that may report | `--allow-origin` | | none |

A flag wins over the environment variable, and `--port=7717` is the same as `--port 7717`. The port must be the one the app sends to.

An MCP client usually starts the command itself. In Claude Code:

```bash
claude mcp add rocket-state -- npx rocket-state mcp
```

Or in a client's JSON configuration:

```json
{
  "mcpServers": {
    "rocket-state": { "command": "npx", "args": ["rocket-state", "mcp"] }
  }
}
```

A client that connects by URL instead uses `http://127.0.0.1:7717/mcp`.

- **A port in use.** If a `rocket-state mcp` started earlier still holds the port (a client that restarted leaves one behind), the new one takes it over, whatever either one's version. If another program holds it, the command stops and says so; it never picks a different port by itself, because the app would not know where to send.
- **No dependencies.** The server is part of the `rocket-state` package and uses only Node (18 or later).

## What leaves your app, and who can read it {#security}

| | |
| :-- | :-- |
| **What is sent** | The value of each label when it changes (a pod, a store an adapter reports), each labelled reaction's run, each event you [`broadcast()`](#broadcast) with what you send along, and what threw where an adapter or `reportErrors()` reports it. Nothing else without `identify`; nothing that `only` / `except` leaves out, not even its name |
| **What is never sent** | The value under a key that names a secret: `password`, `secret`, `authorization`, `apiKey`, `accessToken`, `cookie` and the like. It is written `{ "__type": "Redacted" }` in the app, as the value is written down. `redact` sets the list |
| **When** | Only after `enable({ mcp })` or `rocketStateMcp.enable()`. Behind a build-time check, a production build has [none of the code](/learn/practice/devtools#production) |
| **Where to** | `127.0.0.1` on your own machine, unless you give a `host`. `--host 0.0.0.0` lets a phone on your network report: use it only on a network you trust |
| **Who may report** | Programs (a Node process, a React Native app) and pages under development: `localhost`, a name ending in `.localhost` or `.test`, addresses of your private network. A page of any other site is refused, because what is reported is what your agent reads. An app served from elsewhere is allowed by name: `--allow-origin https://staging.example.com` |
| **Who may read** | MCP clients on your machine. The server refuses `/mcp` to a page of another site |
| **What a tool can change** | Nothing in your app. Every tool that looks at state only reads |

A page that was refused is named where you started the server, and by `status`.

To keep another field in the app, add its key to the default list; `false` sends every value:

```ts
import { defaultRedactedKeys, rocketStateReduxDevTools } from 'rocket-state/devtools';

rocketStateReduxDevTools.enable({
  mcp: { redact: [...defaultRedactedKeys, 'iban'] },
});
```

A key is matched by its name, in any case (`api_key` also takes `apiKey` and `x-api-key`). A secret kept under another name, or inside a string such as a URL, is sent as it is: [the full rules](/reference/mcp#redact).

## The tools {#tools}

Six tools read what the app reported. Each result carries a `cursor`; given back as `since` (or as `cursor`), it asks for what came after.

| Tool | The agent asks | Arguments | It gets |
| :-- | :-- | :-- | :-- |
| `status` | Is the server running, is an app connected, and what am I seeing? | none | Whether the server listens, whether an app reports, a cursor that marks now, every label with its source and how long since it changed, labels that ended, errors held |
| `wait_for_event` | What did my action do? | `cursor`, the filters, `detail?`, `settleMs?`, `timeoutMs?` (5000) | The events after the cursor, as soon as the first arrives; with `detail: "changes"`, each value before and after |
| `list_events` | What happened since this cursor? | `cursor?`, the filters, `detail?`, `limit?` (20) | The events after the cursor, page by page |
| `get_event` | Show me more of that one | `id`, `depth?`, `include?` | One event deeper: its whole action, every change, and with `include: "value"` the whole value after it |
| `get_state` | What is the state now? | `path?` (`Cart.items[0]`), `paths?`, `depth?` (4) | The current value of every label, or the parts asked for |
| `find_in_state` | Where is this value? | `text` or `pattern`, `in?`, `path?` | Every path whose key or value matches, across every label |

The loop the server also tells the agent is two calls per action:

1. `status`, and keep its `cursor`.
2. Act in the app.
3. `wait_for_event` with that cursor. It returns the events, so the agent reads what changed without another call. `get_event` is for more of one event.

**Wait for exactly what you expect.** `list_events` and `wait_for_event` take the same filters:

| Filter | Use it when | For example |
| :-- | :-- | :-- |
| `source` | Only one library or kind of event matters | `"redux"`, `"broadcast"`, `"error"` |
| `label` | Only one store or pod matters | `"Shop"` |
| `path` | Only one part of the state matters | `"Cart.items"` |
| `action` | The event you expect has an action you can name | `"fulfilled"`: wait until a request is done |
| `error` | You want to know whether something threw | `true` |
| `except` | Something noisy hides the rest | `{ "label": ["Clock", "Mouse"] }` |

A click often makes a write, then a request, then its answer. `settleMs` keeps collecting until the app has been quiet that long, so one call returns all three (`settleMs: 300`, a Redux Toolkit thunk):

```json
{
  "events": [
    {
      "id": 10546892754004,
      "msSinceSessionStart": 245,
      "type": "redux/Shop",
      "action": { "type": "cart/added", "payload": "rocket" },
      "changes": [{ "path": "Shop.cart.items[0]", "after": "rocket" }]
    },
    {
      "id": 10546892754005,
      "msSinceSessionStart": 245,
      "type": "redux/Shop",
      "action": {
        "type": "products/load/pending",
        "meta": { "requestId": "ufAiECmDVgUcAAea__sLu", "requestStatus": "pending" }
      },
      "changes": [{ "path": "Shop.cart.loading", "before": false, "after": true }]
    },
    {
      "id": 10546892754006,
      "msSinceSessionStart": 326,
      "type": "redux/Shop",
      "action": {
        "type": "products/load/fulfilled",
        "payload": ["rocket", "helmet"],
        "meta": { "requestId": "ufAiECmDVgUcAAea__sLu", "requestStatus": "fulfilled" }
      },
      "changes": [
        { "path": "Shop.cart.products[0]", "after": "rocket" },
        { "path": "Shop.cart.products[1]", "after": "helmet" },
        { "path": "Shop.cart.loading", "before": true, "after": false }
      ]
    }
  ],
  "cursor": "10546892755-10546892754006",
  "timedOut": false
}
```

When the wait times out and the filters left events out, the result says so (`"1 events arrived after the cursor that the filters left out: the app did act"`): the agent widens its filters instead of concluding that nothing happened.

**Find a value without reading everything.** `find_in_state` searches every label at once, by a part of a key or value or by a regular expression:

```json
{
  "cursor": "59433540845-59433540844019",
  "matches": [{ "path": "Shop.cart.customer.email", "on": "value", "value": "ada@example.com" }]
}
```

**Every result fits.** Long lists, wide objects and long strings are cut, and every cut says how much was left out. A whole result has a budget (`maxChars`, 24000 characters by default): one too large is shown less deep and says the depth it used, and a whole state too large comes back as an outline of its labels, from which the agent asks for one part with `path`, or several with `paths`.

### What an event can tell you {#reading-events}

| The event has | It means |
| :-- | :-- |
| `origin` | Who made the write: an `origin()`, the labelled reaction that wrote, a library's own (`sync`, `persist` in Legend-State 3) |
| `triggeredBy` | What woke a reaction: the paths it had read that changed. `[]` is its first run |
| `action` | What the library says caused it: a Redux action, a reducer pod's action, a request's status, a broadcast's payload. Lists show three levels of it |
| `inserted`, `removed`, `reordered` | A list whose items moved, compared item by item: one item added at the front is one change, `Todos[0]` with `"inserted": true`, not a change at every position |
| `error` | Something threw: a Redux reducer, a MobX reaction, or an error nothing caught, reported by `reportErrors()` (`error/uncaught`). It changed no state. `status` counts these and names the latest |
| `changedInPlace` | A store's state was mutated in place: same object, other content. Its subscribers were not told, which is why the screen did not move |
| `ended` | The label's report stopped (a component unmounted, a store was disconnected). It leaves the state, and comes back when it is reported again |

`status` also says when two stores report under one label (they overwrite each other), and when one keeps being reported with the same content: a value made anew on every render. Those repeats are counted, not stored as events, so they never crowd out the events that matter.

### Start and stop {#start-and-stop}

Two more tools turn the server's listening off and on. They change nothing in your app.

| Tool | The agent asks | What happens |
| :-- | :-- | :-- |
| `stop_server` | Stop collecting, and free the port | The server stops listening, so no app can report. What it already received is kept and can still be read |
| `start_server` | Listen again | The server listens on the port it had, or on `port` when one is given |

`status` says which of the two it is: `running: true` with the address apps report to, or `running: false`.

- **The client stays connected.** "Running" means listening for an app. A server that a client started keeps answering that client on its standard input and output while it is stopped, which is how it can be asked to start again.
- **Another port.** `start_server` with `port` moves the server there. Give the app the same port: `enable({ mcp: { port } })`. If another program holds the port, the server stays where it was and says so.
- **Without standard input and output.** A server started with `--no-stdio` is reached only through its port. `stop_server` ends it for good, because nothing could reach it to start it again.

## When the state does not change {#broadcast}

"If no event followed the click, the click did not reach the reported state." That reading breaks
when the click was never meant to change state: a checkout that hands over to a payment page, a
search sent to the server, a payment that was refused. Have the app say so with `broadcast()`:

```ts
import { origin } from 'rocket-state';
import { broadcast } from 'rocket-state/devtools';

interface Cart {
  id: string;
  items: Array<{ id: number; qty: number }>;
  total: number;
}

export function startCheckout({ id, items, total }: Cart) {
  broadcast(
    'checkout started',
    { cartId: id, items, total },
    origin('CheckoutButton'),
  );
}
```

The agent clicks, waits, and finds among the events an event of its own kind, with the payload as `action`:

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

- **The list shows the payload three levels deep.** Deeper levels are summed up
  (`"{object with 1 keys}"`), and `get_event` with the event's `id` returns it whole.
- **It changes nothing `get_state` returns.** A broadcast has an `origin` and an `action`, never
  `changed` or `triggeredBy`.
- **The agent can wait for it.** `wait_for_event` with `source: "broadcast"` returns at the next
  one; `match` also finds it by its name or its origin. `only` and `except` take its name whole.
- **It is named where it was made**, as a write is: inside a labelled satellite its origin is
  `satellite/<label>`, inside `launchPods(work, origin('Checkout'))` it is `Checkout`.

The rules, the same for Redux DevTools: [`broadcast()`](/learn/practice/devtools#broadcast).

## On a server {#server}

The bridge needs no browser. A Node process (an API, a worker, the server side of Next.js or
Remix) reports the same way, and the agent reads its state with the same tools:

```ts
import { pod, origin } from 'rocket-state';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ name: 'API', mcp: {} });
}

const orders$ = pod({ open: 0 }, { identify: 'Orders' });

orders$.open.set(3, origin('POST /orders'));
// The agent sees: pod/Orders, origin "POST /orders", and every reaction it woke
```

- **One server shows one app.** A second app that reports to the same port takes the server over,
  and what the first one sent is forgotten. To watch a browser and the server behind it together,
  run two servers and give each app its own port:
  `npx rocket-state mcp --port 7718` and `enable({ mcp: { port: 7718 } })`.
- **A process that ends right after a write may not have sent it.** Reports leave just after the
  write, not during it. A script that exits at once should wait a moment first.
- **On a server, pods you create in a module are shared by every request.** See
  [Server rendering and Next.js](/learn/react/server-rendering).

## Good to know

- **A pod appears after its first write; a store as it is connected.** The bridge learns of a pod when it first reports, and the first report of a label shows the whole label as changed. To see a clean before and after, act twice.
- **A computed pod nobody reads is not recomputed.** Its entry shows the value it last worked out. No `computedPod/...` event after a change it depends on means nothing is reading it.
- **Every report carries the label's whole value.** A pod holding ten thousand rows sends ten thousand rows per write. Keep such labels out with `except` while you do not need them; what the agent is shown is cut to size either way.
- **Values JSON has no form for** arrive tagged, `{ "__type": "Map", "value": [...] }`: a `Map`, `Set`, `Date`, `BigInt`, `Error`, function, a promise (with its status where React's `use()` wrote one), a `File` or `Blob` (its name, size and type), a `URLSearchParams` (its text), a React element (`<li key="3" />`, never its props), a DOM node (`DIV#cart-badge`) and a value that contains itself. A `FormData` arrives as its fields. An object of your own that has a `__type` field arrives as `{ "__type": "Object", "value": [its __type, its other fields] }`, so it is never taken for one of these. [Every tag](/reference/mcp#mcp).
- **An entry of a `Map` is written as code reads it**: `Users.get("u1").name`, `Scores.get(42)`, `Users.size`, `Users.has("u1")`. `get_state` takes that path back, and `get_event` shows a change of one entry at that path.
- **A key code cannot write after a dot** is written in brackets in a path: `Rollout["eu.west"]`, never `Rollout.eu.west`, which would be another field. So is a label with a dot or a bracket in it: the pod labelled `Catalog.preview` is `["Catalog.preview"]` in a path, and `Catalog.preview` is the field `preview` of the label `Catalog`.
- **A value that cannot be read at all** (a getter that throws, a `Proxy` that was revoked, a finished Immer draft kept by mistake) arrives as `{ "__type": "Unserializable" }`. Every other report goes on as before.
- **A pod that holds `undefined`** arrives as `{ "__type": "Undefined" }`, so it is told from one that holds `null`. Inside an object or a list JSON's own rule applies: a field that holds `undefined` is left out, and an item is `null`.
- **The app never waits for the server.** A report that finds no server is counted and dropped, and nothing in the app fails. When the server is back, the next report brings the whole state, and `status` says how many events never arrived. A browser prints a line for every request that fails, so after one the app waits a second or two and sends what was reported meanwhile as one request.
- **A script that ends with `process.exit()`** right after a write ends before the report has left: reports leave at the end of the turn they were made in. Let the script end by itself, or wait a moment first.
- **`status` cannot tell an idle app from a closed one.** It hears from the app only when the app reports, and says how long ago that was once it has been a while.
- **Long lists of names are cut.** A reaction woken by a thousand pods names twenty of them and says how many more there were; `get_event` names two hundred.
- **Every tool that looks at state only reads.** An agent can inspect your app as much as it likes and can never change it; it changes state the way a user does, through the app.
- **It is a development tool.** Behind a build-time check the code is [not in a production build at all](/learn/practice/devtools#production).

**Apps with the server wired in:** [React, Node, Next.js and React Native recipes](/recipes/apps).

<p class="next">Next <a href="/learn/practice/adapters">Keep your state library, get the MCP server</a></p>
