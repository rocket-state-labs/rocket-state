---
title: What a Legend-State observable never sends, and what reporting costs
description: How secrets in an observable are redacted before they leave the app, how to keep a part of it out, and what the adapter costs with no session, with a session, and in a production build.
---

# What never leaves, and what it costs

<p class="lede">Tokens and passwords are redacted in your app, before anything is sent, in every observable and its sync state. With no session on, the adapter reads nothing and sends nothing; in a production build, it is not there at all.</p>

## Secrets stay in the app {#redaction}

The value under a key that names a secret is written `{ "__type": "Redacted" }` as the observable is written down, in the app. The server never holds it, so no tool can return it. A sign-in that sets a user and a token in one `batch()`:

<HubResult tool="wait_for_event" call='detail: "changes"' open="events.0" result='{"events":[{"id":14156791811028,"msSinceSessionStart":744,"type":"legend/Session","changes":[{"path":"Session.user","before":null,"after":"ada"}]}],"cursor":"14156791812-14156791811028","timedOut":false}'>
<template #changes>Only the user. The token is redacted before and after, and two redacted values are the same, so the agent is not even told that it changed.</template>
</HubResult>

And `get_state` of `Session` afterwards:

```json
{
  "cursor": "14156791812-14156791811028",
  "path": "Session",
  "state": { "user": "ada", "accessToken": { "__type": "Redacted" } }
}
```

- **The default list**, `defaultRedactedKeys`: `password`, `passwd`, `pwd`, `secret`, `credential`, `authorization`, `api_key`, `private_key`, `jwt`, `card_number`, `cvc`, `cvv`, any key that ends in `token`, and cookies. A key matches in any case, and `_` or `-` in a name matches either or none: `api_key` takes `apiKey` and `x-api-key`.
- **It covers everything the adapter sends**: the observable at every change, its sync state, and the entries of `pendingChanges`, whose values are written down the same way.
- **Your own list** replaces the default, or adds to it:

```ts
import { defaultRedactedKeys, rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Tasks', redact: [...defaultRedactedKeys, 'iban', /^card/] });
}
```

**It is a guard by the name of a key.** A secret under another name, or inside a string (a URL with a key in it), is sent as it is. A value passed on its own has no key at all: [a secret with no key of its own](/agent/redaction#no-key). For those:

| To keep out | Use |
| :-- | :-- |
| A part of an observable | Report the parts you want instead: a child, `reportLegendObservable(shop$.cart, ...)`, or a `computed()` that leaves the rest out |
| A whole observable | Do not report it, or the session's `except: ['Billing']`, by its label |
| A key by its name | The session's `redact`, above |
| An error's details | Nothing to do: an error is sent as its name and message, never its stack or the error object |

How redaction works for every library, and who can reach the server: [What never leaves the page](/agent/redaction).

## What it costs {#cost}

| When | What the adapter does |
| :-- | :-- |
| **A production build**, with the reports behind a `NODE_ENV` check ([Out of your production build](/libraries/legend-state/setup#production)) | Nothing: the build carries none of the package |
| **A production build**, with the reports left in | It ships, at most <HubSize entry="rocket-state/adapters/legend-state" /> gzipped, and runs as with no session: it never starts one |
| **Development, no session on** | One `onChange` listener on each observable (and on its sync state), which Legend-State calls once per change or batch. It takes the label and returns: it reads nothing, writes nothing down, sets no timer and sends nothing |
| **Development, a session on** | Each change is one report: the observable is read with `peek()` and written down as JSON, and the reports of one turn leave as one request to the server, in the background. With `syncState`, one timer a task after the changes of a task, which reads the pending list and compares it, as JSON, with the one last sent |

In development, the entry is at most <HubSize entry="rocket-state/adapters/legend-state" />, and `rocket-state/adapters`, the session's switch with its sender, at most <HubSize entry="rocket-state/adapters" />, gzipped: the limits `pnpm size` holds them to. Neither loads anything of Rocket State's engine.

**Listening is what Legend-State charges for being watched.** A lazy observable (a `computed()`, and in version 3 one made of a function, `linked()` or `synced()`) runs or starts loading as it is connected, with or without a session, and stays active until the report ends. [Lazy observables](/libraries/legend-state/what-the-agent-reads#lazy).

**A large observable costs at every change**, while a session is on: writing ten thousand rows down at each keystroke is felt. Report the part the agent needs, a child or a computed, rather than the root.

**Nothing is thrown into your app.** An observable that cannot be read at some moment is not reported at that moment; a pending list that cannot be read is not reported then; a value that cannot be written down is sent as a tag; a server that is not running means the reports are dropped, and the next request that arrives carries every label's value.

## Plain facts {#limits}

What the adapter does not do, so that nothing surprises you:

- **It names no action.** Legend-State changes a value by writing it, and names no action; the adapter adds none.
- **An origin only where Legend-State gives one**: in version 3 by itself, in 1.10.0 to 2.x with `loadingState`, and never before 1.10.0. `sync` in version 3 covers every change of the sync layer (a load, a save's answer, a revert, a `reset()`) without telling them apart. [Where a change came from](/libraries/legend-state/origins).
- **A write that changes nothing is not an event**: Legend-State tells no listener of it.
- **The pending list is Legend-State's list of changes queued for the server**, which is not always the list of changes not yet saved. [What it is, in each version](/libraries/legend-state/sync-state#what-it-is).
- **The flags are reported as Legend-State sets them**, and versions 1 and 2 change none as a save starts or ends.
- **In versions 1 and 2, an observable placed inside another** is not shown while it is there: report it under a label of its own. [An observable placed inside another](/libraries/legend-state/what-the-agent-reads#nested-observables).
- **A function inside a version 3 observable** is reported as a function until something reads it.
- **The server keeps the latest hundred events** (`lru`), and always the latest value of every label. The agent reads what happened since its cursor, so a session is read as it goes.
- **One server shows one app**, and one session per program: a browser and a Node server behind it are two programs, on [two servers](/agent/session#server).

<p class="next">Next <a href="/libraries/legend-state/worked-session">A lost write, found step by step</a></p>
