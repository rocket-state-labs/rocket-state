---
title: Connect your Valtio proxy
description: Report a Valtio proxy with reportValtioProxy(), turn the session on with rocketStateMcp, connect your coding agent, and try it on a live proxy in the page.
---

# Connect your proxy

<p class="lede">One line beside your proxy and one in your app's entry, both in development only. Below, the real Valtio runs in this page with the real adapter: press its buttons and read what your agent would.</p>

<ValtioLiveStage />

The state on the stage, as the stage runs it (each button calls one of these functions):

```ts
import { proxy, ref } from 'valtio';
import { proxySet } from 'valtio/utils';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';

interface Coupon {
  code: string;
  percentOff: number;
}

function checkCoupon(code: string): Promise<Coupon> {
  return new Promise((resolve) => setTimeout(() => resolve({ code, percentOff: 10 }), 900));
}

export const shop = proxy({
  cart: { items: [] as string[], total: 0 },
  get itemCount(): number {
    return this.cart.items.length;
  },
  coupon: null as Promise<Coupon> | null,
  saved: proxySet<string>(),
  session: { user: null as string | null, accessToken: null as string | null },
  // A ref() is kept as it is: Valtio announces no change made inside it
  preview: ref({ zoom: 1 }),
});

reportValtioProxy(shop, { identify: 'Shop' });

export function addToCart(id: string, price: number) {
  shop.cart.items.push(id);
  shop.cart.total += price;
}

export function applyCoupon(code: string) {
  shop.coupon = checkCoupon(code);
}

export function toggleSaved(id: string) {
  if (shop.saved.has(id)) {
    shop.saved.delete(id);
  } else {
    shop.saved.add(id);
  }
}

export function signIn(user: string, accessToken: string) {
  shop.session.user = user;
  shop.session.accessToken = accessToken;
}

export function zoomPreview() {
  shop.preview.zoom += 1;
}
```

What to look for on the stage:

- **The first request carries the whole state.** The proxy is shown as soon as it is reported: its first event changes the whole label.
- **Adding to the cart is one event**, though it is two writes: the item, the total, and the getter `itemCount`, which is reported as the value it gives.
- **The coupon is a promise in the state.** It is written `{ "__type": "Promise" }` while it is pending, and a moment later the same path holds what it settled to, though Valtio announced nothing.
- **Saving is a `proxySet()`**, reported as a `Set` with its members, before and after.
- **Sign in sends a token**, and the session never gets it: the token is written `{ "__type": "Redacted" }` before it leaves the page. Pick the event and open *What the app sent*.
- **Zooming the preview makes no event.** The zoom lives in a `ref()`, inside which Valtio announces nothing. The next event that does come carries it.

## Report the proxy {#reportvaltioproxy}

`reportValtioProxy()` takes the proxy `proxy()` made, and a name for it. It reports what the proxy holds now, then every turn of mutations, and returns the function that ends the report:

```ts
import { proxy } from 'valtio';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';

export const settings = proxy({ theme: 'dark', fontSize: 14 });

export const stopReporting = reportValtioProxy(settings, { identify: 'Settings' });
```

- **The name, `identify`, is what the agent asks for**: the label of the event (`valtio/Settings`) and the start of every path (`Settings.fontSize`).
- **Report the proxy `proxy()` made, not one inside it.** `reportValtioProxy(state.items)` hears nothing more once `state.items = []` puts another array there: [why](/libraries/valtio/proxies#report-the-root).
- **Something that is not a proxy reports nothing, and throws nothing.** Valtio prints its own warning in development.
- Its one other option, `select`, chooses what of the state is reported: [Choose what is reported](/libraries/valtio/options).

## Turn the session on {#session}

The session is what your proxies report to. Turn it on once, in your app's entry, in development:

```ts
import { rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}
```

- **Before or after the proxy**, in any order. A proxy reported before the session starts is told to it as it starts, with what it holds by then.
- **`name`** is what the agent's `status` shows for the app. `port`, `host`, `lru`, `only`, `except` and `redact` are the session's other options: [the session](/agent/session#mcp-option).
- **Until it is on, the adapter sends nothing**, takes no snapshot and calls none of your functions.

**An app that has Rocket State's pods as well** turns the session on with the DevTools bridge it already uses, and leaves `rocketStateMcp` out. The proxy reports into that session, beside the pods:

```ts
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ mcp: { port: 7717 } });
}
```

## Connect your agent {#agent}

The server ships in the package as `npx rocket-state mcp`. Your agent's client starts it:

```bash
claude mcp add rocket-state -- npx rocket-state mcp
```

Cursor, Codex and any other MCP client take the same command: [Run the server, connect your agent](/agent/connect#clients). Then run your app and ask, in your own words: "Add a fuel cell to the cart and tell me what that changed." The agent calls `status`, acts in the app, and calls `wait_for_event`. How it reads the answer: [Mutations, turns and changes](/libraries/valtio/what-the-agent-reads).

## Where the proxy is made {#where}

| The proxy is made | What to do |
| :-- | :-- |
| Once, in a module | `reportValtioProxy()` beside it, as above |
| In a component, `useState(() => proxy(...))` or `useRef(proxy(...))` | Report it in an effect, whose clean-up ends the report: [In a component](/libraries/valtio/proxies#in-a-component) |
| In a module a server imports (Next.js, Remix) | The same, and turn the session on in the browser only: below |
| In a test | Nothing: with no session on, nothing is read |

**Next.js.** A module's proxy lives once on the server, shared by every request, and once in the browser. Turn the session on in the browser, and only the browser's proxy reports:

```tsx
'use client';
import React from 'react';
import { proxy, useSnapshot } from 'valtio';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';

export const cart = proxy({ items: [] as string[] });

if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
  reportValtioProxy(cart, { identify: 'Cart' });
}

export function CartBadge() {
  const { items } = useSnapshot(cart);
  return <span>{items.length}</span>;
}
```

**Valtio's own `devtools()`** and the adapter work side by side: the first sends the proxy to the Redux DevTools extension, the second to your agent. Neither changes what the other sees.

**In Node**, an app may `import` Valtio or `require` it, and Node hands each a copy of Valtio of its own. The adapter watches your proxies with the copy your app loaded, either way.

## Out of your production build {#production}

Put the report behind the same check as the session. A production build then carries nothing of Rocket State: not the adapter, not the session, not the sender.

```ts
import { proxy } from 'valtio';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';

export const cart = proxy({ items: [] as string[], total: 0 });

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
  reportValtioProxy(cart, { identify: 'Cart' });
}
```

Vite and React Native write the check their own way: [the table](/agent/production#production). What the adapter costs while it is there: [What never leaves, and what it costs](/libraries/valtio/privacy-and-cost#cost).

<p class="next">Next <a href="/libraries/valtio/what-the-agent-reads">Mutations, turns and changes</a></p>
