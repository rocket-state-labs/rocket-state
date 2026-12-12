---
title: Every library your agent can read
description: Redux, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query and React's own hooks each report to the MCP server through an adapter of one call, and Rocket State's own engine reports through it natively.
---

# Every library your agent can read

<p class="lede">Keep the state library you have. One call per store reports it to the MCP server, and your coding agent reads what each store holds, every change with what caused it where the library names it, and what threw. Every release of each library is tested, from the oldest its adapter supports, and none of Rocket State's engine comes into your app.</p>

<MovedAnchors from="adapters" />

<LibraryGrid />

## What every library gets {#every-library}

Whichever library holds the state, the agent works the same way: one [session](/agent/session), the same [tools](/agent/loop), and events of the same shape, `<library>/<label>`.

| | |
| :-- | :-- |
| **What changed** | Every path, before and after, worked out by the server from what the store holds |
| **What caused it** | The action, where the library names one: a Redux action, a MobX action, an XState event, a TanStack Query fetch |
| **What threw** | A store's action that failed, a reaction that threw, and with [`reportErrors()`](/agent/errors) everything nothing caught |
| **What it costs** | Nothing that sends in production: behind one check the build carries none of the session, and of the adapters [only React's hooks](/agent/production#react-hooks), which your components call. Nothing in development until a session is on |
| **What stays private** | Passwords, tokens and keys are [kept in the app](/agent/redaction) |

Several libraries in one app report into one session, each store under a label of its own: [Several libraries at once](/agent/session#several-libraries).

## Not listed? {#not-listed}

Any store with a `subscribe` and a `getSnapshot` reports with [`reportStore()`](/agent/any-store): a store of your own, RxJS, Nanostores, signals, a router.

## Tested against every release {#tested}

Each adapter is run against every release of its library from the oldest it supports, and a daily check tests each new one the day it is published. The releases that passed, library by library: [Every release of every library, tested](/why/adapter-compatibility).

<p class="next">Next <a href="/agent/">Give your agent your state</a></p>
