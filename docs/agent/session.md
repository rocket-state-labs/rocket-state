---
title: Turn a session on
description: One switch per program turns reporting on - rocketStateMcp.enable() in an app with no pods, enable({ mcp }) in one with pods - with its options, every library's stores in one session, and where it goes in an app.
---

# Turn a session on

<p class="lede">One line in your app, in development, and everything you labelled reports to the server: every store an adapter connects, every pod, every error and event you send. One session per program, whichever library holds the state.</p>

<AgentFlow flow="session" />

## Which switch {#which-switch}

| Your app | Turns the session on with |
| :-- | :-- |
| Keeps all its state in other libraries | [`rocketStateMcp.enable()`](#rocketstatemcp), from `rocket-state/adapters` |
| Has pods, alone or beside other libraries | [`rocketStateReduxDevTools.enable({ mcp })`](#mcp-option), from `rocket-state/devtools` |

Either one starts the session every adapter reports to. An adapter never asks which.

## `rocketStateMcp` {#rocketstatemcp}

```ts
import { rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}
```

The switch of an app that keeps its state in Redux, Zustand, MobX, XState, TanStack Query or any other library. It loads the sender and nothing more: no pod, no satellite, no tracking. Your state stays where it is.

| Method | What it does |
| :-- | :-- |
| `enable(options?)` | Starts the session, and tells it what every store connected so far holds |
| `disable()` | Ends the session it started |
| `isEnabled()` | `true` while a session is on, whichever switch started it |

- **Connect your stores before or after**, in any order. A store connected before the session starts is reported as it starts, so the server shows it before anything changes.
- **Called while a session is on**, `enable()` joins that session and its options are not used. The session ends when whoever started it ends it.

## The options {#mcp-option}

`rocketStateMcp.enable()` and the bridge's `enable({ mcp })` take the same options:

```ts
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

rocketStateReduxDevTools.enable({
  name: 'Checkout app',
  mcp: { port: 7717, lru: 50, only: ['Cart', 'AddButton'] },
});
```

| Option | Default | What it does |
| :-- | :-- | :-- |
| `name` | `'Rocket State'` | What `status` shows for the app. For the bridge, `name` sits beside `mcp` |
| `port` | `7717` | The port `npx rocket-state mcp` listens on |
| `host` | `'127.0.0.1'` | The machine that server runs on, as the app reaches it. A phone needs your computer's address here |
| `lru` | `100` | How many events the server keeps. Beyond that the oldest is dropped; the current value of every label is always kept |
| `only` | none | Send only what carries one of these labels, `broadcast()` names or origin names |
| `except` | none | Send everything but what carries one of these |
| `redact` | `defaultRedactedKeys` | The keys whose values never leave the app: [What never leaves the page](/agent/redaction#redact) |

- **Every option is optional.** `enable({ mcp: {} })` and `rocketStateMcp.enable()` are enough.
- **`only` and `except` exclude each other.** TypeScript rejects both together, and at run time `enable()` throws `Rocket State: mcp takes "only" or "except", not both`.
- **The filters apply in the app**, so the values of what they leave out never leave the page. The labels you name are part of the session, and `status` lists them (`notReporting`, `onlyReporting`). A reaction woken by a pod that is left out lists it as `(not reported)`.
- **A name is matched whole.** `except: ['Catalog']` leaves out the label `Catalog`, with every path inside it, and still sends a pod labelled `Catalog.preview`.
- **Each `enable()` that starts a session starts a new one**, and so does a page reload (an `enable()` of `rocketStateMcp` called while a session is on joins it, as above). The server is told at once, before anything is reported, and forgets the session before it.

## Several libraries at once {#several-libraries}

An app that grew up with more than one library connects each store under a label of its own. They all report to the one session:

```ts
import { atom, getDefaultStore } from 'jotai';
import { create } from 'zustand';
import { createActor, createMachine } from 'xstate';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';
import { xstateInspector } from 'rocket-state/adapters/xstate';
import { zustandReporter } from 'rocket-state/adapters/zustand';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}

export const useUi = create<{ cartOpen: boolean }>()(
  zustandReporter({ identify: 'Ui' })(() => ({ cartOpen: false })),
);

export const themeAtom = atom<'light' | 'dark'>('dark');
reportJotaiAtoms(getDefaultStore(), { Theme: themeAtom });

const checkoutMachine = createMachine({
  id: 'checkout',
  initial: 'browsing',
  states: { browsing: { on: { CHECKOUT: 'paying' } }, paying: {} },
});
export const checkout = createActor(checkoutMachine, {
  inspect: xstateInspector({ identify: 'Checkout' }),
}).start();
```

`get_state` then returns every store by its label, whichever library holds it:

```json
{
  "cursor": "55101763453-55101763446066",
  "state": {
    "Ui": { "cartOpen": false },
    "Theme": "dark",
    "Checkout": {
      "value": "browsing",
      "status": "active",
      "handles": ["CHECKOUT"],
      "context": {}
    }
  }
}
```

One click that touches two stores lists both, in the order they changed:

<div class="rs-visual vp-raw rs-bay">
<AdapterScene />
</div>

- **Give every store a label of its own.** The server keeps one value per label: of two stores under one label it shows the one that changed last, and `status` and a warning in development say so.
- **Every library's own call** is on its pages: [find your library](/libraries/).

## Alongside pods {#alongside-pods}

An app that has pods as well, or is moving to them one screen at a time, turns the session on with the bridge it uses for Redux DevTools. The adapters report into that session:

```ts
import { pod } from 'rocket-state';
import { create } from 'zustand';
import { reportZustandStore } from 'rocket-state/adapters/zustand';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

export const useUi = create(() => ({ cartOpen: false }));
export const user$ = pod({ name: 'Ada' }, { identify: 'User' });

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ mcp: {} });
  reportZustandStore(useUi, { identify: 'Ui' });
}
```

- **One session per program.** The bridge starts it; leave `rocketStateMcp` out. Called while a session is on, `rocketStateMcp.enable()` joins it and changes nothing.
- **The agent sees `pod/User` and `zustand/Ui` side by side**, with the same tools.
- **The Redux DevTools extension shows your pods**, as before. The stores go to the MCP server.
- **A pod is reported at its first write, a store as it is connected.** A store connected to a session that is on is state the server can show at once.
- What a pod reports, and how to name the code that made a write: [Debug with Redux DevTools](/learn/practice/devtools#identify) and [Name where a change came from](/learn/practice/origin).

## Where it goes in an app {#where-it-lives}

| The store is made | Connect it |
| :-- | :-- |
| Once, in a module (most Redux, Zustand, MobX, Valtio and XState Store stores, a `QueryClient` made at module level) | Beside it, at module level, behind the development check |
| In a component or a provider (`useState(() => new QueryClient())`, a Jotai `<Provider>`, `useActorRef()`) | From an effect in a component under it: the effect's cleanup ends the report |
| Per request, on a server (`makeStore()`, a `QueryClient` on the server's branch of Next.js) | Not there: report the browser's store. Each request's store would take the label and stay subscribed |
| In a test | Nothing to do: with no session on, nothing is sent or written down |

```tsx
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { reportQueryClient } from 'rocket-state/adapters/tanstack-query';

export function ReportQueries() {
  const client = useQueryClient();
  useEffect(() => reportQueryClient(client, { identify: 'Queries' }), [client]);
  return null;
}
```

- **Never in a `useState` initializer.** React's StrictMode makes the store twice and keeps one: report from an effect, as above.
- **A store made again** (hot reload, StrictMode) takes its label, and the server shows the one that changed last. A warning in development says so, once per label.
- **Ending a report ends its label.** The server lists an event with `"ended": true`, `get_state` no longer shows it, and `status` marks it. A new report under the label brings it back.

## On a server, on a phone {#server}

The session needs no browser. A Node process (an API, a worker, the server side of Next.js) reports the same way, and so does a React Native app:

```ts
import { pod, origin } from 'rocket-state';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ name: 'API', mcp: { port: 7718 } });
}

const orders$ = pod({ open: 0 }, { identify: 'Orders' });

orders$.open.set(3, origin('POST /orders'));
// The agent sees: pod/Orders, origin "POST /orders", and every reaction it woke
```

Where the server is, seen from an app on a device:

| The app runs on | `host` | Start the server with |
| :-- | :-- | :-- |
| The iOS Simulator | `127.0.0.1` (the default): it shares your computer's network | `npx rocket-state mcp` |
| The Android emulator | `10.0.2.2`, the emulator's name for your computer | `npx rocket-state mcp` |
| A phone on your Wi-Fi | Your computer's address on that network | `npx rocket-state mcp --host 0.0.0.0` |

- **One server shows one app.** A second app that reports to the same port takes the server over, and what the first one sent is forgotten. To watch a browser and the server behind it together, run two servers, `npx rocket-state mcp --port 7718` for the second, and give each app its own port.
- **A process that ends right after a write** may end before the report has left: reports leave at the end of the turn they were made in. Let a script end by itself, or wait a moment first.
- **The app never waits for the server.** A report that finds no server is dropped and nothing in the app fails. When the server is back, the next report brings the whole state, and `status` says how many events never arrived.

<p class="next">Next <a href="/agent/loop">The loop and the tools</a></p>
