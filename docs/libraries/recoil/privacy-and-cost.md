---
title: What Recoil's reporter never sends, and what reporting costs
description: How secrets in an atom or a selector are redacted before they leave the app, what else keeps a value in, and what the reporter costs with no session, with a session, and in a production build.
---

# What never leaves, and what it costs

<p class="lede">Tokens and passwords are redacted in your app, before anything is sent, in every atom and every selector. Behind a development check, a production build carries none of the reporter.</p>

## Secrets stay in the app {#redaction}

The value under a key that names a secret is written `{ "__type": "Redacted" }` as an atom's value is written down, in the app. The server never holds it, so no tool can return it. A sign-in that puts a token in an atom:

<HubResult tool="wait_for_event" call='detail: "changes"' open="events.0" result='{"events":[{"id":25949809083002,"msSinceSessionStart":24,"type":"recoil/session","changes":[{"path":"session.user","before":null,"after":"ada"}]}],"cursor":"25949809084-25949809083002","timedOut":false}'>
<template #changes>Only <code>session.user</code>: the token is redacted before and after, and two redacted values are the same, so the agent is not even told that it changed.</template>
</HubResult>

And `get_state` of `session` afterwards:

```json
{
  "cursor": "25949809084-25949809083002",
  "path": "session",
  "state": { "user": "ada", "accessToken": { "__type": "Redacted" } }
}
```

- **The default list**, `defaultRedactedKeys`: `password`, `passwd`, `pwd`, `secret`, `credential`, `authorization`, `api_key`, `private_key`, `jwt`, `card_number`, `cvc`, `cvv`, any key that ends in `token`, and cookies. A key matches in any case, and `_` or `-` in a name matches either or none: `api_key` takes `apiKey` and `x-api-key`.
- **It covers everything the reporter sends**: every atom, every selector, a family's members, and a value sent again to a session that starts later.
- **Your own list** replaces the default, or adds to it:

```ts
import { defaultRedactedKeys, rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply', redact: [...defaultRedactedKeys, 'iban', /^card/] });
}
```

**It is a guard by the name of a key.** An atom whose whole value is a secret (`atom({ key: 'apiKey', default: '' })`) has no key inside it to match, and a secret inside a string is a string: [a secret with no key of its own](/agent/redaction#no-key). For those:

| To keep out | Use |
| :-- | :-- |
| An atom or a selector | `identify` returns `undefined` for its key: it is never sent, and its value is not kept. [`identify`](/libraries/recoil/labels#identify) |
| A family | `identify` returns `undefined` when `description.family?.key` is the family's |
| A label, whatever reports it | The session's `except: ['session']`, matched whole |
| Every node of a root | No reporter in that root |
| An error's details | Nothing to do: a failed selector is sent as its error's name and message, never its stack |

## What it costs {#cost}

| When | What the reporter does |
| :-- | :-- |
| **A production build**, with the reporter behind a `NODE_ENV` check ([Out of your production build](/libraries/recoil/setup#production)) | Nothing: the build carries none of the package |
| **A production build**, with the reporter left in | It ships, at most <HubSize entry="rocket-state/adapters/recoil" /> gzipped, and works as with no session, below: it never starts one |
| **Development, no session on** | It watches the root through Recoil's transaction observer, for which Recoil copies the root's state at every transaction. At each one it peeks at the atoms the transaction modified (Recoil's `getInfo_UNSTABLE`, which runs no selector), finds the nodes it has not seen in the list Recoil keeps, asks `identify` once for each new key, and keeps the latest value of each. It sends nothing |
| **With `selectors`** | It also renders again after every transaction (it renders nothing), and peeks at the selectors downstream of what changed. No selector runs |
| **Development, a session on** | Each atom or selector that changed is one report: its value is written down as JSON, and the reports of one turn leave as one request to the server, in the background |

In development, the entry is at most <HubSize entry="rocket-state/adapters/recoil" />, and `rocket-state/adapters`, the session's switch with its sender, at most <HubSize entry="rocket-state/adapters" />, gzipped: the limits `pnpm size` holds them to. Neither loads anything of Rocket State's engine; the adapter imports Recoil's own hooks, and Recoil is an optional peer dependency of the package.

**Why it watches before a session starts:** a session that starts later is told at once what every atom holds. Recoil hands a snapshot only to a transaction's observer and to a callback, so the reporter keeps the latest value of each atom it saw.

**Nothing is thrown into your root.** An `identify` that throws leaves its key out; a value that cannot be written down is sent as a tag; a server that is not running means the reports are dropped, and the next request that arrives carries every label again.

## Plain facts {#limits}

What the reporter does not do, so that nothing surprises you:

- **It names no action and no origin.** Recoil records neither: no setter, no component, no stack.
- **It never runs a selector.** A selector nothing has read is never shown, and one nothing reads any more, whose value is gone, ends its label. [Selectors](/libraries/recoil/selectors#ended).
- **A selector that is loading** is shown as loading from Recoil 0.5.0; on 0.2.0 to 0.4.1, and from 0.2.0 for a component that suspends on its first render, once it settles. [Loading](/libraries/recoil/selectors#loading).
- **An atom first read without a transaction** is reported at the next transaction. [An atom first read later](/libraries/recoil/what-the-agent-reads#first-read).
- **An atom whose default is a selector** is reported once it is set; when it is reset, the server keeps the value it was last set to. [Defaults](/libraries/recoil/what-the-agent-reads#default-selector).
- **The nodes Recoil makes for itself** are left out. [Recoil's own nodes](/libraries/recoil/selectors#own-nodes).
- **The server keeps the latest hundred events** (`lru`), and always the latest state of every label. The agent reads what happened since its cursor, so a session is read as it goes.
- **One server shows one app**, and one session per program: [two servers](/agent/session#server) for two.

<p class="next">Next <a href="/libraries/recoil/worked-session">A second root, found step by step</a></p>
