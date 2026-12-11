---
title: A Zustand sign-out that kept a coupon, found by an agent step by step
description: A worked session in which a coding agent finds a reset that merged instead of replacing, with status, wait_for_event and get_state, fixes the store and checks the fix by its origin reset.
---

# A sign-out, found step by step

<p class="lede">A bug that no screenshot explains: after one user signs out, the next one checks out with the last user's coupon. Here is the whole session an agent ran to find it, tool by tool, with what each tool returned for the real store.</p>

The app keeps the session and the cart in one store, and signs out by setting it back to its first state:

```ts
import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';

interface Shop {
  user: string | null;
  items: string[];
  coupon?: string;
  signIn: (user: string) => void;
  add: (item: string) => void;
  applyCoupon: (code: string) => void;
  signOut: () => void;
}

const initialState: Pick<Shop, 'user' | 'items'> = { user: null, items: [] };

export const useShop = create<Shop>()(
  devtools(
    zustandReporter({ identify: 'Shop' })((set) => ({
      ...initialState,
      signIn: (user) => set({ user }, false, 'session/signedIn'),
      add: (item) => set((shop) => ({ items: [...shop.items, item] }), false, 'cart/add'),
      applyCoupon: (code) => set({ coupon: code }, false, 'coupon/applied'),
      signOut: () => set(initialState, false, 'session/signedOut'),
    })),
  ),
);
```

The store reports as `Shop`, the session is on in development, and the agent has the server. What follows is the session.

<HubSession>
<HubStep who="you" call="The prompt">

"After one user signs out, the next one still has the last user's coupon. Find out why, and fix it."

</HubStep>
<HubStep who="rocket-state" call="status">

The agent's first call: is the app connected, what does it report, and where is now. It keeps the `cursor`.

```json
{
  "running": true,
  "url": "http://127.0.0.1:49559",
  "appsReportTo": "http://127.0.0.1:49559/events",
  "connected": true,
  "app": "Orbit Supply",
  "sessionStarted": "2026-12-11T18:22:10.199Z",
  "lastReportReceived": "2026-12-11T18:22:10.207Z",
  "cursor": "47650078442-47650078441001",
  "eventsHeld": 1,
  "eventLimit": 100,
  "eventsDroppedOverLimit": 0,
  "eventsNeverReceived": 0,
  "unchangedReportsNotStored": 0,
  "errorEvents": 0,
  "labels": [
    {
      "label": "Shop",
      "source": "zustand",
      "events": 1,
      "msSinceLastChange": 35
    }
  ],
  "labelledPods": [
    "Shop"
  ]
}
```

</HubStep>
<HubStep who="browser" call="click" detail='"Sign in", "Add a fuel cell", "Apply ORBIT10", "Sign out"'>

It plays the user who leaves a coupon behind: signs in, fills the cart, applies a coupon and signs out.

</HubStep>
<HubStep who="rocket-state" call="wait_for_event" detail='since: "47650078442-47650078441001", settleMs: 300'>

Everything that happened since the cursor, collected until 300 ms passed with nothing new: four clicks, one call.

```json
{
  "events": [
    {
      "id": 47650078441002,
      "msSinceSessionStart": 45,
      "type": "zustand/Shop",
      "action": {
        "type": "session/signedIn"
      },
      "changed": [
        "Shop.user"
      ]
    },
    {
      "id": 47650078441003,
      "msSinceSessionStart": 76,
      "type": "zustand/Shop",
      "action": {
        "type": "cart/add"
      },
      "changed": [
        "Shop.items[0]"
      ]
    },
    {
      "id": 47650078441004,
      "msSinceSessionStart": 107,
      "type": "zustand/Shop",
      "action": {
        "type": "coupon/applied"
      },
      "changed": [
        "Shop.coupon"
      ]
    },
    {
      "id": 47650078441005,
      "msSinceSessionStart": 138,
      "type": "zustand/Shop",
      "action": {
        "type": "session/signedOut"
      },
      "changed": [
        "Shop.user",
        "Shop.items[0]"
      ]
    }
  ],
  "cursor": "47650078442-47650078441005",
  "timedOut": false
}
```

</HubStep>
<HubStep who="agent" call="What the events say">

Every click reached the store, each under its name. `coupon/applied` changed `Shop.coupon`. `session/signedOut` changed `Shop.user` and `Shop.items[0]`, and nothing else: the sign-out never touched the coupon. The store has no `origin: "reset"` on that event either, so it was not put back to its first state: it was written over, field by field.

</HubStep>
<HubStep who="rocket-state" call="get_state" detail='path: "Shop"'>

The state now, to be sure: signed out, the cart empty, and the coupon still there.

```json
{
  "cursor": "47650078442-47650078441005",
  "path": "Shop",
  "state": {
    "user": null,
    "items": [],
    "signIn": {
      "__type": "Function",
      "value": "signIn"
    },
    "add": {
      "__type": "Function",
      "value": "add"
    },
    "applyCoupon": {
      "__type": "Function",
      "value": "applyCoupon"
    },
    "signOut": {
      "__type": "Function",
      "value": "signOut"
    },
    "coupon": "ORBIT10"
  }
}
```

</HubStep>
<HubStep who="editor" call="edit" detail="src/store/shop.ts">

`set(initialState)` merges `initialState` into the state, and `initialState` has no `coupon`: a field added after the store was made survives it. The sign-out now replaces the state with the very one the store was made with:

```ts
import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';

interface Shop {
  user: string | null;
  items: string[];
  coupon?: string;
  signIn: (user: string) => void;
  add: (item: string) => void;
  applyCoupon: (code: string) => void;
  signOut: () => void;
}

export const useShop = create<Shop>()(
  devtools(
    zustandReporter({ identify: 'Shop' })((set, _get, store) => ({
      user: null,
      items: [],
      signIn: (user) => set({ user }, false, 'session/signedIn'),
      add: (item) => set((shop) => ({ items: [...shop.items, item] }), false, 'cart/add'),
      applyCoupon: (code) => set({ coupon: code }, false, 'coupon/applied'),
      // Replaced, not merged: every field the first state did not have goes
      signOut: () => set(store.getInitialState(), true, 'session/signedOut'),
    })),
  ),
);
```

</HubStep>
<HubStep who="rocket-state" call="wait_for_event" detail='since: "47650078443-47650078441006", action: "signedOut", detail: "changes", settleMs: 300'>

After the reload (a new session, whose events the server numbers on from the last), the same four clicks, and only the sign-out this time, with what it changed:

```json
{
  "events": [
    {
      "id": 47650078441010,
      "msSinceSessionStart": 135,
      "type": "zustand/Shop",
      "origin": "reset",
      "action": {
        "type": "session/signedOut"
      },
      "changes": [
        {
          "path": "Shop.user",
          "before": "ada",
          "after": null
        },
        {
          "path": "Shop.items[0]",
          "before": "fuel-cell"
        },
        {
          "path": "Shop.coupon",
          "before": "ORBIT10"
        }
      ]
    }
  ],
  "cursor": "47650078443-47650078441010",
  "timedOut": false
}
```

</HubStep>
<HubStep who="agent" call="The answer">

The sign-out merged the first state into the store, so `coupon`, which the first state never had, stayed for the next user. It now replaces the state with `store.getInitialState()`. Checked: the sign-out is marked `origin: "reset"`, and `Shop.coupon` is among what it removed.

</HubStep>
</HubSession>

## What made it quick {#why-it-worked}

- **A name on every write.** Four clicks read as four writes, and the one to look at is `session/signedOut`, found by its name.
- **What a write did not change.** The list names every path a write changed, so a field missing from it is an answer: the sign-out never touched the coupon.
- **`origin: "reset"`**, which says the store went back to its very first state, rather than to something that looks like it. Its absence before the fix, and its presence after, are the proof.
- **`settleMs`**: one call returned all four clicks.

The same loop finds the bugs of the other pages: a [hydration that wrote over a click](/libraries/zustand/persist-and-reset#async), a [hydration that restored nothing](/libraries/zustand/persist-and-reset#nothing-restored), a [write that changed nothing](/libraries/zustand/what-the-agent-reads#nothing-changed). Every tool, in full: [The loop and the tools](/agent/loop#tools).

<p class="next">Next <a href="/libraries/zustand/reference">rocket-state/adapters/zustand</a></p>
