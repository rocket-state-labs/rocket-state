---
title: What Rocket State's engine adds for a Recoil app
description: Rocket State's own state engine, for someone who uses Recoil - atoms and selectors without keys or a root, React 16.8 through 19, and the same MCP session - and where to start.
---

# What the engine adds

<p class="lede">Everything on these pages works with the Recoil you have, and keeps working. Rocket State also has a state engine of its own, built around the same session from the start, and close to what you know: a pod is an atom, a computed pod is a selector. Use it for one new screen, or move a group of atoms over when you want to: both run in one app, and report to one agent.</p>

<HubDoor library="recoil" guide="/from/recoil" guide-name="Recoil" title="Your atoms and selectors, without keys or a root">

An atom becomes a pod and a selector a computed pod, which records what it reads as a selector does. There is no key to keep unique and no root to render, and the engine runs on React 16.8 through 19, so the move can be made on React 18, a screen at a time, with React 19 open when the last atom is gone.

</HubDoor>

```tsx
import React from 'react';
import { pod } from 'rocket-state';
import { usePodValue } from 'rocket-state/react';

const PRICES: Record<string, number> = { 'fuel-cell': 40, 'heat-shield': 120 };

// The cart atom and the total selector, as pods: no key, no <RecoilRoot>
export const cart$ = pod(
  { items: [] as string[], coupon: null as string | null },
  { identify: 'Cart' },
);

export const cartTotal$ = pod(() => {
  const sum = cart$.items.get().reduce((total, id) => total + PRICES[id], 0);
  return cart$.coupon.get() === null ? sum : Math.round(sum * 0.9);
});

export function Total() {
  return <span>${usePodValue(cartTotal$)}</span>;
}
```

## What you get {#what-you-get}

- **React 19, on one build.** Rocket State supports React 16.8 through 19. [Coming from Recoil](/from/recoil#what-you-gain).
- **No keys and no root.** A pod is a value in a module: read and written outside components as well as in them, with no `<RecoilRoot>` to place, and none to nest by mistake.
- **One field, one subscription.** Every key of a pod is a pod of its own: a component that reads `cart$.coupon` is told when the coupon changes, and at no other time, without a selector written for it. [The measurements](/why/speed).
- **The agent sees more.** A write of a pod says where it came from once you name it, and every reaction says what woke it: what `origin` and `triggeredBy` add to what you read on these pages. [What the agent reads back](/agent/events#origin).

## One app, both {#both}

Atoms and pods report to the one session, side by side, and the agent reads both with the same tools. Turn the session on with the bridge the pods use, and keep the reporter in the root:

```tsx
import React from 'react';
import { atom, RecoilRoot } from 'recoil';
import { pod } from 'rocket-state';
import { ReportRecoilState } from 'rocket-state/adapters/recoil';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

export const cartState = atom({ key: 'cart', default: { items: [] as string[] } });
export const theme$ = pod('dark', { identify: 'Theme' });

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ mcp: {} });
}

export function Root({ children }: { children: React.ReactNode }) {
  return (
    <RecoilRoot>
      {process.env.NODE_ENV !== 'production' && <ReportRecoilState selectors />}
      {children}
    </RecoilRoot>
  );
}
```

The guide for moving over, a group of atoms at a time, with each of Recoil's pieces and what it becomes (families, async selectors, atom effects, snapshots): [Coming from Recoil](/from/recoil). The agent's side of every library, the engine's included: [the Agent section](/agent/).

<p class="next">Back to <a href="/libraries/recoil/">Your Recoil atoms, read by your coding agent</a></p>
