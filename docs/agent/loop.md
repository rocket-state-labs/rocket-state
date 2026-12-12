---
title: The loop and the tools
description: The two calls an agent makes around every action, and each of the eight tools of npx rocket-state mcp - what it is told, what it takes, and what it returns.
---

# The loop and the tools

<p class="lede">An agent learns what an action did in two calls: one before, whose cursor marks now, and one after, which returns everything since. Six tools read and two switch the server's listening. None of them changes your app.</p>

<AgentFlow flow="loop" />

## The loop {#the-loop}

The server describes this loop to every client that connects:

1. **`status`**, and keep its `cursor`. It marks now.
2. **Act in the app**: a click in the browser the agent drives, a tap in the simulator, a request, a test.
3. **`wait_for_event`** with that cursor and `detail: "changes"`, and `settleMs` when the action starts a request. It returns the events, each change with its value before and after.
4. **`get_event`** with an `id`, only for more of one event.

The agent never sleeps for a fixed time and never guesses from a screenshot whether the click landed: `wait_for_event` returns the moment the first event arrives, and says so when nothing came.

## The eight tools {#tools}

Each tool as the server lists it to a client. Pick one to read what your agent is told about it, word for word, and every argument it takes.

<ToolDeck />

Every result carries a `cursor`. Given back as `since` (or as `cursor`, which means the same), it asks for what came after.

## `status` {#status}

The first call, and the one to make whenever a result is unexpectedly empty. Of an app with no pods, reporting a Redux store and a Zustand store:

```json
{
  "running": true,
  "url": "http://127.0.0.1:7843",
  "appsReportTo": "http://127.0.0.1:7843/events",
  "connected": true,
  "app": "Orbit Supply",
  "sessionStarted": "2026-12-11T08:11:43.590Z",
  "lastReportReceived": "2026-12-11T08:11:43.607Z",
  "cursor": "55101763452-55101763446060",
  "eventsHeld": 2,
  "eventLimit": 100,
  "eventsDroppedOverLimit": 0,
  "eventsNeverReceived": 0,
  "unchangedReportsNotStored": 0,
  "errorEvents": 0,
  "labels": [
    { "label": "Shop", "source": "redux", "events": 1, "msSinceLastChange": 291 },
    { "label": "Ui", "source": "zustand", "events": 1, "msSinceLastChange": 291 }
  ],
  "labelledPods": ["Shop", "Ui"]
}
```

| Field | Tells the agent |
| :-- | :-- |
| `running`, `url`, `appsReportTo` | The server listens, and where apps report to |
| `connected`, `app`, `lastReportReceived` | An app reports, under its `name`, and when it last did |
| `cursor` | Now: pass it to `wait_for_event` after acting |
| `labels` | Every label, its `source` (`redux`, `pod`, `useState`, ...), its event count and how long since it changed; `ended`, `warning` and `unchangedRepeats` where they apply |
| `errorEvents`, `latestError` | How many events held carry an error, and the newest |
| `eventsDroppedOverLimit`, `eventsNeverReceived` | Events let go of over `lru`, and reports that never arrived |
| `unchangedReportsNotStored` | Reports of a store that changed nothing, counted and not stored |
| `refusedReportsFrom` | Pages that tried to report and were turned away |

## `wait_for_event` {#wait-for-event}

Waits until an event arrives after the cursor, and returns it with those that came with it. With `settleMs` it goes on collecting until the app has been quiet that long, so a click, its request and the answer come back in one call (`settleMs: 300`, a Redux Toolkit thunk):

```json
{
  "events": [
    {
      "id": 10546892754004,
      "msSinceSessionStart": 245,
      "type": "redux/Shop",
      "action": { "type": "cart/added", "payload": "rocket" },
      "changes": [{ "path": "Shop.cart.items[0]", "after": "rocket" }]
    },
    {
      "id": 10546892754005,
      "msSinceSessionStart": 245,
      "type": "redux/Shop",
      "action": {
        "type": "products/load/pending",
        "meta": { "requestId": "ufAiECmDVgUcAAea__sLu", "requestStatus": "pending" }
      },
      "changes": [{ "path": "Shop.cart.loading", "before": false, "after": true }]
    },
    {
      "id": 10546892754006,
      "msSinceSessionStart": 326,
      "type": "redux/Shop",
      "action": {
        "type": "products/load/fulfilled",
        "payload": ["rocket", "helmet"],
        "meta": { "requestId": "ufAiECmDVgUcAAea__sLu", "requestStatus": "fulfilled" }
      },
      "changes": [
        { "path": "Shop.cart.products[0]", "after": "rocket" },
        { "path": "Shop.cart.products[1]", "after": "helmet" },
        { "path": "Shop.cart.loading", "before": true, "after": false }
      ]
    }
  ],
  "cursor": "10546892755-10546892754006",
  "timedOut": false
}
```

- **`timeoutMs`** is how long to wait for the first event: 5 seconds by default, 30 at most. On a timeout the result says `timedOut: true`.
- **A whole call lasts 30 seconds at most** and returns at most twenty events, however long it settles.
- **Without a cursor** it waits for the next event after now.

## Filters {#filters}

`wait_for_event` and `list_events` take the same filters, so an agent waits for exactly the event it expects and leaves out what is noisy. An event must pass every filter given, and none under `except`.

| Filter | Use it when | For example |
| :-- | :-- | :-- |
| `source` | Only one library or kind of event matters | `"redux"`, `["pod", "broadcast"]`, `"error"` |
| `label` | Only one store or pod matters, by its exact label | `"Shop"` |
| `path` | Only one part of the state matters: a change at, below or above it | `"Cart.items"` |
| `action` | The event you expect has an action you can name | `"fulfilled"`: wait until a request is done |
| `error` | You want to know whether something threw | `true` |
| `except` | Something noisy hides the rest | `{ "label": ["Clock", "Mouse"] }` |
| `match` | You know part of the type or of the origin | `"AddButton"` |

The `action` filter reads an action's `type` alone. An action that has none, as the `{ batched: [...] }` list a reducer hook of [React's hooks](/libraries/react/what-the-agent-reads) reports for several actions in one commit, never matches it, and `except: { action }` never leaves it out: find such an event by its `label` or `source`, or with `match` on its type or origin.

When a wait times out and the filters left events out, the result says so, and the agent widens its filters instead of concluding that nothing happened:

```json
{
  "events": [],
  "cursor": "64525922443-64525922442015",
  "timedOut": true,
  "notMatching": "1 events arrived after the cursor that the filters left out: the app did act"
}
```

## `get_state` {#get-state}

The current value of every label, or of the parts asked for: `path` (`"Cart.items[0]"`) for one, `paths` for up to twenty in one call, `depth` for how many levels (4 by default). A label that ended answers with `ended`, not with a wrong path.

```json
{
  "cursor": "55101763451-55101763446056",
  "path": "Checkout",
  "state": {
    "value": "paying",
    "status": "active",
    "handles": ["CANCEL", "xstate.done.actor.payment"],
    "context": { "total": 40, "receipt": null },
    "children": {
      "payment": { "status": "active", "input": { "total": 40 }, "src": "charge" }
    }
  }
}
```

A path is written as code writes it, and every path a tool returns reads back through `get_state` as it is: `Shop.cart.items[0]`, `Rollout["eu.west"]`, `Users.get("u1").name`, `["Catalog.preview"].summary` for a label with a dot in it.

## `find_in_state` {#find-in-state}

Searches every label at once, by a part of a key or a value (`text`) or by a regular expression (`pattern`), so an agent never pages through nine stores to find one id:

```json
{
  "cursor": "59433540845-59433540844019",
  "matches": [{ "path": "Shop.cart.customer.email", "on": "value", "value": "ada@example.com" }]
}
```

`in` limits it to `keys` or `values`, `path` to one part of the state, and `maxResults` to how many come back (20 by default).

## `list_events` and `get_event` {#list-events}

- **`list_events`** returns what happened after a cursor, oldest first, page by page (`limit`, 20 by default): the same events and filters as `wait_for_event`, without waiting. `hasMore` says another page follows, and `notHeld` counts events the server does not have.
- **`get_event`** returns one event by its `id`, deeper than a list shows it: every path it changed with its value before and after, its whole action, what triggered it. With `include: "value"`, the whole value the label held after it.

## Results that fit {#sizes}

Every result of `get_state`, `list_events`, `get_event` and `wait_for_event` fits a budget, `maxChars` (24,000 characters by default, 60,000 at most), because an agent pays for every token it reads:

- Long lists, wide objects and long strings are cut at every level, and every cut says how much it left out: `"… (+2980 more items)"`.
- A result too large is shown less deep, and says the depth it used (`depthUsed`, `shallower`).
- A whole state too large comes back as an outline: each label's source, kind, size and first keys, from which the agent asks for one part with `path`, or several with `paths`.
- The largest result is still shown in the conversation: Claude Code saves a text result longer than 50,000 characters to a file unless the tool declares a size, and the tools that take `maxChars` declare 60,000.
- A page of events too large keeps the events that fit and says how many it cut. Its cursor goes on from the last one shown.

## Good to know {#good-to-know}

- **An argument a tool does not take is refused**, with the list of those it does: a typo never returns the whole session as though it had been read.
- **Every tool that looks at state only reads.** An agent can inspect your app as much as it likes and never change it; it changes state the way a user does, through the app.
- **One server shows one app.** A reload starts a new session: an old cursor returns everything of the new one, and an old `id` finds nothing.
- **`status` cannot tell an idle app from a closed one.** It hears from the app only when the app reports, and says `quiet` once nothing has arrived for half a minute.

Every argument and every field returned: [the reference](/reference/mcp#tools).

<p class="next">Next <a href="/agent/events">What the agent reads back</a></p>
