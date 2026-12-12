---
title: What Rocket State's engine adds for a Valtio app
description: Rocket State's own state engine, for someone who uses Valtio - the same nested state, derived values worked out once, writes that say where they came from, the same MCP session - and where to start.
---

# What the engine adds

<p class="lede">Everything on these pages works with the Valtio you have, and keeps working. Rocket State also has a state engine of its own, built around the same session from the start. Use it for one new screen, or move a proxy over when you want to: both run in one app, and report to one agent.</p>

<HubDoor library="valtio" guide="/from/valtio" guide-name="Valtio" title="Your nested state, with a value worked out once">

A pod holds the same nested state a proxy does, and every key of it is a pod of its own: `app$.user.name` is read, written and followed on its own. A derived value is a pod too, which caches its result and works it out again only when what it read changed.

</HubDoor>

```ts
import { pod } from 'rocket-state';

export const app$ = pod(
  { user: { name: 'Ada' }, todos: [] as Array<{ title: string; done: boolean }> },
  { identify: 'App' },
);

// Where Valtio has a getter: cached, and worked out again only when todos changed
export const remaining$ = pod(() => app$.todos.get().filter((todo) => !todo.done).length);

app$.user.name.set('Grace');
```

## What you get {#what-you-get}

- **Derived values worked out once.** A getter runs at every read; a computed pod runs when what it read changed and something reads it, and a value derived from two that change together is worked out once. [Derive state](/learn/state/derive#computed).
- **One way to read, inside React and out.** A component, a `satellite()` and a computed pod all follow exactly the pods they read, with the same `.get()`. [The guide](/from/valtio#what-you-gain).
- **The agent sees more.** A write of a pod says where it came from once you name it, and every reaction says what woke it: what `origin` and `triggeredBy` add to what you read on these pages, where Valtio names no cause. [What the agent reads back](/agent/events#origin).
- **A row per entry.** A pod of a `Map` or a `Set` follows each key, as `proxyMap()` and `proxySet()` do, and a list of them renders the row a change touches. [Look things up by key](/learn/state/maps-and-sets#satellite-each).

## One app, both {#both}

A Valtio proxy and pods report to the one session, side by side, and the agent reads both with the same tools. Turn the session on with the bridge the pods use, and keep the report on the proxy:

```ts
import { proxy } from 'valtio';
import { pod } from 'rocket-state';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

export const cart = proxy({ items: [] as string[] });

export const theme$ = pod('dark', { identify: 'Theme' });

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ mcp: {} });
  reportValtioProxy(cart, { identify: 'Cart' });
}
```

The guide for moving over, one proxy at a time, with each of Valtio's pieces and what it becomes: [Coming from Valtio](/from/valtio). The agent's side of every library, the engine's included: [the Agent section](/agent/).

<p class="next">Back to <a href="/libraries/valtio/">Your Valtio state, read by your coding agent</a></p>
