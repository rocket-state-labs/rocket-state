---
title: What Rocket State's engine adds for a MobX app
description: Rocket State's own state engine, for someone who uses MobX - the same fine-grained reads, with plain immutable values, each write with the origin you give it, reported to the same MCP session - and where to start.
---

# What the engine adds

<p class="lede">Everything on these pages works with the MobX you have, and keeps working. Rocket State also has a state engine of its own, built around the same session from the start. Use it for one new screen, or move a store over when you want to: both run in one app, and report to one agent.</p>

<HubDoor library="mobx" guide="/from/mobx" guide-name="MobX" title="The reactivity you know, with plain values">

Reads are tracked and derived values cached, as in MobX, and every key of a pod is a pod of its own, much like every property of an observable. What `.get()` hands you is a plain value that never changes under you, so `React.memo`, a dependency list or `JSON.stringify` take it as it is.

</HubDoor>

```ts
import { pod } from 'rocket-state';

export const cart$ = pod({ items: [] as string[], coupon: null as string | null }, { identify: 'Cart' });

export function addItem(id: string) {
  cart$.items.push(id);
}

// A computed pod: cached, and computed again only when what it read changes
export const itemCount$ = pod(() => cart$.items.get().length);
```

## What you get {#what-you-get}

- **Plain, immutable values.** A changed value is a new object and an unchanged one keeps its reference, so state compares, serializes and snapshots with no `toJS()`. [The guide](/from/mobx#what-you-gain).
- **No component wrapper.** A component reads a pod with `usePodValue()`, or one element reads it in a `<Satellite>`, and is told when what it read changes, at no other time. [The measurements](/why/speed).
- **The agent sees more.** A write of a pod says where it came from once you name it (`origin`), and every reaction says what woke it (`triggeredBy`): what those add to the action names and `via` you read on these pages. [What the agent reads back](/agent/events#origin).
- **React 16.8 through 19**, and one reset for the whole app, `restorePods()`, between tests and at log out.

## One app, both {#both}

A MobX store and pods report to the one session, side by side, and the agent reads both with the same tools. Turn the session on with the bridge the pods use, and keep `reportMobxObservable()` on the store:

```ts
import { makeAutoObservable } from 'mobx';
import { pod } from 'rocket-state';
import { reportMobxObservable } from 'rocket-state/adapters/mobx';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

class CartStore {
  items: string[] = [];

  constructor() {
    makeAutoObservable(this);
  }
}

export const cartStore = new CartStore();
reportMobxObservable(cartStore, { identify: 'Cart' });

export const theme$ = pod('dark', { identify: 'Theme' });

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ mcp: {} });
}
```

A component can read both at once, and a value can move from one to the other with a reaction on each side: [bridge in, and bridge back](/from/mobx#moving-over). The guide for moving over, one store at a time, with each of MobX's pieces and what it becomes: [Coming from MobX](/from/mobx). The agent's side of every library, the engine's included: [the Agent section](/agent/).

<p class="next">Back to <a href="/libraries/mobx/">Your MobX store, read by your coding agent</a></p>
