---
title: What never leaves the page
description: Passwords, tokens and keys stay in the app - redact and defaultRedactedKeys, what is sent and when, who may report to the server and who may read it.
---

# What never leaves the page

<p class="lede">The value under a key that names a secret is kept in the app, as the report is written, so the server never holds it and no tool can show it. Everything goes to your own machine, from pages you are developing, in development only.</p>

<AgentFlow flow="redaction" />

## What is kept in the app {#redact}

The value under a key that names a secret is written `{ "__type": "Redacted" }` as the value is written down, in the app. It reaches the server in no state, no action, no `broadcast()` payload, and not in the whole state sent again after a lost request. A store that holds a password and a token, read with `get_state`:

```json
{
  "cursor": "55101763449-55101763446047",
  "path": "Account",
  "state": {
    "user": "ada",
    "password": { "__type": "Redacted" },
    "accessToken": { "__type": "Redacted" },
    "maxTokens": 4
  }
}
```

To keep another key in the app, add it to the default list:

```ts
import { defaultRedactedKeys, rocketStateMcp } from 'rocket-state/adapters';

rocketStateMcp.enable({ redact: [...defaultRedactedKeys, 'iban'] });
```

An app with pods gives the same option to the bridge:

```ts
import { defaultRedactedKeys, rocketStateReduxDevTools } from 'rocket-state/devtools';

rocketStateReduxDevTools.enable({
  mcp: { redact: [...defaultRedactedKeys, 'iban'] },
});
```

| `redact` | What is kept in the app |
| :-- | :-- |
| not given | The keys of `defaultRedactedKeys` |
| a list of strings and `RegExp`s | That list, in place of the default. Spread `defaultRedactedKeys` into it to add to it |
| `false` | Nothing: every value is sent |

## `defaultRedactedKeys` {#defaultredactedkeys}

Passwords, secrets, credentials, `authorization`, API and private keys, JWTs, card numbers and their security codes, keys that end in `token`, and cookies: `'password'`, `'passwd'`, `'pwd'`, `'secret'`, `'credential'`, `'authorization'`, `'api_key'`, `'private_key'`, `'jwt'`, `'card_number'`, `'cvc'`, `'cvv'`, `/token$/` and `/^(set-)?cookies?$/`. Exported by `rocket-state/adapters` and by `rocket-state/devtools`.

- **A string matches every key it is part of**, in any case, and a `_` or `-` in it matches either or none: `'api_key'` takes `apiKey` and `x-api-key`. A `RegExp` is tested against the key, in any case.
- **It leaves ordinary state alone.** `/token$/` takes `accessToken` and `refresh_token`, not `maxTokens` or a design system's `tokens`; the cookie pattern takes `cookie` and `set-cookie`, not `cookieConsent`; `'card_number'`, `'cvc'` and `'cvv'` take `cardNumber`, `cardCvc` and `cvv2`, not `card`, `cardholder` or a card's brand and last four digits. `session`, `user`, `key`, `id` and `auth` are not on the list.
- **A field of an object, an entry of a `Map` by its key, and a field of a `FormData`** are kept. Labels, paths and the names of events never are, so the agent still sees that the value is there.
- **Two kept values are the same tag**, so a change from one to another is no change: the server never sees either.
- **Errors are sent as their name and message**, never the stack nor the error itself, which may hold a request's headers.
- The Redux DevTools extension, in your own browser, is given the values as they are.

It works by the name of a key. A secret kept under another name, or inside a string such as a URL, is sent as it is: leave such a store out with `except`, or name its key in `redact`.

### A secret with no key of its own {#no-key}

A value passed on its own has no key to match, so it is sent as it is: a bare argument of a MobX action or of a Jotai write, a Redux action's `payload`, a `broadcast()` payload that is a string. Pass a secret in an object, under a key the list names. The same MobX action, called two ways:

| Called as | The action the agent reads |
| :-- | :-- |
| `logIn('ada', 'hunter2')` | `{ "type": "logIn", "args": ["ada", "hunter2"] }` |
| `logIn({ user: 'ada', password: 'hunter2' })` | `{ "type": "logIn", "args": [{ "user": "ada", "password": { "__type": "Redacted" } }] }` |

## What leaves your app, and who can read it {#security}

| | |
| :-- | :-- |
| **What is sent** | The value of each label when it changes (a store an adapter reports, a pod), each labelled reaction's run, each event you [`broadcast()`](/agent/broadcast) with what you send along, and what threw where an adapter or [`reportErrors()`](/agent/errors) reports it. Nothing without a label, and no value of a label that `only` or `except` leaves out (the labels you name there are sent with the session, so that `status` can list them) |
| **What is never sent** | The value under a key `redact` names, written `{ "__type": "Redacted" }` in the app |
| **When** | Only after `rocketStateMcp.enable()` or `enable({ mcp })`. Behind a build-time check, a production build has [none of the session or its sender](/agent/production) |
| **Where to** | `127.0.0.1` on your own machine, unless you give a `host` |
| **What a tool can change** | Nothing in your app. Every tool that looks at state only reads |

## Who may report, and who may read {#who-may-report}

One rule for both directions: a program on your machine, and a page you are developing.

| Request | Accepted from | Otherwise |
| :-- | :-- | :-- |
| An app reports (`POST /events`) | A program (a Node process, a React Native app); a page on `localhost`, a name ending in `.localhost` or `.test`, a loopback or private-network address; an origin given with `--allow-origin` | Refused, because what is reported is what your agent reads. The command names the page once, and `status` lists it under `refusedReportsFrom` |
| A client reads (`POST /mcp`) | A program, or a page on your own machine | Refused: what it returns is your app's state |

- **An app served from elsewhere** (a staging host, a tunnel) is allowed by name: `npx rocket-state mcp --allow-origin https://staging.example.com`.
- **`--host 0.0.0.0`** lets a phone on your network report. Use it only on a network you trust.
- **The server keeps what it was sent in memory**, the last `lru` events and the latest value of every label, and nothing on disk.

<p class="next">Next <a href="/agent/errors">Tell the agent what threw</a></p>
