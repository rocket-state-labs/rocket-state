---
title: What a Valtio proxy never sends, and what reporting costs
description: How secrets in a Valtio proxy are redacted before they leave the app, what else keeps a value in, and what the adapter costs with no session, with a session, and in a production build.
---

# What never leaves, and what it costs

<p class="lede">Tokens and passwords are redacted in your app, before anything is sent. With no session on, the adapter takes no snapshot and runs none of your code; in a production build, it is not there at all.</p>

## Secrets stay in the app {#redaction}

The value under a key that names a secret is written `{ "__type": "Redacted" }` as the state is written down, in the app. The server never holds it, so no tool can return it. A sign-in that puts a token in the proxy:

```ts
import { proxy } from 'valtio';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';

export const session = proxy({
  user: null as string | null,
  accessToken: null as string | null,
  maxTokens: 4,
});

reportValtioProxy(session, { identify: 'Session' });

export function signIn(user: string, accessToken: string) {
  session.user = user;
  session.accessToken = accessToken;
}
```

<HubResult tool="wait_for_event" call='detail: "changes"' open="events.0" result='{"events":[{"id":33464961491002,"msSinceSessionStart":1,"type":"valtio/Session","changes":[{"path":"Session.user","before":null,"after":"ada"}]}],"cursor":"33464961492-33464961491002","timedOut":false}'>
<template #changes>The user, and not the token: it is redacted before and after, and two redacted values are the same, so the agent is not even told that it changed.</template>
</HubResult>

And `get_state` of `Session` afterwards, where `maxTokens` is ordinary state and stays as it is:

```json
{
  "cursor": "33464961492-33464961491002",
  "path": "Session",
  "state": { "user": "ada", "accessToken": { "__type": "Redacted" }, "maxTokens": 4 }
}
```

- **The default list**, `defaultRedactedKeys`: `password`, `passwd`, `pwd`, `secret`, `credential`, `authorization`, `api_key`, `private_key`, `jwt`, `card_number`, `cvc`, `cvv`, any key that ends in `token`, and cookies. A key matches in any case, and `_` or `-` in a name matches either or none: `api_key` takes `apiKey` and `x-api-key`.
- **It covers everything the adapter sends**: the snapshot, what `select` returns, what a promise settled to, a `ref()`'s content, and the whole state sent again after a lost request.
- **Your own list** replaces the default, or adds to it:

```ts
import { defaultRedactedKeys, rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply', redact: [...defaultRedactedKeys, 'iban', /^card/] });
}
```

**It is a guard by the name of a key.** A secret under another name, or inside a string (a URL with a key in it, a request's body), is sent as it is. A value passed on its own has no key at all: [a secret with no key of its own](/agent/redaction#no-key). For those:

| To keep out | Use |
| :-- | :-- |
| A part of the proxy | [`select`](/libraries/valtio/options#leave-out): `({ billing, ...rest }) => rest` |
| A whole proxy | The session's `except: ['Billing']`, by its label |
| A promise's rejection | Nothing to do: an `Error` is sent as its name and message, never its stack |

Valtio's own `devtools()` is not told of anything the adapter reports, and the adapter sends nothing to the Redux DevTools extension: what each shows is its own.

## What it costs {#cost}

| When | What the adapter does |
| :-- | :-- |
| **A production build**, with the report behind a `NODE_ENV` check ([Out of your production build](/libraries/valtio/setup#production)) | Nothing: the build carries none of the package |
| **A production build**, with the report left in | It ships, at most <HubSize entry="rocket-state/adapters/valtio" /> gzipped, and runs as with no session: it never starts one |
| **Development, no session on** | It is one more subscriber of the proxy. After a turn of changes it finds no session on, and stops there: no snapshot, no copy, no `select`, nothing sent, no promise waited on |
| **Development, a session on** | After each turn that changed the proxy, one snapshot, made into plain data and written down as JSON; the reports of the turn leave as one request to the server, in the background. Each promise reported is waited on once |

In development, the entry is at most <HubSize entry="rocket-state/adapters/valtio" />, and `rocket-state/adapters`, the session's switch with its sender, at most <HubSize entry="rocket-state/adapters" />, gzipped: the limits `pnpm size` holds them to. Neither loads anything of Rocket State's engine, and the adapter loads `valtio/vanilla`, not `valtio`: no React.

**A large state costs at every turn**, while a session is on: writing ten thousand rows down at each keystroke is felt. Leave what the agent does not need out with [`select`](/libraries/valtio/options#select), or report only the proxy you work on.

**Nothing is thrown into your app.** A `select` or a getter that throws costs one report; a value that cannot be written down is sent as a tag; a server that is not running means the reports are dropped, and the next request that arrives carries the whole state.

## Plain facts {#limits}

What the adapter does not do, so that nothing surprises you:

- **It names no action and no origin.** Valtio does not say which code made a write, and the adapter does not guess. [`broadcast()`](/libraries/valtio/what-the-agent-reads#no-action) says what your code meant.
- **A change inside a `ref()`, or inside a `Map`, a `Set` or a `Date` of the language, is reported with the next change Valtio announces**, not when it is made. [Getters, refs, Maps and Sets](/libraries/valtio/values#ref).
- **After a getter threw in Valtio's `snapshot()`, a snapshot can miss fields.** Valtio keeps what it copied before the getter threw, and until the next write every later `snapshot()` of the state, the adapter's and `useSnapshot()`'s included, returns that copy: without the getter and without every field after it. Write a getter that returns a value for every state (`undefined` or `0` for no items) rather than one that throws. [A getter that throws](/libraries/valtio/values#getters).
- **A getter of a class is not reported** unless `select` reads it. [A class getter](/libraries/valtio/options#class-getters).
- **A report of a nested proxy hears nothing once it is replaced.** [Report the proxy `proxy()` made](/libraries/valtio/proxies#report-the-root).
- **It does not number labels.** Two proxies under one label overwrite each other: give each instance of a component its own. [In a component](/libraries/valtio/proxies#in-a-component).
- **The server keeps the latest hundred events** (`lru`), and always the latest state of every label. The agent reads what happened since its cursor, so a session is read as it goes.
- **One server shows one app**, and one session per program: a browser and a Node server behind it are two programs, on [two servers](/agent/session#server).

<p class="next">Next <a href="/libraries/valtio/worked-session">A write Valtio never saw, found step by step</a></p>
