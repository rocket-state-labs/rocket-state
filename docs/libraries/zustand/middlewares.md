---
title: Where the reporter goes among Zustand's middlewares
description: zustandReporter() beside devtools, persist, immer, subscribeWithSelector, combine and redux - where to put it, and what the agent reads in each place, before and after.
---

# Among your middlewares

<p class="lede">One rule: the reporter goes around the function that makes your state, inside every other middleware. There it sees each write with its name, and it is listening before <code>persist</code> restores storage. Each middleware below, with what the agent reads in the right place and in the wrong one.</p>

```ts
import { create } from 'zustand';
import { devtools, persist, subscribeWithSelector } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';
import { zustandReporter } from 'rocket-state/adapters/zustand';

interface Cart {
  items: string[];
  add: (item: string) => void;
}

export const useCart = create<Cart>()(
  devtools(
    subscribeWithSelector(
      persist(
        immer(
          // Innermost: around the function that makes the state
          zustandReporter({ identify: 'Cart' })((set) => ({
            items: [],
            add: (item) => set((cart) => void cart.items.push(item), false, 'cart/add'),
          })),
        ),
        { name: 'cart' },
      ),
    ),
  ),
);
```

| Middleware | Where the reporter goes | In the other place |
| :-- | :-- | :-- |
| `devtools` | Inside | With the Redux DevTools extension installed, no change has an action |
| `persist` | Inside | A hydration has no origin: it reads as a change like another |
| `immer` | Either side | The same |
| `subscribeWithSelector` | Either side | The same |
| `combine` | Outside: `combine(...)` goes inside the reporter, whole | The state is reported without `combine`'s part until the first change |
| `redux` | Outside: `redux(...)` goes inside the reporter | None: `redux` takes a reducer, not a function that makes state |

Whatever the place, every change is reported: the wrong place costs what a change says, never the change.

## `devtools` {#devtools}

`devtools` sends each write's name to the Redux DevTools extension, and when the extension is installed, it hands the middlewares outside it a `set` that no longer carries the name. Inside it, the reporter reads the name before `devtools` takes it; outside it, the name is gone. Both stores below have the extension installed:

<HubCompare before="Outside devtools" after="Inside devtools">
<template #before>
<HubRow type="zustand/Outside" changes='Outside.items[0] → "fuel-cell"' note="no action" />
</template>
<template #after>
<HubRow type="zustand/Inside" action='{ type: "cart/add" }' changes='Inside.items[0] → "fuel-cell"' />
<HubRow type="zustand/Inside" action='{ type: "cart/emptied" }' changes='Inside.items[0] "fuel-cell" → removed' />
</template>
</HubCompare>

Inside, the extension still gets every name as before: the reporter passes each write on as it was given, the name included. And `useCart.setState(partial, false, 'cart/emptied')` from a component keeps its name too, because the reporter reads `store.setState` as well as the `set` your functions are handed.

## `persist` {#persist}

Inside `persist`, the reporter is listening before the store is hydrated, so it tells the hydration from your writes: the change `persist` makes is marked `origin: "persist"`. Outside it, a hydration is one more change with no action, which the agent cannot tell from a write with no name. The same store, the same storage, which answers after a click:

<HubCompare before="Outside persist" after="Inside persist">
<template #before>
<HubRow type="zustand/Cart" changes='Cart.items[0] → "antenna"' note="no origin" />
</template>
<template #after>
<HubRow type="zustand/Cart" action='{ type: "cart/add" }' changes='Cart.items[0] → "fuel-cell"' />
<HubRow type="zustand/Cart" flag="origin: persist" changes='Cart.items[0] "fuel-cell" → "antenna"' />
</template>
</HubCompare>

Everything `persist` does, and what the agent reads of each: [Hydration and resets](/libraries/zustand/persist-and-reset).

## `immer` {#immer}

`immer` turns a `set` that writes to a draft into the `set` Zustand takes, and passes the name on. The reporter goes on either side of it, and a draft write keeps its name:

<HubRows tool="wait_for_event" call='detail: "changes"'>
<HubRow type="zustand/Drafts" action='{ type: "cart/add" }' changes='Drafts.items[0] → "fuel-cell"' />
</HubRows>

What is reported is the state Immer produced, never the draft.

## `subscribeWithSelector` {#subscribewithselector}

It changes how your listeners subscribe, not how the store writes. The reporter goes on either side, and your listeners of a slice are called as before: in the run below, `subscribe((cart) => cart.items.length, ...)` heard `1` once, and the agent read the write that made it.

<HubRows tool="wait_for_event" call='detail: "changes"'>
<HubRow type="zustand/Selected" action='{ type: "cart/add" }' changes='Selected.items[0] → "antenna"' />
</HubRows>

## `combine` {#combine}

`combine(initialState, create)` joins a state you hand it to the one its function makes, after that function returns. Put the whole `combine(...)` inside the reporter, so the reporter sees the state joined:

```ts
import { create } from 'zustand';
import { combine, devtools } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';

export const useBears = create(
  devtools(
    zustandReporter({ identify: 'Bears' })(
      combine({ bears: 0 }, (set) => ({
        increase: () => set((state) => ({ bears: state.bears + 1 }), false, 'bears/increase'),
      })),
    ),
  ),
);
```

<HubRows tool="wait_for_event" call='detail: "changes"'>
<HubRow type="zustand/Bears" changes='Bears → { bears: 0, increase: { __type: "Function", value: "increase" } }' note="as it is made" />
<HubRow type="zustand/Bears" action='{ type: "bears/increase" }' changes="Bears.bears 0 → 1" />
</HubRows>

Inside `combine`, around its second argument, the reporter would see the state before `combine` adds `{ bears: 0 }` to it: the store's first report would lack `bears` until the first change. No type needs giving: the store's type is inferred through the reporter.

## `redux` {#redux}

The `redux` middleware gives a store a reducer and `dispatch`, and hands each action it dispatches to `set` as the write's name. Put `redux(...)` inside the reporter, and every action reaches the agent as it was dispatched, every field kept:

```ts
import { create } from 'zustand';
import { devtools, redux } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';

type CounterAction = { type: 'count/added'; by: number } | { type: 'count/reset' };

const counterReducer = (state: { count: number }, action: CounterAction) =>
  action.type === 'count/added' ? { count: state.count + action.by } : { count: 0 };

export const useCounter = create(
  devtools(zustandReporter({ identify: 'Counter' })(redux(counterReducer, { count: 0 }))),
);

useCounter.dispatch({ type: 'count/added', by: 5 });
```

<HubRows tool="wait_for_event" call='detail: "changes"'>
<HubRow type="zustand/Counter" action='{ type: "count/added", by: 5 }' changes="Counter.count 0 → 5" />
</HubRows>

`redux` hands the action to `set` from Zustand 3.6.6 on; before, its changes have no action. `dispatch` is a function of the state, and is shown as its name, `{ "__type": "Function", "value": "dispatch" }`.

## Another middleware {#other}

A middleware of your own, or of another library, takes the same rule: put the reporter inside it.

- **A middleware that passes `set`'s arguments on as they came** (as `persist`, `immer` and `subscribeWithSelector` do) keeps every name, wherever the reporter is.
- **A change it makes with a `set` of its own**, not the one your functions are handed, has no action: the reporter names only what your code named. `devtools` jumping to an earlier state from the extension is reported that way, as a change with no action and no origin.
- **One outside the reporter that puts a `store.setState` of its own on the store after the store is made** (as `devtools` did before Zustand 3.6.6) stands in front of the reporter's: a `store.setState()` through it keeps its name only if it passes the name on.

<p class="next">Next <a href="/libraries/zustand/persist-and-reset">Hydration and resets</a></p>
