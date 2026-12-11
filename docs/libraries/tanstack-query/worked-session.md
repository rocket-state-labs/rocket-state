---
title: An optimistic update overwritten, found by an agent step by step
description: A worked session in which a coding agent finds a refetch that answered after an optimistic update and undid it, with status, wait_for_event and list_events, fixes onMutate with cancelQueries and checks the fix.
---

# An optimistic update, found step by step

<p class="lede">A bug that comes and goes: a new order shows in the list, disappears for a moment, and comes back. Here is the whole session an agent ran to find it, tool by tool, with what each tool returned for the real client.</p>

The app keeps its orders in a query that it refetches every few seconds, and places an order with an optimistic update: it writes the order into the list at once, and invalidates the list when the server has answered.

```tsx
import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

interface Order {
  id: number;
  item: string;
}

declare function getOrders(): Promise<Order[]>;
declare function postOrder(item: string): Promise<Order>;

export function Orders() {
  const orders = useQuery({ queryKey: ['orders'], queryFn: getOrders, refetchInterval: 5000 });
  return <ul>{orders.data?.map((order) => <li key={order.id}>{order.item}</li>)}</ul>;
}

export function PlaceOrder() {
  const queryClient = useQueryClient();
  const placeOrder = useMutation({
    mutationKey: ['placeOrder'],
    mutationFn: postOrder,
    onMutate: (item: string) => {
      // The new order shows at once, with an id the server has not given yet
      queryClient.setQueryData<Order[]>(['orders'], (orders = []) => [...orders, { id: -1, item }]);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['orders'] }),
  });
  return <button onClick={() => placeOrder.mutate('Antenna')}>Place order</button>;
}
```

The client reports as `Queries`, the session is on in development, and the agent has the server. What follows is the session.

<HubSession>
<HubStep who="you" call="The prompt">

"Sometimes a new order shows in the list, disappears, and comes back a moment later. Find out why, and fix it."

</HubStep>
<HubStep who="rocket-state" call="status">

The agent's first call: is the app connected, what does it report, and where is now. It keeps the `cursor`.

```json
{
  "running": true,
  "url": "http://127.0.0.1:50672",
  "appsReportTo": "http://127.0.0.1:50672/events",
  "connected": true,
  "app": "Orbit Supply",
  "sessionStarted": "2026-12-11T18:31:43.005Z",
  "lastReportReceived": "2026-12-11T18:31:43.309Z",
  "cursor": "49201779427-49201779426005",
  "eventsHeld": 5,
  "eventLimit": 100,
  "eventsDroppedOverLimit": 0,
  "eventsNeverReceived": 0,
  "unchangedReportsNotStored": 0,
  "errorEvents": 0,
  "labels": [
    {
      "label": "Queries [\"orders\"]",
      "source": "tanstackQuery",
      "events": 4,
      "msSinceLastChange": 100
    },
    {
      "label": "Queries mutations",
      "source": "tanstackQuery",
      "events": 1,
      "msSinceLastChange": 395
    }
  ],
  "labelledPods": [
    "Queries mutations",
    "Queries [\"orders\"]"
  ]
}
```

</HubStep>
<HubStep who="browser" call="click" detail='"Place order"'>

It places an order, as a person would, while the list is being refetched: the bug needs the two to cross, and the list refetches every five seconds.

</HubStep>
<HubStep who="rocket-state" call="wait_for_event" detail='since: "49201779427-49201779426005", settleMs: 1000'>

Everything that happened since the cursor, collected until a second passed with nothing new: the refetch, the order, and what followed come back in one call.

```json
{
  "events": [
    {
      "id": 49201779426006,
      "msSinceSessionStart": 406,
      "type": "tanstackQuery/Queries [\"orders\"]",
      "action": {
        "type": "fetch"
      },
      "changed": [
        "[\"Queries [\\\"orders\\\"]\"].state",
        "[\"Queries [\\\"orders\\\"]\"].fetchStatus"
      ]
    },
    {
      "id": 49201779426007,
      "msSinceSessionStart": 507,
      "type": "tanstackQuery/Queries mutations",
      "action": {
        "type": "added",
        "mutationId": 1,
        "mutationKey": [
          "placeOrder"
        ]
      },
      "changed": [
        "Queries mutations[\"1\"]"
      ]
    },
    {
      "id": 49201779426008,
      "msSinceSessionStart": 507,
      "type": "tanstackQuery/Queries mutations",
      "action": {
        "type": "pending",
        "mutationId": 1,
        "mutationKey": [
          "placeOrder"
        ]
      },
      "changed": [
        "Queries mutations[\"1\"].status",
        "Queries mutations[\"1\"].submittedAt",
        "Queries mutations[\"1\"].variables"
      ]
    },
    {
      "id": 49201779426009,
      "msSinceSessionStart": 508,
      "type": "tanstackQuery/Queries [\"orders\"]",
      "origin": "setQueryData",
      "action": {
        "type": "success"
      },
      "changed": [
        "[\"Queries [\\\"orders\\\"]\"].data[2]",
        "[\"Queries [\\\"orders\\\"]\"].dataUpdatedAt"
      ]
    },
    {
      "id": 49201779426010,
      "msSinceSessionStart": 708,
      "type": "tanstackQuery/Queries [\"orders\"]",
      "action": {
        "type": "success"
      },
      "changed": [
        "[\"Queries [\\\"orders\\\"]\"].state",
        "[\"Queries [\\\"orders\\\"]\"].fetchStatus",
        "[\"Queries [\\\"orders\\\"]\"].data[2]",
        "[\"Queries [\\\"orders\\\"]\"].dataUpdatedAt"
      ]
    },
    {
      "id": 49201779426011,
      "msSinceSessionStart": 909,
      "type": "tanstackQuery/Queries [\"orders\"]",
      "action": {
        "type": "invalidate"
      },
      "changed": [
        "[\"Queries [\\\"orders\\\"]\"].isInvalidated"
      ]
    },
    {
      "id": 49201779426012,
      "msSinceSessionStart": 909,
      "type": "tanstackQuery/Queries [\"orders\"]",
      "action": {
        "type": "fetch"
      },
      "changed": [
        "[\"Queries [\\\"orders\\\"]\"].state",
        "[\"Queries [\\\"orders\\\"]\"].fetchStatus"
      ]
    },
    {
      "id": 49201779426013,
      "msSinceSessionStart": 1211,
      "type": "tanstackQuery/Queries [\"orders\"]",
      "action": {
        "type": "success"
      },
      "changed": [
        "[\"Queries [\\\"orders\\\"]\"].state",
        "[\"Queries [\\\"orders\\\"]\"].fetchStatus",
        "[\"Queries [\\\"orders\\\"]\"].isInvalidated",
        "[\"Queries [\\\"orders\\\"]\"].data[2]",
        "[\"Queries [\\\"orders\\\"]\"].dataUpdatedAt"
      ]
    },
    {
      "id": 49201779426014,
      "msSinceSessionStart": 1211,
      "type": "tanstackQuery/Queries mutations",
      "action": {
        "type": "success",
        "mutationId": 1,
        "mutationKey": [
          "placeOrder"
        ]
      },
      "changed": [
        "Queries mutations[\"1\"].status",
        "Queries mutations[\"1\"].data"
      ]
    }
  ],
  "cursor": "49201779427-49201779426014",
  "timedOut": false
}
```

</HubStep>
<HubStep who="agent" call="What the events say">

A `fetch` of the list started at 406 ms, before the order: it has no origin, and needs none, since the list refetches on its own. At 507 ms the order was placed, and at 508 ms the app wrote it into the list: a `success` with the origin `setQueryData`, changing `data[2]`. At 708 ms the fetch that started before the order answered: a `success` with no origin, changing `data[2]` again. At 909 ms `onSettled` invalidated the list, and the refetch at 1211 ms changed `data[2]` a third time. Three writes of `data[2]`: the agent reads what each wrote.

</HubStep>
<HubStep who="rocket-state" call="list_events" detail='since: "49201779427-49201779426005", label: "Queries [\"orders\"]", action: "success", detail: "changes"'>

The list's three answers, each with what it changed.

```json
{
  "events": [
    {
      "id": 49201779426009,
      "msSinceSessionStart": 508,
      "type": "tanstackQuery/Queries [\"orders\"]",
      "origin": "setQueryData",
      "action": {
        "type": "success"
      },
      "changes": [
        {
          "path": "[\"Queries [\\\"orders\\\"]\"].data[2]",
          "after": {
            "id": -1,
            "item": "Antenna"
          }
        },
        {
          "path": "[\"Queries [\\\"orders\\\"]\"].dataUpdatedAt",
          "before": 1797013903308,
          "after": 1797013903512
        }
      ]
    },
    {
      "id": 49201779426010,
      "msSinceSessionStart": 708,
      "type": "tanstackQuery/Queries [\"orders\"]",
      "action": {
        "type": "success"
      },
      "changes": [
        {
          "path": "[\"Queries [\\\"orders\\\"]\"].state",
          "before": "fetching",
          "after": "stale"
        },
        {
          "path": "[\"Queries [\\\"orders\\\"]\"].fetchStatus",
          "before": "fetching",
          "after": "idle"
        },
        {
          "path": "[\"Queries [\\\"orders\\\"]\"].data[2]",
          "before": {
            "id": -1,
            "item": "Antenna"
          }
        },
        {
          "path": "[\"Queries [\\\"orders\\\"]\"].dataUpdatedAt",
          "before": 1797013903512,
          "after": 1797013903712
        }
      ]
    },
    {
      "id": 49201779426013,
      "msSinceSessionStart": 1211,
      "type": "tanstackQuery/Queries [\"orders\"]",
      "action": {
        "type": "success"
      },
      "changes": [
        {
          "path": "[\"Queries [\\\"orders\\\"]\"].state",
          "before": "fetching",
          "after": "stale"
        },
        {
          "path": "[\"Queries [\\\"orders\\\"]\"].fetchStatus",
          "before": "fetching",
          "after": "idle"
        },
        {
          "path": "[\"Queries [\\\"orders\\\"]\"].isInvalidated",
          "before": true,
          "after": false
        },
        {
          "path": "[\"Queries [\\\"orders\\\"]\"].data[2]",
          "after": {
            "id": 3,
            "item": "Antenna"
          }
        },
        {
          "path": "[\"Queries [\\\"orders\\\"]\"].dataUpdatedAt",
          "before": 1797013903712,
          "after": 1797013904216
        }
      ]
    }
  ],
  "cursor": "49201779427-49201779426014"
}
```

</HubStep>
<HubStep who="agent" call="What the changes say">

The optimistic write added the antenna, `data[2]`. The answer at 708 ms removed it: `data[2]` has a `before` and no `after`. That answer was read by the server before the order existed, and it replaced the list the optimistic update had just written. The antenna came back only with the refetch after the mutation, as `{ id: 3 }`. `onMutate` writes the list while a fetch of it is still out.

</HubStep>
<HubStep who="editor" call="edit" detail="src/orders/PlaceOrder.tsx">

`onMutate` cancels the list's fetches before it writes, as TanStack Query's guide to optimistic updates does:

```tsx
import React from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';

interface Order {
  id: number;
  item: string;
}

declare function postOrder(item: string): Promise<Order>;

export function PlaceOrder() {
  const queryClient = useQueryClient();
  const placeOrder = useMutation({
    mutationKey: ['placeOrder'],
    mutationFn: postOrder,
    onMutate: async (item: string) => {
      // A fetch that is out would answer with the list as it was, and undo the write
      await queryClient.cancelQueries({ queryKey: ['orders'] });
      queryClient.setQueryData<Order[]>(['orders'], (orders = []) => [...orders, { id: -1, item }]);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['orders'] }),
  });
  return <button onClick={() => placeOrder.mutate('Antenna')}>Place order</button>;
}
```

</HubStep>
<HubStep who="rocket-state" call="wait_for_event" detail='since: "49201779428-49201779426019", label: "Queries [\"orders\"]", settleMs: 1000, detail: "changes"'>

After the reload (a new session, whose events the server numbers on from the last), the same order placed during a refetch, and only the list's events this time, each with what it changed:

```json
{
  "events": [
    {
      "id": 49201779426020,
      "msSinceSessionStart": 402,
      "type": "tanstackQuery/Queries [\"orders\"]",
      "action": {
        "type": "fetch"
      },
      "changes": [
        {
          "path": "[\"Queries [\\\"orders\\\"]\"].state",
          "before": "stale",
          "after": "fetching"
        },
        {
          "path": "[\"Queries [\\\"orders\\\"]\"].fetchStatus",
          "before": "idle",
          "after": "fetching"
        }
      ]
    },
    {
      "id": 49201779426023,
      "msSinceSessionStart": 504,
      "type": "tanstackQuery/Queries [\"orders\"]",
      "action": {
        "type": "cancelled"
      },
      "changes": [
        {
          "path": "[\"Queries [\\\"orders\\\"]\"].state",
          "before": "fetching",
          "after": "stale"
        },
        {
          "path": "[\"Queries [\\\"orders\\\"]\"].fetchStatus",
          "before": "fetching",
          "after": "idle"
        }
      ]
    },
    {
      "id": 49201779426024,
      "msSinceSessionStart": 505,
      "type": "tanstackQuery/Queries [\"orders\"]",
      "origin": "setQueryData",
      "action": {
        "type": "success"
      },
      "changes": [
        {
          "path": "[\"Queries [\\\"orders\\\"]\"].data[2]",
          "after": {
            "id": -1,
            "item": "Antenna"
          }
        },
        {
          "path": "[\"Queries [\\\"orders\\\"]\"].dataUpdatedAt",
          "before": 1797013905939,
          "after": 1797013906142
        }
      ]
    },
    {
      "id": 49201779426025,
      "msSinceSessionStart": 905,
      "type": "tanstackQuery/Queries [\"orders\"]",
      "action": {
        "type": "invalidate"
      },
      "changes": [
        {
          "path": "[\"Queries [\\\"orders\\\"]\"].isInvalidated",
          "before": false,
          "after": true
        }
      ]
    },
    {
      "id": 49201779426026,
      "msSinceSessionStart": 905,
      "type": "tanstackQuery/Queries [\"orders\"]",
      "action": {
        "type": "fetch"
      },
      "changes": [
        {
          "path": "[\"Queries [\\\"orders\\\"]\"].state",
          "before": "stale",
          "after": "fetching"
        },
        {
          "path": "[\"Queries [\\\"orders\\\"]\"].fetchStatus",
          "before": "idle",
          "after": "fetching"
        }
      ]
    },
    {
      "id": 49201779426027,
      "msSinceSessionStart": 1207,
      "type": "tanstackQuery/Queries [\"orders\"]",
      "action": {
        "type": "success"
      },
      "changes": [
        {
          "path": "[\"Queries [\\\"orders\\\"]\"].state",
          "before": "fetching",
          "after": "stale"
        },
        {
          "path": "[\"Queries [\\\"orders\\\"]\"].fetchStatus",
          "before": "fetching",
          "after": "idle"
        },
        {
          "path": "[\"Queries [\\\"orders\\\"]\"].isInvalidated",
          "before": true,
          "after": false
        },
        {
          "path": "[\"Queries [\\\"orders\\\"]\"].data[2].id",
          "before": -1,
          "after": 3
        },
        {
          "path": "[\"Queries [\\\"orders\\\"]\"].dataUpdatedAt",
          "before": 1797013906142,
          "after": 1797013906844
        }
      ]
    }
  ],
  "cursor": "49201779428-49201779426028",
  "timedOut": false
}
```

</HubStep>
<HubStep who="agent" call="The answer">

The list showed the answer of a fetch that started before the order: it arrived after the optimistic write and replaced it, until the refetch after the mutation brought the order back. `onMutate` now cancels the list's fetches first. Checked: the fetch out at 402 ms is `cancelled` at 504 ms, before the write; the antenna is written once, and the refetch after the mutation only gives it its real id, `data[2].id` from `-1` to `3`.

</HubStep>
</HubSession>

## What made it quick {#why-it-worked}

- **The order the cache acted in.** The answer at 708 ms is a `success` like any other; that the `fetch` it answers started before the order is what makes it the culprit.
- **The origin `setQueryData`**: the app's own write is told from the server's answer at a glance, without opening either.
- **`detail: "changes"`**: `data[2]` with a `before` and no `after` is the order leaving the list, read without a screenshot.
- **`cancelled` is an event.** The fix is proved by the cancel being there, before the write, rather than by the flicker's absence.

The same loop finds the bugs of the other pages: an [invalidation that matched nothing](/libraries/tanstack-query/calls#matched), a [query that fails and retries](/libraries/tanstack-query/changes#failures), a [mutation that never ends](/libraries/tanstack-query/mutations#steps). Every tool, in full: [the MCP server's reference](/reference/mcp#tools).

<p class="next">Next <a href="/libraries/tanstack-query/reference">rocket-state/adapters/tanstack-query</a></p>
