---
title: What a Redux store never sends, and what reporting costs
description: How secrets in a Redux store and its actions are redacted before they leave the app, what else keeps a value in, and what the reporter costs with no session, with a session, and in a production build.
---

# What never leaves, and what it costs

<p class="lede">Tokens and passwords are redacted in your app, before anything is sent, in the state and in every action. With no session on, the reporter sends nothing and runs none of your code; in a production build, it is not there at all.</p>

## Secrets stay in the app {#redaction}

The value under a key that names a secret is written `{ "__type": "Redacted" }` as the state or the action is written down, in the app. The server never holds it, so no tool can return it. A sign-in that puts a token in the store:

<HubResult tool="wait_for_event" call='detail: "changes"' open="events.0" result='{"events":[{"id":3749137911002,"msSinceSessionStart":34,"type":"redux/Shop","action":{"type":"session/signedIn","payload":{"user":"ada","accessToken":{"__type":"Redacted"},"password":{"__type":"Redacted"}}},"changes":[{"path":"Shop.session.user","before":null,"after":"ada"}]}],"cursor":"3749137912-3749137911002","timedOut":false}'>
<template #action>The payload's <code>accessToken</code> and <code>password</code> never left the app.</template>
<template #changes>The token is redacted in the state too, before and after: two redacted values are the same, so the agent is not even told that it changed.</template>
</HubResult>

And `get_state` of `Shop.session` afterwards, where `maxTokens` is ordinary state and stays as it is:

```json
{
  "cursor": "3749137912-3749137911002",
  "path": "Shop.session",
  "state": { "user": "ada", "accessToken": { "__type": "Redacted" }, "maxTokens": 4 }
}
```

- **The default list**, `defaultRedactedKeys`: `password`, `passwd`, `pwd`, `secret`, `credential`, `authorization`, `api_key`, `private_key`, `jwt`, `card_number`, `cvc`, `cvv`, any key that ends in `token`, and cookies. A key matches in any case, and `_` or `-` in a name matches either or none: `api_key` takes `apiKey` and `x-api-key`.
- **It covers everything the reporter sends**: the state, every action and its `meta` (a login thunk's `meta.arg`, an RTK Query mutation's arguments), the results of `selectors`, and the whole state sent again after a lost request.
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
| A part of the state | [`stateSanitizer`](/libraries/redux/options#statesanitizer): `(state) => ({ ...state, billing: undefined })` |
| A field of an action | [`actionSanitizer`](/libraries/redux/options#actionsanitizer) |
| A whole store | The session's `except: ['Billing']`, by its label |
| An error's details | Nothing to do: an error is sent as its name and message, never its stack or the error object |

The Redux DevTools extension is not told of a store the reporter reports, so nothing here changes what the extension shows.

## What it costs {#cost}

| When | What the reporter does |
| :-- | :-- |
| **A production build**, with the reporter behind a `NODE_ENV` check ([Out of your production build](/libraries/redux/setup#production)) | Nothing: the build carries none of the package |
| **A production build**, with the reporter left in | It ships, at most <HubSize entry="rocket-state/adapters/redux" /> gzipped, and runs as with no session: it never starts one |
| **Development, no session on** | It passes each action on, reads the state before and after it and compares its top-level values. It calls none of your functions, writes nothing down and sends nothing |
| **Development, a session on** | Each action is one report: the state it left is written down as JSON, with the action, and the reports of one turn leave as one request to the server, in the background. Your `selectors` run when the state is a new object |

In development, the entry is at most <HubSize entry="rocket-state/adapters/redux" />, and `rocket-state/adapters`, the session's switch with its sender, at most <HubSize entry="rocket-state/adapters" />, gzipped: the limits `pnpm size` holds them to. Neither loads anything of Rocket State's engine.

**A large state costs at every action**, while a session is on: writing ten thousand rows down at each keystroke is felt. Leave what the agent does not need out with [`stateSanitizer`](/libraries/redux/options#statesanitizer), or report only the slice you work on.

**Nothing is thrown into your store.** A sanitizer or a selector that throws costs one report; a state that cannot be written down is sent as a tag; a server that is not running means the reports are dropped, and the next request that arrives carries the whole state.

## Plain facts {#limits}

What the reporter does not do, so that nothing surprises you:

- **It names no origin.** Redux records what happened, never where it was dispatched from, and so does the reporter: no file, no component, no stack.
- **A thunk is not an event**, nor a `createAsyncThunk` whose `condition` said no, nor a retry: the actions they dispatch are. [Thunks](/libraries/redux/async#thunks).
- **What is thrown before it is not its to report**: an error of a middleware placed before the reporter, such as Toolkit's immutability check. [`reportErrors()`](/reference/adapters#reporterrors) reports what nothing catches.
- **`replaceReducer()` and an injected slice are reported with the next action.** [Code splitting](/libraries/redux/async#code-splitting).
- **`reportReduxStore()` names no action, reports no error, and hears auto-batched actions as one change.** [The reference](/libraries/redux/reference#reportreduxstore).
- **The server keeps the latest hundred events** (`lru`), and always the latest state of every label. The agent reads what happened since its cursor, so a session is read as it goes.
- **One server shows one app**, and one session per program: a browser and a Node server behind it are two programs, on [two servers](/agent/session#server).

<p class="next">Next <a href="/libraries/redux/worked-session">A race, found step by step</a></p>
