---
title: What a Zustand store never sends, and what reporting costs
description: How secrets in a Zustand store and the names of its writes are redacted before they leave the app, what else keeps a value in, and what the reporter costs with no session, with a session, and in a production build.
---

# What never leaves, and what it costs

<p class="lede">Tokens and passwords are redacted in your app, before anything is sent, in the state and in every write's action. Your store's functions are sent as their names and never called. With no session on, the reporter sends nothing; in a production build, it is not there at all.</p>

## Secrets stay in the app {#redaction}

The value under a key that names a secret is written `{ "__type": "Redacted" }` as the state is written down, in the app. The server never holds it, so no tool can return it. A sign-in that puts a token in the store:

<HubResult tool="wait_for_event" call='detail: "changes"' open="events.0" result='{"events":[{"id":37254861337002,"msSinceSessionStart":44,"type":"zustand/Session","action":{"type":"session/signedIn"},"changes":[{"path":"Session.user","before":null,"after":"ada"}]}],"cursor":"37254861338-37254861337002","timedOut":false}'>
<template #changes>Only the user. The token is redacted before and after, and two redacted values are the same, so the agent is not even told that it changed.</template>
</HubResult>

And `get_state` of `Session` afterwards:

```json
{
  "cursor": "38596079744-38596079743002",
  "path": "Session",
  "state": {
    "user": "ada",
    "accessToken": { "__type": "Redacted" },
    "signIn": { "__type": "Function", "value": "signIn" }
  }
}
```

- **The default list**, `defaultRedactedKeys`: `password`, `passwd`, `pwd`, `secret`, `credential`, `authorization`, `api_key`, `private_key`, `jwt`, `card_number`, `cvc`, `cvv`, any key that ends in `token`, and cookies. A key matches in any case, and `_` or `-` in a name matches either or none: `api_key` takes `apiKey` and `x-api-key`.
- **It covers everything the reporter sends**: the state, the action of a write given as an object, and the whole state sent again after a lost request.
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
| A field of the store | Name it so the list takes it (`sessionToken`), or add its key to `redact` |
| A whole store | The session's `except: ['Session']`, by its label |
| A value inside a string | Keep it out of the store, or out of the session: a store that holds it reports it |
| Your store's functions | Nothing to do: each is sent as its name, never its code, and never called |

The Redux DevTools extension is not told anything by the reporter, so nothing here changes what `devtools` shows there.

## What it costs {#cost}

| When | What the reporter does |
| :-- | :-- |
| **A production build**, with the reporter behind a `NODE_ENV` check ([Out of your production build](/libraries/zustand/setup#production)) | Nothing: the build carries none of the package |
| **A production build**, with the reporter left in | It ships, at most <HubSize entry="rocket-state/adapters/zustand" /> gzipped, and runs as with no session: it never starts one |
| **Development, no session on** | One listener of the store, and in every write one more call and one small object, to note the write's name. It reads nothing of the state, writes nothing down and sends nothing |
| **Development, a session on** | Each change is one report: the state is written down as JSON, with the write's name and origin, and the reports of one turn leave as one request to the server, in the background |

In development, the entry is at most <HubSize entry="rocket-state/adapters/zustand" />, and `rocket-state/adapters`, the session's switch with its sender, at most <HubSize entry="rocket-state/adapters" />, gzipped: the limits `pnpm size` holds them to. Neither loads anything of Rocket State's engine.

**A large state costs at every change**, while a session is on: writing ten thousand rows down at each keystroke is felt. Split what the agent does not need into a store of its own and leave it out with the session's `except`, or report only the store you work on.

**Nothing is thrown into your store.** A state that cannot be written down is sent as a tag; a server that is not running means the reports are dropped, and the next request that arrives carries the whole state. Every write reaches the store as it was given, and returns what it returned.

## Plain facts {#limits}

What the reporter does not do, so that nothing surprises you:

- **It guesses no name.** A write given none has no action. [Writes, names and state](/libraries/zustand/what-the-agent-reads#names).
- **It names no file, no component and no stack.** The name of a write, and an origin where the store can say one, are what the agent goes by.
- **It reports no error**: a Zustand store has no failed write, and what your own code throws reaches your app as before. [`reportErrors()`](/agent/errors#reporterrors) reports what nothing catches.
- **A write that changes the state in place, and returns it, is not seen** until the next write that makes a new object: Zustand tells no listener of it. [A write that changed nothing](/libraries/zustand/what-the-agent-reads#nothing-changed).
- **A hydration that failed sends nothing**, and neither does `persist`. [Broadcast it](/libraries/zustand/persist-and-reset#failed).
- **`reportZustandStore()` names no action, and times a hydration from outside the store.** [The reference](/libraries/zustand/reference#reportzustandstore).
- **The server keeps the latest hundred events** (`lru`), and always the latest state of every label. The agent reads what happened since its cursor, so a session is read as it goes.
- **One server shows one app**, and one session per program: a browser and a Node server behind it are two programs, on [two servers](/agent/session#server).

<p class="next">Next <a href="/libraries/zustand/worked-session">A sign-out, found step by step</a></p>
