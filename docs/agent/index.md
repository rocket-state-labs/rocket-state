---
title: Give your agent your state
description: A coding agent that drives your app sees the screen. Rocket State's MCP server shows it what every click did to your state, in the library you already use or in Rocket State's own engine.
---

# Give your agent your state

<p class="lede">A coding agent that clicks through your app sees pixels. Give it your state and it reads what each click did: which store changed, the action that changed it and who made the call where those are named, what that woke up, and what threw. It works with the state library you already have, with Rocket State's own engine, or with both in one app.</p>

<MovedAnchors from="mcp" />

<div class="rs-visual vp-raw rs-bay">
<AgentScene />
</div>

## Two ways in {#two-doors}

Both lead to the same server and the same tools. Pick the one that matches your app today.

<AgentDoors />

- **The library you have.** Redux and Redux Toolkit, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState and XState Store, TanStack Query and React's own hooks each have an adapter of one call. Nothing to migrate, and none of Rocket State's engine in your app. [Find your library](/libraries/).
- **The engine.** Pods, Rocket State's own state, report every write, with the origin you give it, and every reaction with the change that woke it. [Build something in 5 minutes](/learn/quickstart).
- **Both.** An app moving to pods one screen at a time reports its stores and its pods in one session: [Alongside pods](/agent/session#alongside-pods).

## What your agent gets {#what-it-gets}

Ask it something the screen cannot answer: "Add a fuel cell to the cart and tell me what that changed." It calls `status`, clicks, then calls `wait_for_event` with the cursor `status` gave it. The answer is the event itself:

```json
{
  "events": [
    {
      "id": 55101763446002,
      "msSinceSessionStart": 411,
      "type": "redux/Shop",
      "action": { "type": "cart/added", "payload": "fuel-cell" },
      "changes": [
        { "path": "Shop.cart.items[0]", "after": "fuel-cell" },
        { "path": "Shop.cart.total", "before": 0, "after": 40 }
      ]
    }
  ],
  "cursor": "55101763447-55101763446002",
  "timedOut": false
}
```

It now knows three things no screenshot tells it:

- **The click reached the state.** `redux/Shop` is your Redux store, under the label you gave it.
- **What did it.** `cart/added`, with its payload, exactly as it reached the reducers.
- **Where a bug is.** If the cart on screen is still empty, the store is right and the fault is in the component that reads it. If no event followed the click, the click did not reach the reported state ([the few other causes](/agent/troubleshooting)).

That is one loop, two calls per action, and it is the same whatever holds the state: a Zustand store is `zustand/Ui`, a pod is `pod/Cart`, a TanStack Query query is `tanstackQuery/Queries ["todos"]`.

## Three steps {#three-steps}

<Cards columns="3">
<Card title="Run the server" href="/agent/connect" tag="Once per machine">

The server ships in the package. Add it to Claude Code, Cursor, Codex or any MCP client.

</Card>
<Card title="Turn a session on" href="/agent/session" tag="One line in your app">

One switch in your app's entry file, behind a development check.

</Card>
<Card title="Label your state" href="/libraries/" tag="One line per store">

Each store reports under a name of its own, through the adapter of its library.

</Card>
</Cards>

## Everything here {#map}

| You want to | Read |
| :-- | :-- |
| Start the server and connect Claude Code, Cursor or Codex | [Run the server, connect your agent](/agent/connect) |
| Turn reporting on in an app, with or without pods | [Turn a session on](/agent/session) |
| Know each tool and the loop an agent works in | [The loop and the tools](/agent/loop) |
| Read an event: its type, origin, action, changes, errors | [What the agent reads back](/agent/events) |
| Keep passwords and tokens in the app | [What never leaves the page](/agent/redaction) |
| Have the agent see what threw | [Tell the agent what threw](/agent/errors) |
| Report a moment that changes no state | [Events of your own](/agent/broadcast) |
| Report a store no adapter serves | [Any other store](/agent/any-store) |
| Keep all of it out of production | [Out of your production build](/agent/production) |
| Find why something is missing | [When something does not show up](/agent/troubleshooting) |

<p class="next">Next <a href="/agent/connect">Run the server, connect your agent</a></p>
