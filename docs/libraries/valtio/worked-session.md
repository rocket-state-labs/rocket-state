---
title: A Valtio write the screen never showed, found by an agent step by step
description: A worked session in which a coding agent finds a Set kept in a Valtio proxy that Valtio never watched, with status, wait_for_event and get_state, fixes it with proxySet() and checks the fix.
---

# A write Valtio never saw

<p class="lede">A bug that no screenshot explains: Save for later does nothing, and the Saved count stays at 0. No error, no warning. Here is the whole session an agent ran to find it, tool by tool, with what each tool returned for the real proxy.</p>

The app keeps the cart and the products saved for later in one proxy:

```tsx
import React from 'react';
import { proxy, useSnapshot } from 'valtio';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';

export const shop = proxy({ items: ['fuel-cell'], saved: new Set<string>() });

reportValtioProxy(shop, { identify: 'Shop' });

export function saveForLater(id: string) {
  shop.saved.add(id);
}

export function SavedCount() {
  const { saved } = useSnapshot(shop);
  return <span>Saved ({saved.size})</span>;
}
```

The proxy reports as `Shop`, the session is on in development, and the agent has the server. What follows is the session.

<HubSession>
<HubStep who="you" call="The prompt">

"Save for later does nothing: the Saved count stays at 0. Find out why, and fix it."

</HubStep>
<HubStep who="rocket-state" call="status">

The agent's first call: is the app connected, what does it report, and where is now. It keeps the `cursor`.

```json
{
  "running": true,
  "url": "http://127.0.0.1:50050",
  "appsReportTo": "http://127.0.0.1:50050/events",
  "connected": true,
  "app": "Orbit Supply",
  "sessionStarted": "2026-12-11T18:25:03.512Z",
  "lastReportReceived": "2026-12-11T18:25:03.513Z",
  "cursor": "33543379837-33543379836001",
  "eventsHeld": 1,
  "eventLimit": 100,
  "eventsDroppedOverLimit": 0,
  "eventsNeverReceived": 0,
  "unchangedReportsNotStored": 0,
  "errorEvents": 0,
  "labels": [
    {
      "label": "Shop",
      "source": "valtio",
      "events": 1,
      "msSinceLastChange": 1
    }
  ],
  "labelledPods": [
    "Shop"
  ]
}
```

</HubStep>
<HubStep who="browser" call="click" detail='"Save for later" on the fuel cell'>

It does what the developer did. On screen, the count stays at 0.

</HubStep>
<HubStep who="rocket-state" call="wait_for_event" detail='since: "33543379837-33543379836001", timeoutMs: 2000'>

Everything since the cursor, waiting up to two seconds for it:

```json
{
  "events": [],
  "cursor": "33543379837-33543379836001",
  "timedOut": true
}
```

</HubStep>
<HubStep who="agent" call="What the silence says">

The app is connected, and the click made no event: Valtio announced no change. Either the handler never ran, or it wrote a value the state already held, or it wrote where Valtio does not look.

</HubStep>
<HubStep who="rocket-state" call="get_state" detail='path: "Shop.saved"'>

What the server holds at the path the click should have changed:

```json
{
  "cursor": "33543379837-33543379836001",
  "path": "Shop.saved",
  "state": {
    "__type": "Set",
    "value": []
  }
}
```

</HubStep>
<HubStep who="agent" call="The cause">

`Shop.saved` is a `Set` of the language, not a `proxySet()`. Valtio makes proxies of plain objects and arrays only: `shop.saved.add(id)` changed the `Set` in place, and told nobody, neither the adapter nor `useSnapshot()`, so the count never rendered again. The handler ran; its write was invisible.

</HubStep>
<HubStep who="editor" call="edit" detail="src/state/shop.ts">

The `Set` becomes Valtio's own, which announces every change:

```ts
import { proxy } from 'valtio';
import { proxySet } from 'valtio/utils';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';

export const shop = proxy({ items: ['fuel-cell'], saved: proxySet<string>() });

reportValtioProxy(shop, { identify: 'Shop' });

export function saveForLater(id: string) {
  shop.saved.add(id);
}
```

</HubStep>
<HubStep who="rocket-state" call="wait_for_event" detail='since: "33543379838-33543379836002", detail: "changes"'>

After the reload (a new session, whose events the server numbers on from the last) and the same click, with what it changed:

```json
{
  "events": [
    {
      "id": 33543379836003,
      "msSinceSessionStart": 35,
      "type": "valtio/Shop",
      "changes": [
        {
          "path": "Shop.saved",
          "before": {
            "__type": "Set",
            "value": []
          },
          "after": {
            "__type": "Set",
            "value": [
              "fuel-cell"
            ]
          }
        }
      ]
    }
  ],
  "cursor": "33543379838-33543379836003",
  "timedOut": false
}
```

</HubStep>
<HubStep who="agent" call="The answer">

Save for later wrote to a `Set` of the language inside the proxy, which Valtio does not watch: the write happened, and no subscriber was told, so the count never rendered. `saved` is a `proxySet()` now. Checked: the same click is an event, `Shop.saved` holds the fuel cell, and the count shows 1.

</HubStep>
</HubSession>

## What made it quick {#why-it-worked}

- **No event is an answer.** With the app connected, a click that leaves no event is a change Valtio never announced. The agent looked for the write, not for a rendering bug.
- **`get_state` at the path** named the kind of value: a `Set` tag, the one kind that a write changes in place without a word.
- **The fix is proved by an event**, the click's own, with the value before and after, rather than by a screenshot.

The same silence comes from a write inside a `ref()`, a `Map` or a `Date` of the language, or a [nested proxy that was replaced](/libraries/valtio/proxies#report-the-root): [Getters, refs, Maps and Sets](/libraries/valtio/values#plain-collections). A write the server does see, through two paths at once, is the [replay on the first page](/libraries/valtio/#shared-proxy). Every tool, in full: [the agent's loop](/agent/loop#tools).

<p class="next">Next <a href="/libraries/valtio/reference">rocket-state/adapters/valtio</a></p>
