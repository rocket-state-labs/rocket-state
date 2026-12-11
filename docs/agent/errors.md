---
title: Tell the agent what threw
description: reportErrors() and reportRootErrors() turn uncaught errors, unhandled rejections and what React catches into events, so an agent that cannot read the console learns that something threw, and what.
---

# Tell the agent what threw

<p class="lede">An agent that drives your app in a simulator, or in a browser whose console it does not read, sees a screen that did not change. Two lines turn what threw into events it reads: what nothing caught, what React caught, and what a store's action threw.</p>

<AgentFlow flow="errors" />

## `reportErrors()` {#reporterrors}

```tsx
import React from 'react';
import { createRoot } from 'react-dom/client';
import { reportErrors, rocketStateMcp } from 'rocket-state/adapters';
import { reportRootErrors } from 'rocket-state/adapters/react';

declare function App(): React.ReactElement;

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable();
  reportErrors();
}

const container = document.getElementById('root')!;
createRoot(container, { ...reportRootErrors() }).render(<App />);
```

`reportErrors()` reports what the app throws and nothing catches, and promises rejected with no handler. Each is an event of its own, with `error` and the action `{ message, name, source }`:

```json
{
  "id": 32666151283046,
  "msSinceSessionStart": 308,
  "type": "error/uncaught",
  "action": { "message": "Cannot read properties of null (reading 'price')", "name": "TypeError" },
  "error": "TypeError: Cannot read properties of null (reading 'price')"
}
```

| Option | Default | What it does |
| :-- | :-- | :-- |
| `uncaught` | `true` | Report what was thrown and caught by nothing |
| `unhandledRejections` | `true` | Report promises rejected with no handler |

| Where it runs | What it listens to |
| :-- | :-- |
| A browser, a worker, Deno | The global `error` and `unhandledrejection` events; `source` is `app.js:12` where the event says |
| React Native | The global handler of `ErrorUtils`, which it hands every error on to: the red screen in development is as it was |
| Node | `uncaughtExceptionMonitor`, which observes and does not handle |

- **It observes and never handles.** It never calls `preventDefault()`, and the browser, React Native and Node do what they did without it.
- **It touches no global until it is called**, and the function it returns takes away everything it added.
- An app with pods calls it too, beside `enable({ mcp })`: it reports to whichever session is on.

## `reportRootErrors()` {#reportrooterrors}

From React 19 an error a boundary caught, and one React recovered from, is no longer thrown again: without this, only the console knows. `reportRootErrors()` returns the three error callbacks of a root, and each reports an event of its own with the components the error was thrown in, nearest first:

```json
{
  "id": 55101763446051,
  "msSinceSessionStart": 638,
  "type": "error/react caught",
  "action": {
    "message": "Cannot read properties of undefined (reading 'name')",
    "name": "TypeError",
    "components": ["Profile", "Boundary", "App"]
  },
  "error": "TypeError: Cannot read properties of undefined (reading 'name')"
}
```

- **The console reads as it did.** Each callback does what React does by default after it reports, or calls the handler you hand it: `reportRootErrors({ onCaughtError: logToService })`.
- It reports only while a session is on, and never throws.

## Every error event {#error-events}

| Event | Reported by | What it is |
| :-- | :-- | :-- |
| `error/uncaught` | `reportErrors()` | What nothing caught: in a browser, a worker, Deno, React Native and Node |
| `error/unhandled rejection` | `reportErrors()` | A promise rejected with no handler |
| `error/react caught`, `error/react uncaught`, `error/react recoverable` | `reportRootErrors()` | What a boundary caught, what nothing caught, and what React recovered from (a hydration mismatch) |
| `error/mobx reaction` | [The MobX adapter](/libraries/mobx/) | A reaction that threw, which MobX only prints |
| `redux/<label>` with `error` | [The Redux adapter](/libraries/redux/) | A reducer that threw, with the action that failed |

- **None of them changes state.** The store's state is the one before the action that failed.
- **`status` counts them** (`errorEvents`) and names the newest (`latestError`). `wait_for_event` with `error: true` waits for the next one, and `except: { "error": true }` leaves them out.
- **Never the stack, nor the error object**, which may hold a request's headers: its name and its message, cut at 500 characters.
- **`only` and `except`** of the session take the kind: `except: ['unhandled rejection']`.

<p class="next">Next <a href="/agent/broadcast">Events of your own</a></p>
