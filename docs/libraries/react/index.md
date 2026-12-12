---
title: React's own state, read by your coding agent
description: Report useState, useReducer, useMemo, useActionState, useOptimistic and any committed value to the Rocket State MCP server, so a coding agent reads your components' state, every action and the component that made each change, with no state library at all.
---

# React's own state, read by your coding agent

<p class="lede">No state library? Nothing to add but a label. Import <code>useState</code>, <code>useReducer</code> and <code>useMemo</code> from one entry, give each one more argument, and the coding agent driving your app reads your components' state: every value as React commits it, every action a reducer applied, and, on React 19.1 and later in development, the component whose click made each change. React 16.8 to 19, every stable release.</p>

<HubHero library="react" lines="react" imports="useState, useReducer, useMemo, useReport" fact="Drop-in hooks" fact-text="Without a label, each hook is React's own: it takes the same arguments and returns the same result." />

## An agent at work on a React app {#watch}

<div class="rs-visual vp-raw rs-bay">
<AgentScene library="react" />
</div>

Two sessions on one app with no state library: the cart in a `useReducer`, the total in a `useMemo`. In the first, the cart badge stays at 0: the agent clicks, reads that `AddButton` dispatched `addItem` and that `Cart.items` has one item, and so knows the fault is in the badge, which copied the count into a `useState` of its own. In the second, it adds a coupon to the reducer and checks it in the running app: `CouponForm` dispatched `applyCoupon`, and `Total` went from 40 to 36. Neither answer is on the screen. Both are in the hooks.

## A cart that empties itself {#drawer}

<ReactAgentReplay />

Closing the cart drawer empties the cart, and nothing on screen says why. The hook can: one event names the component that dispatched (`DrawerHeader`), the action it dispatched (`drawerClosed`), and the two things that one action changed, the drawer and the cart. A reducer with no case for an action, whose `default` hands back the initial state, does exactly that. React's own documentation writes the `default` of a reducer to throw for this reason; the agent finds the one that does not.

## What the agent reads {#what-it-reads}

Every commit that changed a hook's value is an event. This one is a click whose handler dispatched twice, as `npx rocket-state mcp` returned it:

<HubResult tool="wait_for_event" call='since: "10839129366-10839129365003", detail: "changes"' open="events.0" result='{"events":[{"id":10839129365004,"msSinceSessionStart":53,"type":"useReducer/Cart","origin":"AddButton","action":{"batched":[{"type":"added","item":"fuel-cell"},{"type":"added","item":"antenna"}]},"changes":[{"path":"Cart[0]","after":"fuel-cell"},{"path":"Cart[1]","after":"antenna"}]},{"id":10839129365005,"msSinceSessionStart":53,"type":"useMemo/Total","changes":[{"path":"Total","before":0,"after":80}]}],"cursor":"10839129366-10839129365005","timedOut":false}'>
<template #type>The hook and the label you gave it: <code>useReducer/Cart</code>.</template>
<template #origin>The component that created the button whose handler dispatched, as React's owner stack names it.</template>
<template #action>Both actions React applied in the render it committed, in order. One action is written as it is.</template>
<template #changes>Every path that changed, with its value before and after. A side that is missing did not exist.</template>
</HubResult>

The `useMemo` labelled `Total` follows in the same commit, 0 to 80. The same server reads every other library and Rocket State's own pods, with the same eight tools. What the agent can read of React's hooks:

<Cards>
<Card title="State, actions and origins" href="/libraries/react/what-the-agent-reads">Every value under its label, the actions a reducer applied, and the component whose click made each change.</Card>
<Card title="Commits, not renders" href="/libraries/react/lifecycle">StrictMode, Suspense, transitions and a hidden Activity: what React throws away is never reported.</Card>
<Card title="Any value with useReport" href="/libraries/react/use-report">A context, a transition's isPending, a data-fetching hook's result, a class component's state.</Card>
<Card title="Forms and optimistic updates" href="/libraries/react/forms">useActionState's fields and pending state, and useOptimistic's update, settled or rolled back.</Card>
</Cards>

## Three steps {#three-steps}

**1. The hooks get a label**, as one more, last argument. Import them from the adapter in place of React:

```tsx
import React from 'react';
import { useReducer, useState } from 'rocket-state/adapters/react';

type CartAction = { type: 'added'; item: string };

function cartReducer(items: string[], action: CartAction): string[] {
  return [...items, action.item];
}

export function Cart() {
  const [items, dispatch] = useReducer(cartReducer, [], { identify: 'Cart' });
  const [coupon, setCoupon] = useState('', { identify: 'Coupon' });
  return (
    <section>
      <button onClick={() => dispatch({ type: 'added', item: 'fuel-cell' })}>Add a fuel cell</button>
      <button onClick={() => setCoupon('ORBIT10')}>Apply ORBIT10</button>
      <p>
        {items.length} items, coupon {coupon || 'none'}
      </p>
    </section>
  );
}
```

**2. The app turns the session on**, in development:

```ts
import { rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}
```

**3. The agent gets the server.** It ships in the package; your agent's client starts it:

```bash
claude mcp add rocket-state -- npx rocket-state mcp
```

Then ask the agent about your app. Cursor, Codex and every other MCP client connect the same way: [Connect your hooks](/libraries/react/setup#agent).

<p class="next">Next <a href="/libraries/react/setup">Connect your hooks</a></p>
