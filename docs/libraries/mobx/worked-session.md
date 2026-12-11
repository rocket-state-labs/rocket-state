---
title: A MobX race, found by an agent step by step
description: A worked session in which a coding agent finds two calls of a MobX flow answering out of order, with status, wait_for_event and get_state, fixes the flow and checks the fix.
---

# A race, found step by step

<p class="lede">A bug that no screenshot explains: typing "fuel" in the search sometimes lists fuse and furnace. Here is the whole session an agent ran to find it, tool by tool, with what each tool returned for the real store.</p>

The app searches its catalogue as you type, with a `flow`, and keeps the results in a store:

```ts
import { flow, makeAutoObservable } from 'mobx';
import { reportMobxObservable } from 'rocket-state/adapters/mobx';

declare function fetchProducts(query: string): Promise<string[]>;

class SearchStore {
  query = '';
  status = 'idle';
  results: string[] = [];

  constructor() {
    makeAutoObservable(this, { search: flow });
  }

  *search(query: string) {
    this.query = query;
    this.status = 'loading';
    const results: string[] = yield fetchProducts(query);
    this.status = 'idle';
    this.results = results;
  }
}

export const searchStore = new SearchStore();

reportMobxObservable(searchStore, { identify: 'Search' });
```

The store reports as `Search`, the session is on in development, and the agent has the server. What follows is the session.

<HubSession>
<HubStep who="you" call="The prompt">

"Typing *fuel* in the search sometimes shows fuse and furnace. Find out why, and fix it."

</HubStep>
<HubStep who="rocket-state" call="status">

The agent's first call: is the app connected, what does it report, and where is now. It keeps the `cursor`.

```json
{
  "running": true,
  "url": "http://127.0.0.1:49450",
  "appsReportTo": "http://127.0.0.1:49450/events",
  "connected": true,
  "app": "Orbit Supply",
  "sessionStarted": "2026-12-11T18:20:55.672Z",
  "lastReportReceived": "2026-12-11T18:20:55.674Z",
  "cursor": "24476927586-24476927585001",
  "eventsHeld": 1,
  "eventLimit": 100,
  "eventsDroppedOverLimit": 0,
  "eventsNeverReceived": 0,
  "unchangedReportsNotStored": 0,
  "errorEvents": 0,
  "labels": [
    {
      "label": "Search",
      "source": "mobx",
      "events": 1,
      "msSinceLastChange": 54
    }
  ],
  "labelledPods": [
    "Search"
  ]
}
```

</HubStep>
<HubStep who="browser" call="type" detail='"fu", then "el", in Search'>

It types as a person does, with a pause in the middle: the search box calls `searchStore.search()` after each pause.

</HubStep>
<HubStep who="rocket-state" call="wait_for_event" detail='since: "24476927586-24476927585001", settleMs: 300'>

Everything that happened since the cursor, collected until 300 ms passed with nothing new: both calls and both answers come back in one call.

```json
{
  "events": [
    {
      "id": 24476927585002,
      "msSinceSessionStart": 58,
      "type": "mobx/Search",
      "action": {
        "type": "search",
        "args": [
          "fu"
        ],
        "flow": {
          "run": 2,
          "step": 0
        }
      },
      "changed": [
        "Search.query",
        "Search.status"
      ]
    },
    {
      "id": 24476927585003,
      "msSinceSessionStart": 68,
      "type": "mobx/Search",
      "action": {
        "type": "search",
        "args": [
          "fuel"
        ],
        "flow": {
          "run": 3,
          "step": 0
        }
      },
      "changed": [
        "Search.query"
      ]
    },
    {
      "id": 24476927585004,
      "msSinceSessionStart": 89,
      "type": "mobx/Search",
      "action": {
        "type": "search",
        "args": [
          "fuel"
        ],
        "flow": {
          "run": 3,
          "step": 1
        }
      },
      "changed": [
        "Search.status",
        "Search.results[0]",
        "Search.results[1]"
      ]
    },
    {
      "id": 24476927585005,
      "msSinceSessionStart": 178,
      "type": "mobx/Search",
      "action": {
        "type": "search",
        "args": [
          "fu"
        ],
        "flow": {
          "run": 2,
          "step": 1
        }
      },
      "changed": [
        "Search.results[2]",
        "Search.results[3]"
      ]
    }
  ],
  "cursor": "24476927586-24476927585005",
  "timedOut": false
}
```

</HubStep>
<HubStep who="agent" call="What the events say">

Two calls of the flow, told apart by `flow.run`: run 2 for `"fu"`, then run 3 for `"fuel"`, each with the query it was called with in `args`. Run 3 answered first, step 1 at 89 ms, and the screen was right. Run 2 answered last, at 178 ms, and its step 1 wrote over it: `Search.results[2]` and `[3]`, fuse and furnace. The flow writes every answer, whichever call it belongs to.

</HubStep>
<HubStep who="rocket-state" call="get_state" detail='path: "Search"'>

The state now, to be sure: the query is `"fuel"`, and the results are those of `"fu"`.

```json
{
  "cursor": "24476927586-24476927585005",
  "path": "Search",
  "state": {
    "query": "fuel",
    "status": "idle",
    "results": [
      "fuel cell",
      "fuel line",
      "fuse",
      "furnace"
    ]
  }
}
```

</HubStep>
<HubStep who="editor" call="edit" detail="src/stores/search.ts">

The flow checks, when its answer arrives, that its query is still the one on screen:

```ts
import { flow, makeAutoObservable } from 'mobx';

declare function fetchProducts(query: string): Promise<string[]>;

export class SearchStore {
  query = '';
  status = 'idle';
  results: string[] = [];

  constructor() {
    makeAutoObservable(this, { search: flow });
  }

  *search(query: string) {
    this.query = query;
    this.status = 'loading';
    const results: string[] = yield fetchProducts(query);
    // An answer to an earlier search arrives late: it is not the one on screen
    if (query !== this.query) {
      return;
    }
    this.status = 'idle';
    this.results = results;
  }
}
```

</HubStep>
<HubStep who="rocket-state" call="wait_for_event" detail='since: "24476927587-24476927585006", settleMs: 300, detail: "changes"'>

After the reload (a new session, whose events the server numbers on from the last), the same typing, each event with what it changed:

```json
{
  "events": [
    {
      "id": 24476927585007,
      "msSinceSessionStart": 54,
      "type": "mobx/Search",
      "action": {
        "type": "search",
        "args": [
          "fu"
        ],
        "flow": {
          "run": 4,
          "step": 0
        }
      },
      "changes": [
        {
          "path": "Search.query",
          "before": "",
          "after": "fu"
        },
        {
          "path": "Search.status",
          "before": "idle",
          "after": "loading"
        }
      ]
    },
    {
      "id": 24476927585008,
      "msSinceSessionStart": 63,
      "type": "mobx/Search",
      "action": {
        "type": "search",
        "args": [
          "fuel"
        ],
        "flow": {
          "run": 5,
          "step": 0
        }
      },
      "changes": [
        {
          "path": "Search.query",
          "before": "fu",
          "after": "fuel"
        }
      ]
    },
    {
      "id": 24476927585009,
      "msSinceSessionStart": 85,
      "type": "mobx/Search",
      "action": {
        "type": "search",
        "args": [
          "fuel"
        ],
        "flow": {
          "run": 5,
          "step": 1
        }
      },
      "changes": [
        {
          "path": "Search.status",
          "before": "loading",
          "after": "idle"
        },
        {
          "path": "Search.results[0]",
          "after": "fuel cell"
        },
        {
          "path": "Search.results[1]",
          "after": "fuel line"
        }
      ]
    }
  ],
  "cursor": "24476927587-24476927585009",
  "timedOut": false
}
```

</HubStep>
<HubStep who="rocket-state" call="list_events" detail='since: "24476927587-24476927585009"'>

A moment later, after the slower answer has surely arrived: nothing since.

```json
{
  "events": [],
  "cursor": "24476927587-24476927585009"
}
```

</HubStep>
<HubStep who="agent" call="The answer">

The search showed the results of an earlier, slower call: each call of a flow writes its answer when the answer arrives, and the call for `"fu"` answered after the call for `"fuel"`. The flow now writes an answer only if its query is still the one on screen. Checked: run 5, `"fuel"`, wrote the two fuel parts; run 4's late answer wrote nothing, so there is no event for it, and `Search.results` holds the two fuel parts.

</HubStep>
</HubSession>

## What made it quick {#why-it-worked}

- **`flow.run` on every step**, so two calls of one flow read as two, and each later step says which call it belongs to.
- **The arguments of the call on every step**, not just the first: step 1 of run 2 says `"fu"`, so the late answer names its own query without opening anything.
- **The order MobX ran the steps in**, which is the order the answers arrived. A list of what the app called, in the order it called it, would have shown `"fu"` before `"fuel"`, which was never the question.
- **`settleMs`**: one call returned both calls and both answers.

The same loop finds the bugs of the other pages: a [reaction that threw](/libraries/mobx/what-the-agent-reads#reaction-errors), a [reaction that wrote](/libraries/mobx/flows-and-reactions#via) what it should not, a [write after an `await`](/libraries/mobx/what-the-agent-reads#run-in-action) with no name. Every tool, in full: [The loop and the tools](/agent/loop#tools).

<p class="next">Next <a href="/libraries/mobx/reference">rocket-state/adapters/mobx</a></p>
