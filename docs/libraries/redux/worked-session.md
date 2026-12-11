---
title: A Redux race, found by an agent step by step
description: A worked session in which a coding agent finds two createAsyncThunk requests answering out of order, with status, wait_for_event and get_state, fixes the reducer and checks the fix.
---

# A race, found step by step

<p class="lede">A bug that no screenshot explains: typing "fuel" in the search sometimes lists fuse and furnace. Here is the whole session an agent ran to find it, tool by tool, with what each tool returned for the real store.</p>

The app searches its catalogue as you type, with a thunk, and keeps the results in a slice:

```ts
import { configureStore, createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { reduxReporter } from 'rocket-state/adapters/redux';

declare function fetchProducts(query: string): Promise<string[]>;

export const searchProducts = createAsyncThunk('search/run', (query: string) => fetchProducts(query));

const search = createSlice({
  name: 'search',
  initialState: { query: '', status: 'idle', results: [] as string[] },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(searchProducts.pending, (state, action) => {
        state.query = action.meta.arg;
        state.status = 'loading';
      })
      .addCase(searchProducts.fulfilled, (state, action) => {
        state.status = 'idle';
        state.results = action.payload;
      });
  },
});

export const store = configureStore({
  reducer: { search: search.reducer },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(reduxReporter({ identify: 'Shop' })),
});
```

The store reports as `Shop`, the session is on in development, and the agent has the server. What follows is the session.

<HubSession>
<HubStep who="you" call="The prompt">

"Typing *fuel* in the search sometimes shows fuse and furnace. Find out why, and fix it."

</HubStep>
<HubStep who="rocket-state" call="status">

The agent's first call: is the app connected, what does it report, and where is now. It keeps the `cursor`.

```json
{
  "running": true,
  "url": "http://127.0.0.1:62662",
  "appsReportTo": "http://127.0.0.1:62662/events",
  "connected": true,
  "app": "Orbit Supply",
  "sessionStarted": "2026-12-11T18:00:12.090Z",
  "lastReportReceived": "2026-12-11T18:00:12.098Z",
  "cursor": "11443011959-11443011958001",
  "eventsHeld": 1,
  "eventLimit": 100,
  "eventsDroppedOverLimit": 0,
  "eventsNeverReceived": 0,
  "unchangedReportsNotStored": 0,
  "errorEvents": 0,
  "labels": [
    {
      "label": "Shop",
      "source": "redux",
      "events": 1,
      "msSinceLastChange": 26
    }
  ],
  "labelledPods": [
    "Shop"
  ]
}
```

</HubStep>
<HubStep who="browser" call="type" detail='"fu", then "el", in Search'>

It types as a person does, with a pause in the middle: the search box dispatches `searchProducts` after each pause.

</HubStep>
<HubStep who="rocket-state" call="wait_for_event" detail='since: "11443011959-11443011958001", settleMs: 1000'>

Everything that happened since the cursor, collected until a second passed with nothing new: a request and its answer come back in one call.

```json
{
  "events": [
    {
      "id": 11443011958002,
      "msSinceSessionStart": 36,
      "type": "redux/Shop",
      "action": {
        "type": "search/run/pending",
        "meta": {
          "arg": "fu",
          "requestId": "qt1sI4JSriLEooLxyuYhf",
          "requestStatus": "pending"
        }
      },
      "changed": [
        "Shop.search.query",
        "Shop.search.status"
      ]
    },
    {
      "id": 11443011958003,
      "msSinceSessionStart": 44,
      "type": "redux/Shop",
      "action": {
        "type": "search/run/pending",
        "meta": {
          "arg": "fuel",
          "requestId": "5tnaGYtdSExqBEMZOpMZA",
          "requestStatus": "pending"
        }
      },
      "changed": [
        "Shop.search.query"
      ]
    },
    {
      "id": 11443011958004,
      "msSinceSessionStart": 65,
      "type": "redux/Shop",
      "action": {
        "type": "search/run/fulfilled",
        "payload": [
          "fuel cell",
          "fuel line"
        ],
        "meta": {
          "arg": "fuel",
          "requestId": "5tnaGYtdSExqBEMZOpMZA",
          "requestStatus": "fulfilled"
        }
      },
      "changed": [
        "Shop.search.status",
        "Shop.search.results[0]",
        "Shop.search.results[1]"
      ]
    },
    {
      "id": 11443011958005,
      "msSinceSessionStart": 159,
      "type": "redux/Shop",
      "action": {
        "type": "search/run/fulfilled",
        "payload": [
          "fuel cell",
          "fuel line",
          "fuse",
          "furnace"
        ],
        "meta": {
          "arg": "fu",
          "requestId": "qt1sI4JSriLEooLxyuYhf",
          "requestStatus": "fulfilled"
        }
      },
      "changed": [
        "Shop.search.results[2]",
        "Shop.search.results[3]"
      ]
    }
  ],
  "cursor": "11443011959-11443011958005",
  "timedOut": false
}
```

</HubStep>
<HubStep who="agent" call="What the events say">

Two requests, told apart by `meta.requestId`: one for `"fu"`, then one for `"fuel"`. The answer for `"fuel"` arrived first, 65 ms in, and the screen was right. The answer for `"fu"` arrived last, 159 ms in, and its reducer wrote it over: `Shop.search.results[2]` and `[3]`, fuse and furnace. The reducer takes every answer, whichever request it belongs to.

</HubStep>
<HubStep who="rocket-state" call="get_state" detail='path: "Shop.search"'>

The state now, to be sure: the query is `"fuel"`, and the results are those of `"fu"`.

```json
{
  "cursor": "11443011959-11443011958005",
  "path": "Shop.search",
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
<HubStep who="editor" call="edit" detail="src/store/search.ts">

The slice remembers the latest request, and takes only its answer:

```ts
import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';

declare function fetchProducts(query: string): Promise<string[]>;

export const searchProducts = createAsyncThunk('search/run', (query: string) => fetchProducts(query));

export const search = createSlice({
  name: 'search',
  initialState: { query: '', status: 'idle', results: [] as string[], requestId: '' },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(searchProducts.pending, (state, action) => {
        state.query = action.meta.arg;
        state.status = 'loading';
        state.requestId = action.meta.requestId;
      })
      .addCase(searchProducts.fulfilled, (state, action) => {
        // An answer to an earlier request arrives late: it is not the one on screen
        if (action.meta.requestId !== state.requestId) {
          return;
        }
        state.status = 'idle';
        state.results = action.payload;
      });
  },
});
```

</HubStep>
<HubStep who="rocket-state" call="wait_for_event" detail='since: "11443011960-11443011958006", action: "fulfilled", settleMs: 1000, detail: "changes"'>

After the reload (a new session, whose events the server numbers on from the last), the same typing, and only the answers this time, each with what it changed:

```json
{
  "events": [
    {
      "id": 11443011958009,
      "msSinceSessionStart": 66,
      "type": "redux/Shop",
      "action": {
        "type": "search/run/fulfilled",
        "payload": [
          "fuel cell",
          "fuel line"
        ],
        "meta": {
          "arg": "fuel",
          "requestId": "_jBueIDZZpKPdCiwCrOIk",
          "requestStatus": "fulfilled"
        }
      },
      "changes": [
        {
          "path": "Shop.search.status",
          "before": "loading",
          "after": "idle"
        },
        {
          "path": "Shop.search.results[0]",
          "after": "fuel cell"
        },
        {
          "path": "Shop.search.results[1]",
          "after": "fuel line"
        }
      ]
    },
    {
      "id": 11443011958010,
      "msSinceSessionStart": 160,
      "type": "redux/Shop",
      "action": {
        "type": "search/run/fulfilled",
        "payload": [
          "fuel cell",
          "fuel line",
          "fuse",
          "furnace"
        ],
        "meta": {
          "arg": "fu",
          "requestId": "omxieTNAS16TVApIZx_bs",
          "requestStatus": "fulfilled"
        }
      }
    }
  ],
  "cursor": "11443011960-11443011958010",
  "timedOut": false
}
```

</HubStep>
<HubStep who="agent" call="The answer">

The search showed the results of an earlier, slower request: `createAsyncThunk` dispatches every answer in the order the answers arrive, and the reducer took the last one. It now keeps the id of the latest request and ignores the others. Checked: the late answer for `"fu"` still arrives, 160 ms in, and changes nothing; `Shop.search.results` holds the two fuel parts.

</HubStep>
</HubSession>

## What made it quick {#why-it-worked}

- **The order the reducers ran in**, which is the order the answers arrived. A list of what the app called, in the order it called it, would have shown `"fu"` before `"fuel"`, which was never the question.
- **`meta.arg` and `meta.requestId` in the list**, three levels of every action, so two requests of one thunk read as two without opening either.
- **`settleMs`**: one call returned both requests and both answers.
- **An action that changed nothing is still an event.** The fix is proved by the late answer being there, with no changes, rather than by its absence.

The same loop finds the bugs of the other pages: a [state changed in place](/libraries/redux/what-the-agent-reads#changed-in-place), a [dispatch that threw](/libraries/redux/what-the-agent-reads#errors), a [listener that dispatched](/libraries/redux/async#listeners) what it should not. Every tool, in full: [the MCP server's reference](/reference/mcp#tools).

<p class="next">Next <a href="/libraries/redux/reference">rocket-state/adapters/redux</a></p>
