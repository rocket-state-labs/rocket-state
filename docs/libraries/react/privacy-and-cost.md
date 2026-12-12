---
title: What React's hooks never send, and what reporting costs
description: How tokens and passwords in a hook's state or a form's fields are redacted before they leave the app, what else keeps a value in, and what a labelled hook costs with no session, with a session, and in a production build.
---

# What never leaves, and what it costs

<p class="lede">Tokens and passwords are redacted in your app, before anything is sent, in a hook's state and in a form's fields. With no session on, a labelled hook does what React's does and sends nothing; in a production build, none of the session ships.</p>

## Secrets stay in the app {#redaction}

The value under a key that names a secret is written `{ "__type": "Redacted" }` as the value is written down, in the app. The server never holds it, so no tool can return it. A sign-in that keeps a token in a `useState`:

<HubResult tool="wait_for_event" call='detail: "changes"' open="events.0" result='{"events":[{"id":26205868245002,"msSinceSessionStart":41,"type":"useState/Session","changes":[{"path":"Session.user","before":null,"after":"ada"}]}],"cursor":"26205868246-26205868245002","timedOut":false}'>
<template #changes>The user changed. The token changed too, from <code>null</code> to a token, and both are redacted: two redacted values are the same, so the agent is not even told that it changed.</template>
</HubResult>

And `get_state` of `Session` afterwards:

```json
{
  "cursor": "26205868246-26205868245002",
  "path": "Session",
  "state": { "user": "ada", "accessToken": { "__type": "Redacted" } }
}
```

- **The default list**, `defaultRedactedKeys`: `password`, `passwd`, `pwd`, `secret`, `credential`, `authorization`, `api_key`, `private_key`, `jwt`, `card_number`, `cvc`, `cvv`, any key that ends in `token`, and cookies. A key matches in any case, and `_` or `-` in a name matches either or none: `api_key` takes `apiKey` and `x-api-key`.
- **It covers everything the hooks send**: every hook's value, a reducer's actions, a form's fields (`useActionState`'s `password` field), what `useOptimistic`'s setter was given, and the whole state sent again after a lost request.
- **Your own list** replaces the default, or adds to it:

```ts
import { defaultRedactedKeys, rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply', redact: [...defaultRedactedKeys, 'iban', /^card/] });
}
```

**It is a guard by the name of a key.** A secret under another name, or inside a string, is sent as it is. A value passed on its own has no key at all: [a secret with no key of its own](/agent/redaction#no-key). For those:

| To keep out | Do |
| :-- | :-- |
| A whole hook | Give it no label: it is React's hook, and reports nothing |
| A part of a value | Report the rest: `useReport(useMemo(() => ({ ...profile, ssn: undefined }), [profile]), { identify: 'Profile' })` |
| Every hook under a label | The session's `except: ['Billing']`, by its label |
| An error's details | Nothing to do: an error is sent as its name and message, never its stack or the error object |

## What it costs {#cost}

| When | What a labelled hook does |
| :-- | :-- |
| **A production build**, with the session behind a `NODE_ENV` check ([In a production build](/libraries/react/setup#production)) | It ships, and does what React's hook does with a few more of React's own hooks: refs, effects that compare the committed value with the last, and `useDebugValue`, which does nothing outside React DevTools. It never starts a session, and carries none of the session or its sender |
| **Development, no session on** | The same: it compares each committed value with the last (`Object.is`), notes what its setter was called with (forgotten at every commit), and sends nothing. It reads no owner stack and writes nothing down |
| **Development, a session on** | Each commit that changed a value is one report: the value is written down as JSON, with its action, and the reports of one turn leave as one request to the server, in the background. Each call of a setter reads React's owner stack, a fraction of a microsecond |

In development, the entry is at most <HubSize entry="rocket-state/adapters/react" />, and `rocket-state/adapters`, the session's switch with its sender, at most <HubSize entry="rocket-state/adapters" />, gzipped: the limits `pnpm size` holds them to. Neither loads anything of Rocket State's engine.

- **The reducer is called exactly as often as React calls it**, the `useMemo` factory exactly when React calls it, and a `useActionState` action and a `useOptimistic` reducer only by React. The adapter calls nothing of yours.
- **A large value costs at every commit**, while a session is on: a list of ten thousand rows written down at each keystroke is felt. Label the hook that holds the part the agent needs, or report a smaller value with `useReport`.
- **A value made anew in every render** is reported after every commit, and the server counts the repeats: wrap it in `useMemo`: [A value made anew](/libraries/react/use-report#unchanged-repeats).
- **Nothing is thrown into your app.** A value that cannot be written down is sent as a tag; a server that is not running means the reports are dropped, and the next request that arrives carries the whole state.

## Plain facts {#limits}

What the hooks do not do, so that nothing surprises you:

- **A `set` that changed nothing is not an event.** React commits nothing for it, and there is nothing to report: [A set that changed nothing](/libraries/react/what-the-agent-reads#nothing-changed).
- **A render React threw away is never reported**, nor what a component computed in it: [Commits, not renders](/libraries/react/lifecycle).
- **The origin needs React 19.1 or later, in development**, and names no one after an `await`, in a timer, in a form's action, during a render or in an effect: [Where a change came from](/libraries/react/what-the-agent-reads#origin).
- **`useState` names no cause** for a change: React has none. Its event has the change and the origin.
- **The arguments bound to an action function** (`signIn.bind(null, userId)`) are not shown: they never pass through the dispatch function.
- **The server keeps the latest hundred events** (`lru`), and always the latest value of every label. The agent reads what happened since its cursor, so a session is read as it goes. A form with a controlled input is one event per keystroke: report the form's value once, from where it is submitted, if a hundred is too few.
- **One server shows one app**, and one session per program: a browser and the Node server behind it are two programs, on [two servers](/agent/session#server).

<p class="next">Next <a href="/libraries/react/tooling">DevTools, the Compiler and React Native</a></p>
