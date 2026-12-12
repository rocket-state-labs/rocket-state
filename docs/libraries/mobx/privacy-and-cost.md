---
title: What a MobX store never sends, and what reporting costs
description: How secrets in a MobX store and in the arguments of its actions are redacted before they leave the app, what else keeps a value in, and what the adapter costs with no session, with a session, and in a production build.
---

# What never leaves, and what it costs

<p class="lede">Tokens and passwords are redacted in your app, before anything is sent, in the store and in the arguments of every action. With no session on, the adapter reads nothing of your store and does not listen to MobX's spy; in a production build, it is not there at all.</p>

## Secrets stay in the app {#redaction}

The value under a key that names a secret is written `{ "__type": "Redacted" }` as the store or the action is written down, in the app. The server never holds it, so no tool can return it. A sign-in that hands its action the credentials:

<HubResult tool="wait_for_event" call='detail: "changes"' open="events.0" result='{"events":[{"id":67998421328002,"msSinceSessionStart":56,"type":"mobx/Session","action":{"type":"signIn","args":[{"user":"ada","accessToken":{"__type":"Redacted"},"password":{"__type":"Redacted"}}]},"changes":[{"path":"Session.user","before":null,"after":"ada"}]}],"cursor":"67998421329-67998421328003","timedOut":false}'>
<template #action>The argument's <code>accessToken</code> and <code>password</code> never left the app.</template>
<template #changes>The token is redacted in the store too, before and after: two redacted values are the same, so the agent is not even told that it changed.</template>
</HubResult>

And `get_state` of `Session` afterwards, where `maxTokens` is ordinary state and stays as it is:

```json
{
  "cursor": "67998421329-67998421328003",
  "path": "Session",
  "state": { "user": "ada", "accessToken": { "__type": "Redacted" }, "maxTokens": 4 }
}
```

- **The default list**, `defaultRedactedKeys`: `password`, `passwd`, `pwd`, `secret`, `credential`, `authorization`, `api_key`, `private_key`, `jwt`, `card_number`, `cvc`, `cvv`, any key that ends in `token`, and cookies, in any case. Your own list replaces it, or adds to it: [Redaction](/agent/redaction#redact).
- **It covers everything the adapter sends**: the store, the arguments of every action and every flow step, the computed values `computeds` reports, and the whole store sent again after a lost request.
- **It is a guard by the name of a key.** An argument has no key: `setToken('tok_9a1b')` sends its token as it is. Hand a secret to an action inside an object, under a name that says what it is (`signIn({ user, accessToken })`), as the sample above does. Every library's rule: [a secret with no key of its own](/agent/redaction#no-key).

For what has no such key:

| To keep out | Use |
| :-- | :-- |
| A member of the store (an API client, a cache) | [`omit`](/libraries/mobx/options#omit): it is never read |
| A whole store | The session's `except: ['Billing']`, by its label |
| A secret under a name of your own | The session's `redact`, with your names added to the default list |
| An error's details | Nothing to do: an error is sent as its name and message, never its stack or the error object |

The adapter adds no action of its own: the actions MobX's developer tools and any spy of your app's list are your app's, as before.

## What it costs {#cost}

| When | What the adapter does |
| :-- | :-- |
| **A production build**, with the call behind a `NODE_ENV` check ([Out of your production build](/libraries/mobx/setup#production)) | Nothing: the build carries none of the package |
| **A production build**, with the call left in | It ships, at most <HubSize entry="rocket-state/adapters/mobx" /> gzipped, and never starts a session. MobX's production build has no spy, so it could name no action in any case |
| **Development, no session on** | Nothing. It holds the label, and reads nothing of your store: no reaction of its own, no spy |
| **Development, a session on** | It reads the whole store after every change (all but what `omit` names), which a report of it takes, and listens to MobX's spy, which then describes every action and write of the app. Each change is one report: the store written down as JSON, with the action, and the reports of one turn leave as one request to the server, in the background |
| **The session ends** | At the first change of the store after it, the adapter lets go of all it read, and of the spy once no store is watched. It reads nothing more until a session asks |

In development, the entry is at most <HubSize entry="rocket-state/adapters/mobx" />, and `rocket-state/adapters`, the session's switch with its sender, at most <HubSize entry="rocket-state/adapters" />, gzipped: the limits `pnpm size` holds them to. Neither loads anything of Rocket State's engine; the adapter imports a few functions of the MobX your app already has.

**A large store costs at every change**, while a session is on: reading and writing ten thousand rows down after each keystroke is felt. Leave what the agent does not need out with [`omit`](/libraries/mobx/options#omit), or report the store you work on under a label of its own rather than the whole root.

**A reported computed value is kept alive** while a session is on, and computed again after every change of what it reads: [`computeds`](/libraries/mobx/options#computeds).

**Nothing is thrown into your store.** A store that cannot be read (a getter that throws as it is copied) costs one report, and the next change is reported as usual; a value that cannot be written down is sent as a tag; a server that is not running means the reports are dropped, and the next request that arrives carries the whole store.

## What reading starts {#observed}

The adapter reads your store inside a reaction of its own, so what it reads is observed, as an `observer` component's reads are. MobX then calls the `onBecomeObserved` handlers of every observable it reads. A store that starts work there (an observable that loads as it is first observed, `fromResource` of `mobx-utils`, an atom of `createAtom` with a function that starts it):

- **starts as a session asks what the store holds**: as the store is connected, if a session is on, or as the next one starts;
- **stops** (`onBecomeUnobserved`) at the first change of the store after the session ended, or when the report is ended;
- **never starts through a member named in `omit`**, which is not read.

## Plain facts {#limits}

What the adapter does not do, so that nothing surprises you:

- **It names no origin.** MobX records which action ran, never the line that called it, and so does the adapter.
- **Action names need a development build of MobX**, whose spy names them. An action that was already running when the store started to be watched is not named; what it changes is reported without one.
- **A change of a field that is not observable is not an event.** It is copied with the next change of an observable.
- **An action that changed nothing is not an event**, nor a flow step that wrote nothing.
- **An action that throws is not an error event.** What it wrote is reported with it, and your code gets the error: [An action that throws](/libraries/mobx/what-the-agent-reads#action-throws).
- **Reaction errors are heard while a store is watched for a session**, from every reaction of the app; not those of a reaction with `onError`, nor what an `observer` component throws as it renders.
- **The arguments of a flow call are kept for the latest hundred calls.** A step of an older call, still running, is reported without them.
- **The server keeps the latest hundred events** (`lru`), and always the latest state of every label. The agent reads what happened since its cursor, so a session is read as it goes.
- **One server shows one app**, and one session per program: a browser and a Node server behind it are two programs, on [two servers](/agent/session#server).

<p class="next">Next <a href="/libraries/mobx/worked-session">A race, found step by step</a></p>
