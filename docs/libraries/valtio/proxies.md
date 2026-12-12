---
title: Several Valtio proxies, labels and components
description: How the MCP server shows several Valtio proxies, a proxy inside another, a proxy made in a component or made twice by React's StrictMode, and a report that ends.
---

# Proxies, labels and components

<p class="lede">A label is the name the agent asks for, and it always shows one proxy: the one your app is using. Several proxies each get one; a proxy inside another can have its own as well; a proxy made in a component reports while it is mounted, and says so when it goes.</p>

## Several proxies {#several}

Report each proxy under a name of its own. They all report to the one session, beside the stores of any other library and Rocket State's pods, and the agent reads each by its label:

```ts
import { proxy } from 'valtio';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';

export const cart = proxy({ items: [] as string[] });
export const ui = proxy({ cartOpen: false, theme: 'dark' });

reportValtioProxy(cart, { identify: 'Cart' });
reportValtioProxy(ui, { identify: 'Ui' });
```

- **One click, every proxy it wrote**: one event for each proxy the turn changed.
- **`status` lists every label**, with its source, how many events it has, and how long since it changed.
- **`only` and `except`**, options of the session, keep a whole proxy in or out by its label, matched whole: `rocketStateMcp.enable({ except: ['Ui'] })`.

## A proxy inside another {#nested}

A proxy placed inside another is part of it: a write to it is a change of the outer label. Reported under a name of its own as well, it is shown twice, and one write is an event of each:

```ts
import { proxy } from 'valtio';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';

export const cart = proxy({ items: [] as string[] });
export const shop = proxy({ cart, open: true });

reportValtioProxy(shop, { identify: 'Shop' });
reportValtioProxy(cart, { identify: 'Cart' });
```

<HubRows tool="list_events" call='detail: "changes"' caption="cart.items.push('fuel-cell')">
<HubRow type="valtio/Shop" changes='Shop.cart.items[0] → "fuel-cell"' />
<HubRow type="valtio/Cart" changes='Cart.items[0] → "fuel-cell"' />
</HubRows>

That is worth it when the agent works on the inner state alone, and is shorter to read. Otherwise the outer label is enough.

## Report the proxy `proxy()` made {#report-the-root}

A nested object reached through a proxy is a proxy as well, but only for as long as it is there: `cart.items = []` puts a new array, a new proxy, in its place. A report of the old one hears nothing more, and goes on showing what it held:

```ts
import { proxy } from 'valtio';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';

export const cart = proxy({ items: ['fuel-cell'] });

// Hears nothing once `cart.items = []` replaces the list
reportValtioProxy(cart.items, { identify: 'Items' });
// Hears every change, whatever is replaced inside it
reportValtioProxy(cart, { identify: 'Cart' });
```

After `cart.items = []` and `cart.items.push('antenna')`:

<HubResult tool="get_state" open="state" result='{"cursor":"56892330568-56892330567004","state":{"Items":["fuel-cell"],"Cart":{"items":["antenna"]}}}'>
<template #Items>The list that was replaced, as it was then: no event since.</template>
<template #Cart>The proxy <code>proxy()</code> made: both changes were events, and it holds the list in use.</template>
</HubResult>

To show one part of a proxy under a label, report the proxy `proxy()` made, and choose the part with [`select`](/libraries/valtio/options#select): it reads the part wherever it is now.

## In a component {#in-a-component}

A proxy made in a component lives as long as the component. Report it in an effect: the function `reportValtioProxy()` returns is the effect's clean-up, so the report ends when the component unmounts.

```tsx
import React, { useEffect, useState } from 'react';
import { proxy, useSnapshot } from 'valtio';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';

export function SignUpForm() {
  const [form] = useState(() => proxy({ email: '', accepted: false }));
  useEffect(() => reportValtioProxy(form, { identify: 'SignUpForm' }), [form]);
  const { email } = useSnapshot(form);
  return <input value={email} onChange={(event) => (form.email = event.target.value)} />;
}
```

- **Under React's StrictMode** the `useState` initializer runs twice, and two proxies may be reported under the one label. The label shows the one that changes, which is the one your component uses: React 19 keeps the first, React 18 the second, and the label follows whichever is written to.
- **A component used several times at once** needs a label per instance (``identify: `Row ${id}` ``): two mounted proxies under one label overwrite each other, and the label shows the one that changed last.
- **Effects run after the render**, so the agent sees a component's proxy from its first commit on.

## Two proxies under one label {#one-label}

The server keeps one value per label. When two proxies report under one, the label shows the one **reported or changed last**, and the other goes quiet until it changes. In development, the first time a label is taken this way while a session is on, the console says so:

```text
Rocket State: two stores are reported as "Counter" (valtio, then valtio); the server shows the one
that changed last. Give each its own label, or stop reporting the one not in use. (Under React's
StrictMode, a store made in a useState initializer is made twice.)
```

Once per label, for the first three labels of a program, then once that more are not listed. With no session on it says nothing; if two stores still share the label when a session starts, it says so then. When the two come from two different libraries, `status` also warns under the label. Only the proxy that holds the label ends it as it stops: stopping the quiet one tells the server nothing.

## Ending a report {#ending}

The function `reportValtioProxy()` returned ends the report: it stops listening to the proxy, which goes on working as before. While a session is on, the agent is told the label ended:

<HubRows tool="list_events" call='since: "…"'>
<HubRow type="valtio/Shop" flag="ended" />
</HubRows>

`get_state` no longer shows the label, and answers a path of it with `ended`; `status` says when:

<HubResult tool="get_state" call='path: "Shop.open"' result='{"cursor":"44566749849-44566749848008","path":"Shop.open","ended":"\"Shop\" ended at event 44566749848008: its report was stopped (a store disconnected, a component unmounted), so it holds no state now. A new report under that label brings it back."}'>
<template #ended>Since which event, and why there is nothing at the path.</template>
</HubResult>

- **A promise that settles after the end** reports nothing.
- **Calling it twice** is the same as once.
- **When to call it**: when a proxy is thrown away while the program goes on (a component's, a test's, a request's on a server), so that the agent is not shown a proxy nobody uses.

## A session that starts later {#later}

A proxy reported while no session is on is read by none: nothing is sent, no snapshot is taken. When a session starts, it is told at once what every reported proxy holds by then, and every change after that is an event. The proxy's changes before the session are not kept: the session starts from the state as it is.

<p class="next">Next <a href="/libraries/valtio/options">Choose what is reported</a></p>
