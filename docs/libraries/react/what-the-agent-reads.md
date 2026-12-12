---
title: What the agent reads of React's hooks
description: Every labelled hook's value as React commits it, the actions a useReducer applied in order, a set that changed nothing, and the component whose click made each change, read from React's owner stack, as the MCP server returns them.
---

# State, actions and origins

<p class="lede">Your agent reads your components' state the way you read React DevTools, without a screen and with a history: what each hook holds now, every commit that changed it, the actions a reducer applied, and the component whose click made the change. Every example on this page is what the server returned for a real app.</p>

## The state, under its labels {#state}

The label is a hook's name in the session. `get_state` returns every labelled hook's value as its last commit showed it, beside every other store and pod of the app:

<HubResult tool="get_state" open="state" result='{"cursor":"10839129366-10839129365003","state":{"Cart":[],"Coupon":"","Total":0}}'>
<template #Cart>A <code>useReducer</code>'s state, as the component has it.</template>
<template #Coupon>A <code>useState</code>'s state.</template>
<template #Total>A <code>useMemo</code>'s value: what the component worked out, as state.</template>
</HubResult>

`status` lists each label with the hook it comes from, its `source`:

```json
{
  "labels": [
    { "label": "Cart", "source": "useReducer", "events": 1, "msSinceLastChange": 5 },
    { "label": "Coupon", "source": "useState", "events": 1, "msSinceLastChange": 5 },
    { "label": "Total", "source": "useMemo", "events": 1, "msSinceLastChange": 5 }
  ]
}
```

- **A path reads as code writes it**: `Cart[0]`, `Sign-in.isPending`. `get_state` takes one back, `{ path: "Cart" }`, and `paths` for several at once.
- **A hook is shown from its first commit.** A component that rendered and was thrown away (it suspended, or a transition was overtaken) has no label yet: [Commits, not renders](/libraries/react/lifecycle).
- **A large state still fits.** Every result that returns state or events has a budget (24,000 characters unless the agent asks for more): long lists are cut and say by how much, and `find_in_state` finds a key or a value anywhere.

## `useState`: what it holds {#usestate}

Each commit that changed the state is an event, `useState/<label>`, with what changed and where the change came from. React names no cause for a `set`, so there is no action:

<HubRows tool="wait_for_event" call='detail: "changes"'>
<HubRow type="useState/Coupon" origin="CouponForm" changes='Coupon "" → "ORBIT10"' />
<HubRow type="useMemo/Total" changes="Total 80 → 72" />
</HubRows>

- **Several sets in one handler are one commit**, and one event with the state that commit shows: React batched them, and the server shows what the screen got.
- **A functional update** (`setCoupon((code) => code.trim())`) reads the same: the agent sees the state it led to.

## A set that changed nothing {#nothing-changed}

React keeps a state that is set to the same value (`Object.is`) and commits nothing for it, so nothing is reported. A click on a button that sets the coupon it already has, then the agent's wait:

<HubResult tool="wait_for_event" call='since: "10839129366-10839129365007", timeoutMs: 300' result='{"events":[],"cursor":"10839129366-10839129365007","timedOut":true}'>
<template #events>Nothing: the state is the one it was, and React committed nothing of the component.</template>
<template #timedOut>The wait ran out with no event.</template>
</HubResult>

With `status` saying the app is connected, no event after a click says that the click reached no state, or set the one there already. A Redux action that changed nothing is still an event; a React `set` that changed nothing never reaches a commit.

## `useReducer`: the actions it applied {#actions}

A reducer hook's event carries the actions React applied in the render it committed, as a Redux event carries its action. One action is written as it is; several are `{ batched }`, in the order React applied them:

<HubRows tool="wait_for_event" call='detail: "changes"'>
<HubRow type="useReducer/Cart" origin="AddButton" action='{ batched: [{ type: "added", item: "fuel-cell" }, { type: "added", item: "antenna" }] }' changes='Cart[0] → "fuel-cell", Cart[1] → "antenna"' />
</HubRows>

- **What a commit applied, not what was dispatched.** React says nowhere which actions a commit applied, and may call a reducer more than once for one action. So every call of the reducer is noted in the render that made it, and a commit lists its own render's. The reducer is called exactly as often as React calls it, never more.
- **An action that changed nothing is left out of the list**, and so is one that changed the state in place and returned the same object: React sees no change either. A commit whose actions changed nothing together reports nothing.
- **A state that comes back to a value it had** (a toggle, a counter up and down) still lists every action: they are noted as they are applied, not followed back from the result.
- **A dispatch made during render** is listed with the commit of that render.
- **A transition React applies again**, after an urgent update overtook it, is listed with every commit that applied it: [A transition overtaken](/libraries/react/lifecycle#transitions).
- **A reducer that takes no action** (`dispatch()`) reports its changes with none.

## A hundred actions at most {#actions-not-listed}

One commit lists the first hundred actions it applied, and `actionsNotListed` counts those after them. A click that dispatched 120 times:

<HubRows tool="wait_for_event" call='match: "useReducer/Cart"'>
<HubRow type="useReducer/Cart" origin="Shop" action='{ batched: [{ type: "added", item: "bolt-0" }, … "(+80 more items)"], actionsNotListed: 20 }' changes="Cart[2], Cart[3], … 120 paths" />
</HubRows>

- **`actionsNotListed: 20`**: the event holds the first hundred actions, and counts the twenty after them.
- **A result shows twenty items of any list**, then `"… (+80 more items)"`, as it does for a long state. Beyond twenty paths, `moreChanges` counts the rest.

## `useMemo`: a value worked out {#usememo}

A `useMemo` with a label reports the value it remembers, as state, when it is first committed and whenever a new one is: the derived value the screen shows, which is often what the agent should compare it with. `factory` is called exactly when React calls it, and the value is React's. With no list of dependencies (React 16.8 to 18 allow it) the value is made again on every render, and reported when it is another one.

A value worked out in render without `useMemo` (a filtered list, a total) is reported with [`useReport()`](/libraries/react/use-report).

## Where a change came from {#origin}

An event's `origin` is the component that made the call: the one that **created the element whose handler** called the setter or `dispatch`, as React's owner stack names it (`captureOwnerStack()`). A setter handed down to `AddButton`, which renders the `<button onClick={...}>`, gives `AddButton`; a `<Button>` component of a design system that renders the `<button>` gives `Button`.

```tsx
import React from 'react';
import { useState } from 'rocket-state/adapters/react';

function CouponForm({ onApply }: { onApply: (code: string) => void }) {
  // The element is created here: a click on it is a change from `CouponForm`
  return <button onClick={() => onApply('ORBIT10')}>Apply ORBIT10</button>;
}

export function Checkout() {
  const [coupon, setCoupon] = useState('', { identify: 'Coupon' });
  return (
    <>
      <CouponForm onApply={setCoupon} />
      <p>{coupon}</p>
    </>
  );
}
```

| The call | `origin` |
| :-- | :-- |
| In an element's handler (`onClick`, `onChange`, a ref callback) | The component that created the element |
| From handlers of several components, in one commit | Each once, in the order of their first call: `AddButton, Sidebar` |
| Inside `startTransition`, before any `await` | The component that created the element |
| After an `await`, in a timer, in a promise's callback | None: the owner stack is gone by then |
| In a form's `action`, which React calls itself | None |
| In an effect, or during a render | None (in an effect the owner stack names the component that rendered the effect's component, which did not make the call) |
| `useMemo`, `useReport` | None: they hold a value, nobody calls them |
| `useOptimistic`, as React drops the update | `settled`: [Forms and optimistic updates](/libraries/react/forms#settled) |

- **React 19.1 and later, in development.** `captureOwnerStack()` is React's own function there, and returns nothing in a production build; before 19.1 there is no origin and everything else is the same.
- **Only while a session is on.** Reading the stack costs a fraction of a microsecond per call, and nothing at all with no session.
- **The calls named are those since the component's last commit.** A call after which React kept the state as it was, and committed nothing, is named with the next commit: a click on `Set the same coupon`, then a change from elsewhere, names both.
- **The agent filters by it**: `list_events` and `wait_for_event` take `match: "AddButton"`, which finds the events whose origin or type holds it, in any case, and `action: "added"`, which finds a commit whose one action has that type (a `{ batched }` list has no type of its own: `match` and `label` find those).

## Values JSON cannot hold {#values}

A hook may hold anything a component can. What JSON cannot write arrives tagged, never as `{}` and never as the whole React tree:

<HubResult tool="get_state" open="state.Panel" result='{"cursor":"32319505858-32319505857001","state":{"Panel":{"badge":{"__type":"ReactElement","value":"<Badge />"},"anchor":{"__type":"DOMNode","value":"DIV#cart-anchor"},"openedAt":{"__type":"Date","value":"2026-12-11T09:30:00.000Z"},"seen":{"__type":"Set","value":["fuel-cell"]},"quantities":{"__type":"Map","value":[["fuel-cell",2]]}}}}'>
<template #badge>A React element, by its type and key. Its props and the component tree behind it are never read.</template>
<template #anchor>A DOM node, by its name and id: a portal's container, a ref's node kept in state.</template>
<template #openedAt>A <code>Date</code>, as its time.</template>
</HubResult>

A `FormData` is written as its fields, a `File` as its `name`, `size` and `type`, and a promise React's `use()` has read as its `status` and `value`. Every tag: [Values JSON cannot hold](/agent/events#tags).

<p class="next">Next <a href="/libraries/react/lifecycle">Commits, not renders</a></p>
