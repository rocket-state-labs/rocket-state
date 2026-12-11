---
title: A Legend-State write lost to loaded data, found by an agent step by step
description: A worked session in which a coding agent finds an app write overwritten by data a persistence plugin loaded from the device, with status, wait_for_event and get_event, fixes it with when() and checks the fix.
---

# A lost write, found step by step

<p class="lede">A bug that no screenshot explains: the app adds a free gift to every cart as it starts, and the gift never shows. Here is the whole session an agent ran to find it, tool by tool, with what each tool returned for the real observable.</p>

The cart is kept on the device with IndexedDB, and the app adds the gift as it starts:

```typescript
import { observable, syncState } from '@legendapp/state';
import { observablePersistIndexedDB } from '@legendapp/state/persist-plugins/indexeddb';
import { synced } from '@legendapp/state/sync';
import { reportLegendObservable } from 'rocket-state/adapters/legend-state';

const savedOnTheDevice = {
  name: 'cart',
  plugin: observablePersistIndexedDB({ databaseName: 'orbit', version: 1, tableNames: ['cart'] }),
  indexedDB: { itemID: 'cart' },
};

export const cart$ = observable(
  synced({ initial: { items: [] as string[] }, persist: savedOnTheDevice }),
);

reportLegendObservable(cart$, { identify: 'Cart', syncState: syncState(cart$) });

export function addFreeGift() {
  if (!cart$.items.peek().includes('free-gift')) {
    cart$.items.push('free-gift');
  }
}

addFreeGift();
```

The observable reports as `Cart`, with its sync state as `Cart sync`; the session is on in development, and the agent has the server. The device holds a cart from an earlier visit: a fuel cell and an antenna. What follows is the session, recorded with Legend-State 3.0.0-beta.48 and a stand-in for IndexedDB that hands back the saved cart a moment after it is asked, as IndexedDB does.

<HubSession>
<HubStep who="you" call="The prompt">

"We add a free gift to every cart when the app starts, and it never shows. Find out why, and fix it."

</HubStep>
<HubStep who="rocket-state" call="status">

The agent's first call: is the app connected, what does it report, and where is now. It keeps the `cursor`.

```json
{
  "running": true,
  "url": "http://127.0.0.1:49933",
  "appsReportTo": "http://127.0.0.1:49933/events",
  "connected": true,
  "app": "Orbit Supply",
  "sessionStarted": "2026-12-11T18:24:26.785Z",
  "lastReportReceived": "2026-12-11T18:24:26.803Z",
  "cursor": "14426351970-14426351969005",
  "eventsHeld": 5,
  "eventLimit": 100,
  "eventsDroppedOverLimit": 0,
  "eventsNeverReceived": 0,
  "unchangedReportsNotStored": 0,
  "errorEvents": 0,
  "labels": [
    {
      "label": "Cart",
      "source": "legend",
      "events": 3,
      "msSinceLastChange": 86
    },
    {
      "label": "Cart sync",
      "source": "legend",
      "events": 2,
      "msSinceLastChange": 86
    }
  ],
  "labelledPods": [
    "Cart",
    "Cart sync"
  ]
}
```

</HubStep>
<HubStep who="browser" call="reload">

The gift is added as the app starts, so the agent starts it again.

</HubStep>
<HubStep who="rocket-state" call="wait_for_event" detail='since: "14426351970-14426351969005", settleMs: 300, detail: "changes"'>

Everything since the cursor, collected until 300 ms passed with nothing new: the whole start of the app in one call.

```json
{
  "events": [
    {
      "id": 14426351969006,
      "msSinceSessionStart": 1,
      "type": "legend/Cart",
      "changes": [
        { "path": "Cart", "after": { "items": [] } }
      ]
    },
    {
      "id": 14426351969007,
      "msSinceSessionStart": 1,
      "type": "legend/Cart sync",
      "changes": [
        {
          "path": "Cart sync",
          "after": {
            "isPersistLoaded": false,
            "isLoaded": true,
            "isPersistEnabled": true,
            "isSyncEnabled": true,
            "isGetting": false,
            "isSetting": false,
            "numPendingGets": 0,
            "numPendingSets": 0,
            "pendingChanges": {}
          }
        }
      ]
    },
    {
      "id": 14426351969008,
      "msSinceSessionStart": 1,
      "type": "legend/Cart",
      "changes": [
        { "path": "Cart.items[0]", "after": "free-gift" }
      ]
    },
    {
      "id": 14426351969009,
      "msSinceSessionStart": 17,
      "type": "legend/Cart",
      "origin": "persist",
      "changes": [
        { "path": "Cart.items[0]", "before": "free-gift", "after": "fuel-cell" },
        { "path": "Cart.items[1]", "after": "antenna" }
      ]
    },
    {
      "id": 14426351969010,
      "msSinceSessionStart": 17,
      "type": "legend/Cart sync",
      "changes": [
        { "path": "Cart sync.isPersistLoaded", "before": false, "after": true }
      ]
    }
  ],
  "cursor": "14426351971-14426351969010",
  "sessionRestarted": "The app started a new session after that cursor (a reload, or enable() again): these are the events of the new session",
  "timedOut": false
}
```

</HubStep>
<HubStep who="agent" call="What the events say">

The gift was added: at 1 ms, with no origin, the app's own write put `free-gift` at `Cart.items[0]`. At 17 ms, an event marked `origin: "persist"` replaced it with the cart saved on the device, and only then did `isPersistLoaded` turn true. The app wrote into the cart before the device's copy had loaded, and the copy overwrote it.

</HubStep>
<HubStep who="rocket-state" call="get_event" detail="id: 14426351969009">

The event that removed the gift, on its own, to be sure of its origin.

```json
{
  "id": 14426351969009,
  "msSinceSessionStart": 17,
  "type": "legend/Cart",
  "origin": "persist",
  "changes": [
    { "path": "Cart.items[0]", "before": "free-gift", "after": "fuel-cell" },
    { "path": "Cart.items[1]", "after": "antenna" }
  ],
  "valueNotShown": "The whole value after this event: include: \"value\" adds it"
}
```

</HubStep>
<HubStep who="editor" call="edit" detail="src/state/cart.ts">

The gift waits for the device's copy, then goes into the cart it loaded:

```typescript
import { observable, syncState, when } from '@legendapp/state';
import { observablePersistIndexedDB } from '@legendapp/state/persist-plugins/indexeddb';
import { synced } from '@legendapp/state/sync';

const savedOnTheDevice = {
  name: 'cart',
  plugin: observablePersistIndexedDB({ databaseName: 'orbit', version: 1, tableNames: ['cart'] }),
  indexedDB: { itemID: 'cart' },
};

export const cart$ = observable(
  synced({ initial: { items: [] as string[] }, persist: savedOnTheDevice }),
);

export function addFreeGift() {
  if (!cart$.items.peek().includes('free-gift')) {
    cart$.items.push('free-gift');
  }
}

// The cart on the device loads after the app starts: write into it once it has
when(syncState(cart$).isPersistLoaded, addFreeGift);
```

</HubStep>
<HubStep who="rocket-state" call="wait_for_event" detail='since: "14426351971-14426351969010", settleMs: 300, detail: "changes"'>

After the reload (a new session, whose events the server numbers on from the last), the same start:

```json
{
  "events": [
    {
      "id": 14426351969011,
      "msSinceSessionStart": 1,
      "type": "legend/Cart",
      "changes": [
        { "path": "Cart", "after": { "items": [] } }
      ]
    },
    {
      "id": 14426351969012,
      "msSinceSessionStart": 1,
      "type": "legend/Cart sync",
      "changes": [
        {
          "path": "Cart sync",
          "after": {
            "isPersistLoaded": false,
            "isLoaded": true,
            "isPersistEnabled": true,
            "isSyncEnabled": true,
            "isGetting": false,
            "isSetting": false,
            "numPendingGets": 0,
            "numPendingSets": 0,
            "pendingChanges": {}
          }
        }
      ]
    },
    {
      "id": 14426351969013,
      "msSinceSessionStart": 17,
      "type": "legend/Cart",
      "origin": "persist",
      "changes": [
        { "path": "Cart.items[0]", "after": "fuel-cell" },
        { "path": "Cart.items[1]", "after": "antenna" }
      ]
    },
    {
      "id": 14426351969014,
      "msSinceSessionStart": 18,
      "type": "legend/Cart sync",
      "changes": [
        { "path": "Cart sync.isPersistLoaded", "before": false, "after": true }
      ]
    },
    {
      "id": 14426351969015,
      "msSinceSessionStart": 18,
      "type": "legend/Cart",
      "changes": [
        { "path": "Cart.items[2]", "after": "free-gift" }
      ]
    }
  ],
  "cursor": "14426351972-14426351969015",
  "sessionRestarted": "The app started a new session after that cursor (a reload, or enable() again): these are the events of the new session",
  "timedOut": false
}
```

</HubStep>
<HubStep who="rocket-state" call="get_state" detail='path: "Cart"'>

The cart now, to be sure:

```json
{
  "cursor": "14426351972-14426351969015",
  "path": "Cart",
  "state": { "items": ["fuel-cell", "antenna", "free-gift"] }
}
```

</HubStep>
<HubStep who="agent" call="The answer">

The gift was written before the cart saved on the device had loaded, and the loaded cart replaced it a few milliseconds later. The app now waits for `isPersistLoaded` with `when()`, then adds the gift to the cart it loaded. Checked: the device's copy arrives first, marked `persist`, and the gift follows it, as the app's own change; `Cart.items` holds all three.

</HubStep>
</HubSession>

## What made it quick {#why-it-worked}

- **The origin on every event.** The change that removed the gift said it came from the device, so the agent did not look for code that removes items: there was none.
- **The sync state beside the data.** `isPersistLoaded` flipped right after the loaded cart arrived, which placed the app's write before it.
- **`settleMs`**: one call returned the whole start of the app, in order, with the time of each event.
- **The fix is proved by the order**: `persist`, then the flag, then the app's change.

The same loop finds the bugs of the other pages: a save the server refused, in the replay on [the first page](/libraries/legend-state/#what-it-reads), a [change still queued](/libraries/legend-state/sync-state#pending-changes), an observable [reported twice](/libraries/legend-state/observables#made-again). Every tool, in full: [the MCP server's reference](/reference/mcp#tools).

<p class="next">Next <a href="/libraries/legend-state/reference">rocket-state/adapters/legend-state</a></p>
