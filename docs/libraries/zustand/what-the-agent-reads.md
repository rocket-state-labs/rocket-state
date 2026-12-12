---
title: What the agent reads of a Zustand store
description: The state under its label, the store's functions by their names, every write with the name its set was given, slices, a listener that writes, and a write that changed nothing, as the MCP server returns them.
---

# Writes, names and state

<p class="lede">Your agent reads a Zustand store without a screen: what the store holds, which write came next, the name you gave it, and what it changed. Every example on this page is what the server returned for a real store.</p>

## The state, under its label {#state}

The label you give the reporter, `identify`, is the store's name in the session. `get_state` returns the store's whole state under it, beside every other store and pod of the app, and `status` lists the label with its source, `zustand`:

<HubResult tool="get_state" open="state" result='{"cursor":"31967660470-31967660469005","state":{"Shop":{"items":[],"coupon":"ORBIT10","add":{"__type":"Function","value":"add"},"applyCoupon":{"__type":"Function","value":"applyCoupon"}}}}'>
<template #Shop>The store's state, as <code>getState()</code> returns it. Its functions are written as their names, <code>{ "__type": "Function", "value": "add" }</code>, and never called: the agent sees which actions the store has.</template>
</HubResult>

- **A path reads as code writes it**: `Shop.items[0]`. `get_state` takes one back, `{ path: "Shop.items" }`, and `paths` for several at once.
- **The store is shown as soon as it is made.** Its first event is what it holds then, and changes the whole label. A session that starts later is told at once what every connected store holds.
- **A large state still fits.** Every result that returns state or events has a budget (24,000 characters unless the agent asks for more): long lists and strings are cut and say by how much, a state too deep is shown less deep, and one too large comes back as an outline of its labels. `find_in_state` finds a key or a value anywhere in it.
- **Values JSON cannot hold arrive tagged**: a `Map`, a `Set`, a `Date`, a function, a promise, an `Error`. [The tags](/agent/events#tags).
- **A state that is not an object** (a store of a number, `create(() => 0)`) is reported as it is: `Score` is `3`.

## Every write, with its name {#names}

Each write that changes the store is an event, `zustand/<label>`, with what it changed. Its `action` is the name the write was given: the third argument of `set`, as `devtools` takes it. One click on each of four buttons:

<HubRows tool="wait_for_event" call='detail: "changes", settleMs: 100'>
<HubRow type="zustand/Shop" action='{ type: "cart/add" }' changes='Shop.items[0] → "fuel-cell"' />
<HubRow type="zustand/Shop" changes='Shop.coupon null → "ORBIT10"' />
<HubRow type="zustand/Shop" action='{ type: "cart/emptied", by: "checkout" }' changes='Shop.items[0] "fuel-cell" → removed' />
<HubRow type="zustand/Shop" action='{ type: "coupon/applied" }' />
</HubRows>

| The write | Its action |
| :-- | :-- |
| `set(partial, false, 'cart/add')` inside a function of the store | `{ type: "cart/add" }` |
| `set(partial)` with no name | None. Nothing is guessed |
| `setState(partial, false, { type: 'cart/emptied', by: 'checkout' })` | The object as it was given, every field kept |
| `useShop.setState(partial, false, 'coupon/applied')` from a component, outside the store | `{ type: "coupon/applied" }`: the reporter reads `store.setState` too |
| `dispatch(action)` of the `redux` middleware | The action dispatched: [`redux`](/libraries/zustand/middlewares#redux) |

```ts
import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';

interface Shop {
  items: string[];
  coupon: string | null;
  add: (item: string) => void;
  applyCoupon: (code: string) => void;
}

export const useShop = create<Shop>()(
  devtools(
    zustandReporter({ identify: 'Shop' })((set) => ({
      items: [],
      coupon: null,
      add: (item) => set((shop) => ({ items: [...shop.items, item] }), false, 'cart/add'),
      // No name: reported with no action
      applyCoupon: (code) => set({ coupon: code }),
    })),
  ),
);

// From outside the store, with a name and with a whole action
useShop.setState({ items: [] }, false, { type: 'cart/emptied', by: 'checkout' });
useShop.setState({ coupon: 'ORBIT10' }, false, 'coupon/applied');
```

- **Name the writes you want to find.** The agent filters by name: `wait_for_event({ action: "cart/" })` waits for the cart's writes and nothing else. A write with no name is still reported, with what it changed.
- **The Redux DevTools extension may show a name the agent does not.** Zustand's `devtools` may make up a name from the call stack for a write given none (the caller's name, or `anonymous`), and sends it to the extension only. The agent is never handed a guess.
- **Zustand's types take the name where `devtools` is in the chain.** Without it, TypeScript refuses a third argument to `set`, though the reporter would read it.
- **A list of events shows three levels of an action**, so `{ type, by }` and a payload's fields read at a glance; `get_event` shows all of it.

## Slices {#slices}

The slices pattern makes one store of several functions, each handed the same `set`. Each slice names its own writes, and each write is reported with its name, under the one label:

```ts
import { create, type StateCreator } from 'zustand';
import { devtools } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';

interface CartSlice {
  items: string[];
  add: (item: string) => void;
}
interface UserSlice {
  user: string;
  rename: (user: string) => void;
}
type Shop = CartSlice & UserSlice;

const createCartSlice: StateCreator<Shop, [['zustand/devtools', never]], [], CartSlice> = (set) => ({
  items: [],
  add: (item) => set((shop) => ({ items: [...shop.items, item] }), false, 'cart/add'),
});

const createUserSlice: StateCreator<Shop, [['zustand/devtools', never]], [], UserSlice> = (set) => ({
  user: 'ada',
  rename: (user) => set({ user }, false, 'user/renamed'),
});

export const useShop = create<Shop>()(
  devtools(
    zustandReporter({ identify: 'Shop' })((...creatorArguments) => ({
      ...createCartSlice(...creatorArguments),
      ...createUserSlice(...creatorArguments),
    })),
  ),
);
```

<HubRows tool="wait_for_event" call='detail: "changes"'>
<HubRow type="zustand/Shop" action='{ type: "cart/add" }' changes='Shop.items[0] → "fuel-cell"' />
<HubRow type="zustand/Shop" action='{ type: "user/renamed" }' changes='Shop.user "ada" → "grace"' />
</HubRows>

The reporter goes around the function that joins the slices, not around each slice: one store, one reporter, one label. A prefix in each name (`cart/`, `user/`) tells the agent which slice wrote, and lets it filter by slice.

## In the order the store changed {#order}

Zustand calls a store's listeners inside `set`. A listener of your own that writes to the store from there makes its change before the first write has returned; each is reported with its own name, in the order the store took them. A listener that suggests a fuel line after the first item:

<HubRows tool="wait_for_event" call='detail: "changes"'>
<HubRow type="zustand/Cart" action='{ type: "cart/add" }' changes='Cart.items[0] → "fuel-cell"' />
<HubRow type="zustand/Cart" action='{ type: "cart/suggested" }' changes='Cart.items[1] → "fuel-line"' />
</HubRows>

The reporter listens from the moment the store is made, so Zustand tells it first, and every state is reported once. [`reportZustandStore()`](/libraries/zustand/reference#reportzustandstore), connected to a store that has listeners already, is told after them: when one of those writes, the first state is replaced before it hears of it, and the agent reads the later one, once.

## A write that changed nothing {#nothing-changed}

Zustand tells its listeners of a write whenever `set` makes a new object, even one that holds the same values. What the agent gets depends on whether it was named:

<HubRows tool="wait_for_event" call='detail: "changes"'>
<HubRow type="zustand/Cart" action='{ type: "cart/refreshed" }' />
</HubRows>

- **A named write that changed nothing is an event**, with no `changes`: it reached the store, and that it changed nothing often answers the question.
- **A write with no name that changed nothing is not stored as an event.** `status` counts it under the label instead, `unchangedRepeats`, with when it last came.
- **A `set` that returns the very state it was given** (`set((state) => state)`, or a function that changed the state in place and returned it) makes Zustand tell no listener at all: there is no event, as there is no render. A change made in place shows with the next write that makes a new object, under that write's name.

An action that never reached the store leaves no event, and `status` says whether the app is connected, so the agent tells a click that did nothing from a click that went nowhere.

## No errors, no stack {#no-errors}

A Zustand store has no failed write to report: `set` itself throws nothing, and what throws is your own code (an action that throws before it calls `set`, a listener called inside it), which reaches your app as before. [`reportErrors()`](/agent/errors#reporterrors) reports what nothing catches. And the events carry no stack: the name of a write is what tells the agent where it came from, as it tells you. Where a change came from that no write of yours made, the reporter says: [Hydration and resets](/libraries/zustand/persist-and-reset).

<p class="next">Next <a href="/libraries/zustand/middlewares">Among your middlewares</a></p>
