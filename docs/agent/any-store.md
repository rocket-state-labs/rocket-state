---
title: Any other store
description: reportStore() reports any store with a subscribe and a getSnapshot - a store of your own, RxJS, Nanostores, signals, a router - to the MCP server, with the cause of each change where you name it.
---

# Any other store

<p class="lede">A store of your own, or of a library with no adapter here, is reported by the two functions React's useSyncExternalStore takes. If your state has a subscribe and a getSnapshot, your agent can read it.</p>

<AgentFlow flow="any-store" />

## `reportStore()` {#reportstore}

```ts
import { reportStore } from 'rocket-state/adapters';

type SearchChange = { type: string; by: string };

declare const searchStore: {
  subscribe(listener: (change: SearchChange) => void): () => void;
  getSnapshot(): { query: string };
};

reportStore(searchStore.subscribe, searchStore.getSnapshot, {
  identify: 'Search',
  // Optional: the cause of a change, from what the listener is handed
  describeChange: (change: SearchChange) => ({
    action: { type: change.type },
    origin: change.by,
  }),
});
```

```json
{
  "id": 55101763446028,
  "msSinceSessionStart": 2235,
  "type": "store/Search",
  "origin": "SearchBox",
  "action": { "type": "setQuery" },
  "changes": [{ "path": "Search.query", "before": "", "after": "rope" }]
}
```

| Argument | What it is |
| :-- | :-- |
| `subscribe` | Given a listener, calls it when the store changes. Returns what removes it |
| `getSnapshot` | Returns what the store holds now |
| `identify` | The label |
| `describeChange` | Optional. Called with what the listener was handed; what it returns is the change's `action` and `origin` |

It returns the function that ends the report, and with it the label.

## It costs nothing until a session reads it {#lazy}

- **Nothing of the store is called until a session first reads it**: at the call if a session is on, or as one starts. A listener can cost the app or change what it does: it mounts a Nanostores store, starts a cold observable, makes a computed value compute.
- **Then it stays subscribed**, through the end of that session and those after it, until the function it returned is called. `getSnapshot` is called only while a session is on: as a session reads the store, and after every call of the listener.
- **What `getSnapshot` returns is written down at once**, so a store that changes its state in place is reported as it was then. A `getSnapshot` that throws is one report that is not made, and nothing is thrown into your store.

## What fits {#what-fits}

- **`subscribe` may return** the function that removes the listener, or an object with an `unsubscribe`, `remove` or `destroy` method, or nothing. RxJS, an XState 4 actor, Nanostores and React Native's events all fit.
- **A library that calls its listener as it is added** (a `BehaviorSubject`, a signal's `subscribe`) reports nothing for that call: the snapshot read right after it does.
- **Without `describeChange`** the server still shows what changed, path by path.
- **Recipes for libraries with no adapter here**, each verified: an XState 4 actor, TanStack Query 3, MobX-State-Tree, Nanostores, signals, RxJS, a router: [in the reference](/reference/adapters#no-adapter).

A library with an adapter of its own reports more than `reportStore()` can: the action of each change, who sent it, what threw. Look for yours first: [every library](/libraries/).

<p class="next">Next <a href="/agent/production">Out of your production build</a></p>
