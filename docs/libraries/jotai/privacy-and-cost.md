---
title: What Jotai atoms never send, and what reporting costs
description: How secrets in atoms and in the arguments of a write are redacted before they leave the app, what else keeps a value in, and what reporting atoms costs with no session, with a session, and in a production build.
---

# What never leaves, and what it costs

<p class="lede">Tokens and passwords are redacted in your app, before anything is sent, in what an atom holds and in the arguments of a write. With no session on, nothing is read or sent; in a production build, the adapter is not there at all.</p>

## Secrets stay in the app {#redaction}

The value under a key that names a secret is written `{ "__type": "Redacted" }` as the state or the action is written down, in the app. The server never holds it, so no tool can return it. A sign-in that puts a token in an atom:

<HubResult tool="wait_for_event" call='detail: "changes", settleMs: 50' open="events.0" result='{"events":[{"id":13684097340004,"msSinceSessionStart":87,"type":"jotai/Session","action":{"type":"SignIn","args":[{"user":"ada","accessToken":{"__type":"Redacted"}}]},"changes":[{"path":"Session.user","before":null,"after":"ada"}]}],"cursor":"13684097341-13684097340004","timedOut":false}'>
<template #action>The argument of <code>SignIn</code> is an object, and its <code>accessToken</code> never left the app.</template>
<template #changes>The token is redacted in the atom too, before and after: two redacted values are the same, so the agent is not even told that it changed.</template>
</HubResult>

And `get_state` of an atom that holds a token beside ordinary state, where `maxTokens` stays as it is:

```json
{
  "cursor": "14066381231-14066381230002",
  "path": "Session",
  "state": { "user": "ada", "accessToken": { "__type": "Redacted" }, "maxTokens": 4 }
}
```

- **The default list**, `defaultRedactedKeys`: `password`, `passwd`, `pwd`, `secret`, `credential`, `authorization`, `api_key`, `private_key`, `jwt`, `card_number`, `cvc`, `cvv`, any key that ends in `token`, and cookies. A key matches in any case, and `_` or `-` in a name matches either or none: `api_key` takes `apiKey` and `x-api-key`.
- **It covers everything the adapter sends**: what every atom holds, the atoms held in it, the members of a family, and the arguments of every write.
- **Your own list** replaces the default, or adds to it:

```ts
import { defaultRedactedKeys, rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply', redact: [...defaultRedactedKeys, 'iban', /^card/] });
}
```

### A secret passed as an argument {#arguments}

Redaction goes by the name of a key, and an argument has none: a token passed on its own to a write is sent as it is. Every library's rule: [a secret with no key of its own](/agent/redaction#no-key). Pass it under a key, and it is redacted like any other:

<HubCompare before="set(signInAtom, 'ada', token)" after="set(signInAtom, { user: 'ada', accessToken: token })">
<template #before>
<HubRow type="jotai/Session" action='{ type: "SignIn", args: ["ada", "tok_4f9c2e71"] }' changes='Session.user null → "ada"' />
</template>
<template #after>
<HubRow type="jotai/Session" action='{ type: "SignIn", args: [{ user: "ada", accessToken: { __type: "Redacted" } }] }' changes='Session.user null → "ada"' />
</template>
</HubCompare>

```ts
import { atom } from 'jotai';

const sessionAtom = atom({ user: null as string | null, accessToken: null as string | null });

// The token is the value of a key, `accessToken`, in the action too
export const signInAtom = atom(null, (get, set, credentials: { user: string; accessToken: string }) => {
  set(sessionAtom, { ...get(sessionAtom), ...credentials });
});
```

### What else to keep out {#keep-out}

| To keep out | Use |
| :-- | :-- |
| An atom | Leave it out of the atoms you report: an atom you do not name is never read |
| Part of an atom's value | Report a derived atom that leaves it out: `atom((get) => ({ ...get(profileAtom), address: undefined }))` |
| The arguments of a write | Leave the atom out of `actions`, and give it no label and no `debugLabel`: its writes then carry no action |
| A label | The session's `except: ['Billing']` |
| An error's details | Nothing to do: an error is sent as its name and message, never its stack or the error object |

## What it costs {#cost}

| When | What the adapter does |
| :-- | :-- |
| **A production build**, with the call behind a `NODE_ENV` check ([Out of your production build](/libraries/jotai/setup#production)) | Nothing: the build carries none of the package |
| **A production build**, with the call left in | It ships, at most <HubSize entry="rocket-state/adapters/jotai" /> gzipped, and runs as with no session: it never starts one, and the atoms it reports stay mounted |
| **Development, no session on** | The atoms are mounted, and the store calls one listener per atom when it changes, which reads nothing. The store's `set` is wrapped and only passes each write on. Nothing is written down or sent |
| **Development, a session on** | Each change of a reported atom reads it from the store, compares it, and, if it changed, writes it down as JSON with the write that made it; the reports of one turn leave as one request to the server, in the background. A write of a reported atom with one argument reads that atom once more, to leave out an argument that is now its value |

In development, the entry is at most <HubSize entry="rocket-state/adapters/jotai" />, and `rocket-state/adapters`, the session's switch with its sender, at most <HubSize entry="rocket-state/adapters" />, gzipped: the limits `pnpm size` holds them to. Neither loads anything of Rocket State's engine, and neither imports Jotai: the adapter uses the store you hand it.

**A large value costs at every change**, while a session is on: an atom that holds ten thousand rows is written down at each change of it. Report a smaller derived atom, or one slice, instead. An atom that holds atoms reads every one of them at each change it hears of: [Atoms in atoms](/libraries/jotai/held-atoms#watched).

**Nothing is thrown into your store.** A value that cannot be written down is sent as a tag, a read that throws is reported as its error, and a server that is not running means the reports are dropped, and the next request that arrives carries every atom's value. The errors your atoms throw (an `onMount`, a write) reach your code as before.

## Plain facts {#limits}

What the adapter does not do, so that nothing surprises you:

- **It reads only the atoms you name**, and the members of the families you name. [Why](/libraries/jotai/what-the-agent-reads#why-list).
- **It mounts what it reports**, whether or not a session is on. [Mounting](/libraries/jotai/mounting#on-mount).
- **It names no origin.** Jotai records which atom was written, never where from.
- **It names only writes made through the store's `set`**, while that call runs: what an `onMount`, a promise, a write after an `await` or an extension changes has no action. [Changes no write is named for](/libraries/jotai/actions#no-action).
- **A write that throws is not an event**: what it changed is, with its action. [A write that throws](/libraries/jotai/actions#throws).
- **It reads one level into a value for atoms.** An atom deeper in is shown as Jotai's own object. [Atoms in atoms](/libraries/jotai/held-atoms#what-is-read).
- **The server keeps the latest hundred events** (`lru`), and always the latest state of every label. The agent reads what happened since its cursor, so a session is read as it goes.
- **One server shows one app**, and one session per program: a browser and a Node server behind it are two programs, on [two servers](/agent/session#server).

<p class="next">Next <a href="/libraries/jotai/worked-session">A race, found step by step</a></p>
