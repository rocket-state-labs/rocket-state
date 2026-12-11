---
title: A Jotai race, found by an agent step by step
description: A worked session in which a coding agent finds a search whose late answer overwrites the newest one, with status, wait_for_event and get_state, turns the write into an async derived atom and checks the fix.
---

# A race, found step by step

<p class="lede">A bug that no screenshot explains: typing "fuel" in the search sometimes lists fuse and furnace. Here is the whole session an agent ran to find it, tool by tool, with what each tool returned for the real atoms.</p>

The app searches its catalogue as you type. A write-only atom sets the query, awaits the answer, and sets the results:

```ts
import { atom, getDefaultStore } from 'jotai';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';

declare function fetchProducts(query: string): Promise<string[]>;

export const queryAtom = atom('');
export const resultsAtom = atom<string[]>([]);
export const searchAtom = atom(null, async (_get, set, query: string) => {
  set(queryAtom, query);
  set(resultsAtom, await fetchProducts(query));
});

if (process.env.NODE_ENV !== 'production' && typeof window !== 'undefined') {
  reportJotaiAtoms(
    getDefaultStore(),
    { Query: queryAtom, Results: resultsAtom },
    { actions: { Search: searchAtom } },
  );
}
```

The atoms report as `Query` and `Results`, the session is on in development, and the agent has the server. What follows is the session.

<HubSession>
<HubStep who="you" call="The prompt">

"Typing *fuel* in the search sometimes shows fuse and furnace. Find out why, and fix it."

</HubStep>
<HubStep who="rocket-state" call="status">

The agent's first call: is the app connected, what does it report, and where is now. It keeps the `cursor`.

```json
{
  "running": true,
  "url": "http://127.0.0.1:50202",
  "appsReportTo": "http://127.0.0.1:50202/events",
  "connected": true,
  "app": "Orbit Supply",
  "sessionStarted": "2026-12-11T18:27:57.444Z",
  "lastReportReceived": "2026-12-11T18:27:57.453Z",
  "cursor": "26802718874-26802718873002",
  "eventsHeld": 2,
  "eventLimit": 100,
  "eventsDroppedOverLimit": 0,
  "eventsNeverReceived": 0,
  "unchangedReportsNotStored": 0,
  "errorEvents": 0,
  "labels": [
    {
      "label": "Query",
      "source": "jotai",
      "events": 1,
      "msSinceLastChange": 57
    },
    {
      "label": "Results",
      "source": "jotai",
      "events": 1,
      "msSinceLastChange": 57
    }
  ],
  "labelledPods": [
    "Query",
    "Results"
  ]
}
```

</HubStep>
<HubStep who="browser" call="type" detail='"fu", then "el", in Search'>

It types as a person does, with a pause in the middle: the search box writes `Search` after each pause.

</HubStep>
<HubStep who="rocket-state" call="wait_for_event" detail='since: "26802718874-26802718873002", settleMs: 1000'>

Everything that happened since the cursor, collected until a second passed with nothing new: both searches and both answers come back in one call.

```json
{
  "events": [
    {
      "id": 26802718873003,
      "msSinceSessionStart": 67,
      "type": "jotai/Query",
      "action": {
        "type": "Search",
        "args": [
          "fu"
        ]
      },
      "changed": [
        "Query"
      ]
    },
    {
      "id": 26802718873004,
      "msSinceSessionStart": 76,
      "type": "jotai/Query",
      "action": {
        "type": "Search",
        "args": [
          "fuel"
        ]
      },
      "changed": [
        "Query"
      ]
    },
    {
      "id": 26802718873005,
      "msSinceSessionStart": 117,
      "type": "jotai/Results",
      "changed": [
        "Results[0]",
        "Results[1]"
      ]
    },
    {
      "id": 26802718873006,
      "msSinceSessionStart": 208,
      "type": "jotai/Results",
      "changed": [
        "Results[2]",
        "Results[3]"
      ]
    }
  ],
  "cursor": "26802718874-26802718873006",
  "timedOut": false
}
```

</HubStep>
<HubStep who="agent" call="What the events say">

Two searches, each named with what it was given: `"fu"`, then `"fuel"`. Then two changes of `Results` with no action: each was set after the write function awaited, so no `store.set` call was running. The first, 117 ms in, filled `Results[0]` and `[1]`, the answer for `"fuel"`. The second, 208 ms in, added `Results[2]` and `[3]`: a slower answer, for `"fu"`, set over the newer one. Every answer is written, whichever search it belongs to.

</HubStep>
<HubStep who="rocket-state" call="get_state">

The state now, to be sure: the query is `"fuel"`, and the results are those of `"fu"`.

```json
{
  "cursor": "26802718874-26802718873006",
  "state": {
    "Query": "fuel",
    "Results": [
      "fuel cell",
      "fuel line",
      "fuse",
      "furnace"
    ]
  }
}
```

</HubStep>
<HubStep who="editor" call="edit" detail="src/atoms/search.ts">

The results become an async atom derived from the query. Jotai keeps the answer of the newest request, and drops an older one that arrives late. The search box writes the query, still named `Search`:

```ts
import { atom, getDefaultStore } from 'jotai';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';

declare function fetchProducts(query: string): Promise<string[]>;

export const queryAtom = atom('');
// Derived from the query: an answer to an earlier query is never its value
export const resultsAtom = atom(async (get) => {
  const query = get(queryAtom);
  return query === '' ? [] : fetchProducts(query);
});

if (process.env.NODE_ENV !== 'production' && typeof window !== 'undefined') {
  reportJotaiAtoms(
    getDefaultStore(),
    { Query: queryAtom, Results: resultsAtom },
    { actions: { Search: queryAtom } },
  );
}
```

</HubStep>
<HubStep who="rocket-state" call="wait_for_event" detail='since: "26802718875-26802718873009", settleMs: 1000, detail: "changes"'>

After the reload (a new session, whose events the server numbers on from the last), the same typing, each event with what it changed:

```json
{
  "events": [
    {
      "id": 26802718873010,
      "msSinceSessionStart": 67,
      "type": "jotai/Query",
      "action": {
        "type": "Search"
      },
      "changes": [
        {
          "path": "Query",
          "before": "",
          "after": "fu"
        }
      ]
    },
    {
      "id": 26802718873011,
      "msSinceSessionStart": 67,
      "type": "jotai/Results",
      "action": {
        "type": "Search"
      },
      "changes": [
        {
          "path": "Results",
          "before": [],
          "after": {
            "__type": "Promise"
          }
        }
      ]
    },
    {
      "id": 26802718873012,
      "msSinceSessionStart": 77,
      "type": "jotai/Query",
      "action": {
        "type": "Search"
      },
      "changes": [
        {
          "path": "Query",
          "before": "fu",
          "after": "fuel"
        }
      ]
    },
    {
      "id": 26802718873013,
      "msSinceSessionStart": 77,
      "type": "jotai/Results",
      "action": {
        "type": "Search"
      }
    },
    {
      "id": 26802718873014,
      "msSinceSessionStart": 118,
      "type": "jotai/Results",
      "changes": [
        {
          "path": "Results",
          "before": {
            "__type": "Promise"
          },
          "after": [
            "fuel cell",
            "fuel line"
          ]
        }
      ]
    }
  ],
  "cursor": "26802718875-26802718873014",
  "timedOut": false
}
```

</HubStep>
<HubStep who="agent" call="The answer">

The search showed the answer of an earlier, slower request: the write function set the results after every `await`, in the order the answers arrived. The results are now derived from the query, so each search starts a request with the write that made it, `Search`: `Results` becomes a promise at 67 ms, and a new one at 77 ms (the event that changes no path, since a promise replaced a promise). Only the newest settles into the state: `["fuel cell", "fuel line"]` at 118 ms. The answer for `"fu"` arrived as before, and changed nothing.

</HubStep>
</HubSession>

## What made it quick {#why-it-worked}

- **The order the store changed in**, which is the order the answers arrived. A list of what the app called, in the order it called it, would have shown `"fu"` before `"fuel"`, which was never the question.
- **A change with no action is still an event**, and says something: no write of yours was running. Two of them after the two searches were the two answers.
- **`args` in the list**, so the two searches read as `"fu"` and `"fuel"` without opening either.
- **`settleMs`**: one call returned both searches and both answers.

The same loop finds the bugs of the other pages: a [family keyed by an object](/libraries/jotai/families#object-params), a [read that throws](/libraries/jotai/what-the-agent-reads#read-throws), an [`onMount` that writes](/libraries/jotai/mounting#on-mount). Every tool, in full: [the loop and its tools](/agent/loop#tools).

<p class="next">Next <a href="/libraries/jotai/reference">rocket-state/adapters/jotai</a></p>
