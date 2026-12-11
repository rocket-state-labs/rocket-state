---
title: A second RecoilRoot, found by an agent step by step
description: A worked session in which a coding agent finds a quick-view drawer that writes to a RecoilRoot of its own, from a numbered label, with status, wait_for_event and get_state, fixes it and checks the fix.
---

# A second root, found step by step

<p class="lede">A bug that no screenshot explains: <em>Add to cart</em> in the quick view does nothing to the cart badge, and nothing fails. Here is the whole session an agent ran to find it, tool by tool, with what each tool returned for the real root.</p>

The app keeps its cart in one atom, and every screen is wrapped in the app's `<Providers>`. The quick view was built in the component library first, where its story needed a root of its own:

```tsx
import React from 'react';
import { atom, RecoilRoot, useRecoilValue, useSetRecoilState } from 'recoil';
import { ReportRecoilState } from 'rocket-state/adapters/recoil';

export const cartState = atom({ key: 'cart', default: { items: [] as string[] } });

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <RecoilRoot>
      {process.env.NODE_ENV !== 'production' && <ReportRecoilState />}
      {children}
    </RecoilRoot>
  );
}

function CartBadge() {
  return <b>{useRecoilValue(cartState).items.length}</b>;
}

function AddToCart() {
  const cart = useRecoilValue(cartState);
  const setCart = useSetRecoilState(cartState);
  return <button onClick={() => setCart({ items: [...cart.items, 'fuel-cell'] })}>Add to cart</button>;
}

// Wrapped for its story, and the wrapper stayed
export function QuickView() {
  return (
    <Providers>
      <AddToCart />
    </Providers>
  );
}

export function ProductPage() {
  return (
    <Providers>
      <CartBadge />
      <QuickView />
    </Providers>
  );
}
```

The session is on in development, and the agent has the server. What follows is the session.

<HubSession>
<HubStep who="you" call="The prompt">

"*Add to cart* in the quick view never changes the cart badge. Find out why, and fix it."

</HubStep>
<HubStep who="rocket-state" call="status">

The agent's first call: is the app connected, what does it report, and where is now. It keeps the `cursor`, and notes two labels where it expected one.

```json
{
  "running": true,
  "url": "http://127.0.0.1:53247",
  "appsReportTo": "http://127.0.0.1:53247/events",
  "connected": true,
  "app": "Orbit Supply",
  "sessionStarted": "2026-12-11T18:39:04.577Z",
  "lastReportReceived": "2026-12-11T18:39:04.594Z",
  "cursor": "65295937626-65295937625002",
  "eventsHeld": 2,
  "eventLimit": 100,
  "eventsDroppedOverLimit": 0,
  "eventsNeverReceived": 0,
  "unchangedReportsNotStored": 0,
  "errorEvents": 0,
  "labels": [
    { "label": "cart", "source": "recoil", "events": 1, "msSinceLastChange": 17 },
    { "label": "cart#2", "source": "recoil", "events": 1, "msSinceLastChange": 17 }
  ],
  "labelledPods": ["cart", "cart#2"]
}
```

</HubStep>
<HubStep who="agent" call="What it notes">

`cart#2`: a second `<RecoilRoot>` holds a `cart` atom of its own. The app means to have one cart. I will see which of the two the button writes.

</HubStep>
<HubStep who="browser" call="click" detail='"Add to cart", in the quick view'>

It clicks as a person does. The badge still reads 0.

</HubStep>
<HubStep who="rocket-state" call="wait_for_event" detail='since: "65295937626-65295937625002", detail: "changes", settleMs: 50'>

Everything that happened since the cursor, with what changed.

```json
{
  "events": [
    {
      "id": 65295937625003,
      "msSinceSessionStart": 40,
      "type": "recoil/cart#2",
      "changes": [{ "path": "cart#2.items[0]", "after": "fuel-cell" }]
    }
  ],
  "cursor": "65295937626-65295937625003",
  "timedOut": false
}
```

</HubStep>
<HubStep who="rocket-state" call="get_state">

Both carts, side by side.

```json
{
  "cursor": "65295937626-65295937625003",
  "state": {
    "cart": { "items": [] },
    "cart#2": { "items": ["fuel-cell"] }
  }
}
```

</HubStep>
<HubStep who="agent" call="What it found">

The click worked, in the wrong root. `AddToCart` set `cart#2`, the cart of a second `<RecoilRoot>`, and `cart`, which the badge reads, never changed: no event of `cart` followed the click. `QuickView` wraps its content in `<Providers>`, and `<Providers>` renders a `<RecoilRoot>`, so the quick view has a state of its own. Inside the page, it needs none.

</HubStep>
<HubStep who="editor" call="edit" detail="src/QuickView.tsx">

The wrapper moves to the story, where it belongs; on the page, `QuickView` renders `<AddToCart />` in the page's root:

```tsx
import React from 'react';
import { atom, useRecoilValue, useSetRecoilState } from 'recoil';

export const cartState = atom({ key: 'cart', default: { items: [] as string[] } });

function AddToCart() {
  const cart = useRecoilValue(cartState);
  const setCart = useSetRecoilState(cartState);
  return <button onClick={() => setCart({ items: [...cart.items, 'fuel-cell'] })}>Add to cart</button>;
}

export function QuickView() {
  return <AddToCart />;
}
```

</HubStep>
<HubStep who="rocket-state" call="status" detail="after the page reloaded">

A new session, and one label.

```json
{
  "running": true,
  "url": "http://127.0.0.1:53247",
  "appsReportTo": "http://127.0.0.1:53247/events",
  "connected": true,
  "app": "Orbit Supply",
  "sessionStarted": "2026-12-11T18:39:04.717Z",
  "lastReportReceived": "2026-12-11T18:39:04.718Z",
  "cursor": "65295937627-65295937625004",
  "eventsHeld": 1,
  "eventLimit": 100,
  "eventsDroppedOverLimit": 0,
  "eventsNeverReceived": 0,
  "unchangedReportsNotStored": 0,
  "errorEvents": 0,
  "labels": [{ "label": "cart", "source": "recoil", "events": 1, "msSinceLastChange": 23 }],
  "labelledPods": ["cart"]
}
```

</HubStep>
<HubStep who="browser" call="click" detail='"Add to cart", in the quick view'>

The badge reads 1.

</HubStep>
<HubStep who="rocket-state" call="wait_for_event" detail='since: "65295937627-65295937625004", detail: "changes", settleMs: 50'>

```json
{
  "events": [
    {
      "id": 65295937625005,
      "msSinceSessionStart": 25,
      "type": "recoil/cart",
      "changes": [{ "path": "cart.items[0]", "after": "fuel-cell" }]
    }
  ],
  "cursor": "65295937627-65295937625005",
  "timedOut": false
}
```

</HubStep>
<HubStep who="agent" call="The answer">

Fixed. The quick view rendered its own `<RecoilRoot>` (through `<Providers>`), so its button wrote to a second cart that nothing on the page reads. It now renders in the page's root: one `cart` label, the click changes `cart.items`, and the badge shows 1. Where a component needs a root for its story or its test, the wrapper belongs there, not in the component; a nested `<RecoilRoot override={false}>` is the way to keep one that must stay.

</HubStep>
</HubSession>

## What made it quick {#why}

- **A label with a number.** `cart#2` in `status` said, before any click, that two roots each hold a cart. Without it, the agent sees one cart that never changes.
- **An event, or none.** The click changed `cart#2` and not `cart`: the action reached a state, just not the one the page reads.
- **No guessing from the screen.** The badge at 0 fits a dozen causes; the session fits one.

<p class="next">Next <a href="/libraries/recoil/reference">rocket-state/adapters/recoil</a></p>
