---
title: What Rocket State's engine adds for an app on React's own hooks
description: Rocket State's own state engine, for someone who keeps state in useState, useReducer and Context - your reducer runs unchanged, only the components that read a field render for it, no provider - and the same MCP session.
---

# What the engine adds

<p class="lede">Everything on these pages works with React's own hooks, and keeps working. Rocket State also has a state engine of its own, built around the same session from the start. Use it for one shared piece of state, or move a provider over when you want to: both run in one app, and report to one agent.</p>

<HubDoor library="react" guide="/from/context" guide-name="Context and useState" title="Your reducer, read one field at a time">

The reducer you pass to `useReducer` runs unchanged in a `reducerPod()`, in a module of its own, with no provider. Each field of its state is a pod, so a component that reads one field renders when that field changes, and at no other time.

</HubDoor>

```tsx
import React from 'react';
import { reducerPod } from 'rocket-state/reducer';
import { usePodValue } from 'rocket-state/react';

type CartAction = { type: 'added'; item: string } | { type: 'couponApplied'; code: string };

interface Cart {
  items: string[];
  coupon: string | null;
}

// The reducer you have, as it is
function cartReducer(cart: Cart, action: CartAction): Cart {
  if (action.type === 'couponApplied') {
    return { ...cart, coupon: action.code };
  }
  return { ...cart, items: [...cart.items, action.item] };
}

export const cart$ = reducerPod(cartReducer, { items: [], coupon: null } as Cart, { identify: 'Cart' });

// Renders when the coupon changes, and not when an item is added
export function CouponBadge() {
  const coupon = usePodValue(cart$.coupon);
  return <span>{coupon ?? 'No coupon'}</span>;
}
```

## What you get {#what-you-get}

- **Only readers render.** Every component that calls `useContext()` renders when the provider's value changes; a component that reads `cart$.coupon` renders when the coupon does. No `React.memo` and `useCallback` to hold the rest of the tree still. [The measurements](/why/speed).
- **No provider.** Shared state lives in a module. Components, event handlers and tests import the pods they read, and there is no missing provider to check for.
- **Derived values without a list of dependencies.** A computed pod, `pod(() => ...)`, records what it reads: there is no array to keep right. [Derive state](/learn/state/derive#computed).
- **The agent sees more.** A write of a pod says where it came from once you name it, and every reaction says which write woke it: what `origin` and `triggeredBy` add to what you read on these pages. [What the agent reads back](/agent/events#origin).

## One app, both {#both}

Labelled hooks and pods report to the one session, side by side, and the agent reads both with the same tools. Turn the session on with the bridge the pods use; the hooks report into it:

```tsx
import React from 'react';
import { pod } from 'rocket-state';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';
import { useState } from 'rocket-state/adapters/react';

export const theme$ = pod('dark', { identify: 'Theme' });

export function SearchBox() {
  const [query, setQuery] = useState('', { identify: 'Search query' });
  return <input value={query} onChange={(event) => setQuery(event.target.value)} />;
}

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ mcp: {} });
}
```

The guide for moving over, one provider at a time, with each of React's hooks and what it becomes: [Coming from Context and useState](/from/context). The agent's side of every library, the engine's included: [the Agent section](/agent/).

<p class="next">Back to <a href="/libraries/react/">React's own state, read by your coding agent</a></p>
