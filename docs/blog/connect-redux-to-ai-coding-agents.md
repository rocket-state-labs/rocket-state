---
title: "Redux MCP Server: Connect Redux to Claude Code and Cursor"
description: Add one development-only middleware to a Redux or Redux Toolkit store, and Claude Code, Cursor or any MCP client reads each action and the state it changed.
date: 2026-12-11
author: rocket-state-team
topic: integrations
keywords:
  - Redux
  - Redux Toolkit
  - MCP
  - Claude Code
  - Cursor
  - AI coding
  - debugging
  - adapters
takeaways:
  - Rocket State reads a Redux or Redux Toolkit store through one middleware, reduxReporter, so the tool results list every action and the state paths it changed, with no migration of your store.
  - "Put the reporter last in the middleware chain: in our run, placed before a middleware that refuses an action, it reported an action no reducer ever received."
  - "Reporting is for development: behind a NODE_ENV check, our minified production bundle held no mention of the reporter, the session switch or the package."
  - "Secrets are redacted by the name of a key, and an actionSanitizer covers a bare string payload such as a refreshed token: in our run it removed the payload from the report."
  - "The server's tools read what the app reported and wait for the next event after an action; none of them changes your store."
faq:
  - question: Does it work with RTK Query?
    answer: "Yes. The project's tests run the reporter against RTK Query. RTK Query keeps its cache in the store, so each query's status and data read as state, and its requests are actions. Put the reporter after the API's middleware, getDefaultMiddleware().concat(api.middleware, reporter). To quiet RTK Query, use actionsDenylist: 'api/' with a stateSanitizer that drops the cache."
  - question: Does the Redux DevTools extension still work?
    answer: The extension is not told of a store the reporter reports, so what it shows does not change. The reporter's quieting options carry the same names as the extension's, so one object can serve both.
  - question: How do you use it with Next.js, where a store is made for each request?
    answer: The project's setup page says to turn the session on in the browser only, so the server's stores report nothing, and to keep the reporter in makeStore(). It has the full 'use client' provider.
order: 7
---

A coding agent can click through your app, but what it sees is the page. It cannot see what the app remembered when it clicked. That remembered information is state, and in a Redux app it lives in one object, the store. The store changes only when your code dispatches (sends) an action, a plain object such as `{ type: 'cart/added' }`, to the reducers, the functions that compute the new state.

The fix is small. Add one middleware (a function that sees each action on its way to the reducers) called `reduxReporter`, which watches and sends a copy to a local server, and turn on one development-only switch. Your agent's client then starts Rocket State's MCP server (MCP, the Model Context Protocol, is how an agent calls tools), and its results list each action, its payload and the paths of state it changed. Your reducers and your Redux version stay as they are. We build Rocket State, an open-source project, and the adapter (the piece that connects one library) described here is part of it.

<BlogVisual id="reduxConnect.flow" />

## What do you need before you start?

- Node 18 or later.
- A Redux store: Redux 1.0.0 or later, or Redux Toolkit 1.0.3 or later. The project tests each release on its own: <Fact name="releases.redux" /> releases of Redux and <Fact name="releases.redux-toolkit" /> of Redux Toolkit.
- A way to act. The server reads what the app reported; the action comes from a browser tool the agent drives, a test, or yourself.
- An MCP client, such as Claude Code, Cursor or Codex.
- `npm install rocket-state`. The [Redux guide](/libraries/redux/) always shows the current API.

A note on the example: Redux's repository has a `shopping-cart` example, but its README calls it outdated and it uses plain Redux 4, not Toolkit. We use a small cart written with Toolkit's `createSlice`, and cover plain Redux in its own section.

## How do you add the reporter to a Redux Toolkit store?

`reduxReporter()` takes options, and `identify` is the store's label; it reports the store's state and every action to the session, the connection your stores report to. The lines that matter in `store.ts`:

<<< @/../recipes/blog/connect-redux-to-ai-coding-agents/store.ts#store

The full example is in the repository:

<RecipeSource path="blog/connect-redux-to-ai-coding-agents" />

`identify: 'Shop'` is the store's name for the agent. It becomes the event type `redux/Shop` and the first part of every path, such as `Shop.cart.total`. Give each store its own. The `middleware` callback is Toolkit's documented way to add to the defaults with `.concat()`; Toolkit 1.0.3 to 1.3 take the list itself. The reporter imports nothing of Redux, never changes a state or an action, and never throws into your store. Its entry has a gzip limit of <Fact name="size.rocket-state/adapters/redux" />.

## How do you turn the session on and keep it out of production?

Turn the session on once, in your app's entry, in development:

<<< @/../recipes/blog/connect-redux-to-ai-coding-agents/main.ts#enable

Order does not matter: in our capture the store was created before the session started, and the server still showed it. Until a session is on, the reporter sends nothing. Vite writes the check as `import.meta.env.DEV`; the other bundlers are in [Out of your production build](/agent/production).

### Optional: check what a production bundle holds

We bundled these two files with esbuild, `@reduxjs/toolkit` left external (the bundling is part of this article's capture). The development bundle was <Fact name="reduxConnect.devBytes" /> bytes and held the package's code and the server address. The minified production bundle was <Fact name="reduxConnect.minifiedBytes" /> bytes and mentioned neither the reporter, the switch nor the package. An unminified production bundle still held the dead `if (false)` branches with the names in them, so read the minified output, which is what a production build ships.

## How do you connect Claude Code, Cursor and other agents?

Your agent's client starts the server. In Claude Code, everything after `--` is the server's own command line:

```bash
claude mcp add rocket-state -- npx rocket-state mcp
```

Add `--scope project` to write it to a `.mcp.json` the team shares; Claude Code then asks each person to approve it. Cursor, Codex and other clients start the same command, and the [connection page](/agent/connect#clients) lists the configuration entry for each.

The server listens on `127.0.0.1`, port <Fact name="mcp.port" />, where the app sends by default. It lists <Fact name="mcp.tools" />: `status`, `get_state`, `find_in_state`, `list_events`, `get_event`, `wait_for_event`, and `stop_server` and `start_server` for its own listening. None changes your app.

## What do the tool results show when `cart/added` is dispatched?

The loop is two calls around each action: `status`, whose `cursor` marks "now"; the action, made by a click or a test; then `wait_for_event` with that cursor and `detail: "changes"`. Our script made the calls below, the way an MCP client does, against the real server (`main.ts`); no model took part, so what follows is what the tools return. `status`, trimmed to the fields that matter:

<<< @/.vitepress/theme/blog/articles/connect-redux-to-ai-coding-agents/captured/status-cart.json

The `events: 1` is the store itself: a store is reported as soon as it is connected, before any action. Then the script dispatched `added({ id: 'fuel-cell', price: 40 })`, and `wait_for_event` with <code>{ "since": "<Fact name="reduxConnect.cursor" />", "detail": "changes" }</code> returned (whitespace reformatted, nothing else changed):

<<< @/.vitepress/theme/blog/articles/connect-redux-to-ai-coding-agents/captured/wait-cart.json

(`msSinceSessionStart` is trimmed.) `type` names the library and your label. `action` is the action as it reached the reducers, payload included. `changes` lists each path that holds another value, with `before` and `after`; a missing side did not exist. Without `detail: "changes"` the event lists only the paths, which is shorter. `get_state` with `path: "Shop.cart"` returns the cart as the store holds it.

<BlogVisual id="reduxConnect.fields" />

Whoever reads this result learns three things no screenshot gives. The click reached the store. This action did it, with this payload. And if the badge still reads 0 while `Shop.cart.total` is 40, the store is right and the fault is in the component that shows it; if no event followed the click, the click never reached the store. An event says what the store did; which component to change is still yours to read.

## Where does the reporter go in the middleware chain?

Last. The reporter reports what reaches it, and that should be what reaches your reducers. We tested the difference with a middleware of our own that refuses a second cart item (`placement.ts`), once with the reporter before it and once after. Both stores received `cart/added` for `fuel-cell`, then for `antenna`:

| Reporter position | Events for the second add | Cart in the store |
| :-- | :-- | :-- |
| Before the refusing middleware | `cart/added` with payload `antenna` and no `changes` | `["fuel-cell"]` |
| After it (last) | No event | `["fuel-cell"]` |

<BlogVisual id="reduxConnect.lanes" />

With the reporter first, the result reads as an action that changed nothing, though no reducer ever received it. With the reporter last, the refused action leaves no event. The same rule holds for RTK Query, which the project's tests cover: put the reporter after `api.middleware`. A thunk is a function, not an action, so it is not an event; the actions it dispatches are.

## How do you keep secrets and action payloads out of the report?

Redaction works on the name of a key. Before anything leaves your app, the value under a key that names a secret is replaced with `{ "__type": "Redacted" }`, in the state, in every action and in `meta`. The default list covers `password`, `secret`, `credential`, `authorization`, `api_key`, `private_key`, `jwt`, cookies and any key that ends in `token`. The report goes to `127.0.0.1` and is kept in memory, but what a tool returns is read by your agent and so reaches its model provider: treat it as you would any file you let the agent open.

A key-based guard cannot see a value that has no key. We ran two actions against a store labelled `Account`, with synthetic values (`account.ts`). A sign-in whose payload is an object was reported as:

<<< @/.vitepress/theme/blog/articles/connect-redux-to-ai-coding-agents/captured/action-signed-in.json

A refresh whose payload is the bare token string was reported as written:

<<< @/.vitepress/theme/blog/articles/connect-redux-to-ai-coding-agents/captured/action-refreshed.json

Two ways to fix it: pass secrets in an object under a key the list names, or give the reporter an `actionSanitizer` that removes the payload. With this one, the same event read <code><Fact name="reduxConnect.sanitizedAction" /></code>:

<<< @/../recipes/blog/connect-redux-to-ai-coding-agents/account.ts#sanitizer

<BlogVisual id="reduxConnect.leaves" />

The reporter also takes Redux DevTools' option names: `actionsDenylist`, `actionsAllowlist`, `predicate` and `stateSanitizer`. To leave a whole store out, use the session's `except: ['Account']`. See [Choose what is reported](/libraries/redux/options).

## What about plain Redux with `createStore`?

The reporter works on plain Redux the same way: last in `applyMiddleware`. `legacy_createStore` is the name Redux gives to `createStore` for code that does not want the deprecation notice. Our store follows the shape of the Redux repository's cart example (a thunk that checks stock, then dispatches `ADD_TO_CART`); we wrote the code again and used none of the example's:

<<< @/../recipes/blog/connect-redux-to-ai-coding-agents/legacy-store.ts#store

The full example is in the repository, in the same folder (`legacy-store.ts`). Dispatching `addToCart('rocket')` gave one event, `ADD_TO_CART`, with the changes `Shop.cart.addedIds[0]` and `Shop.inventory.stock.rocket` from 2 to 1; the thunk itself produced none (Redux <Fact name="reduxConnect.redux" />). Before Redux 3.1, write `applyMiddleware(reporter)(createStore)(reducer)`; under Redux 3's TypeScript types, cast the reporter to `Middleware`.

Plain Redux is also where a hand-written reducer can change its state in place. Redux's style guide says "Mutating state is the most common cause of bugs in Redux applications", because subscribers that compare objects are never told. When a reducer pushed into its state in our run, the event carried `changedInPlace: true`, and `get_event` added a hint in words. `createSlice` does not produce this, because Immer makes a new state for every change. For a store you cannot add a middleware to, `reportReduxStore(store, { identify })` reports each change but names no action.

## What if no event shows up?

Some causes are specific to Redux. For `connected: false`, a wait that timed out, and the rest, see the [troubleshooting page](/agent/troubleshooting).

| What the tool results show | What it can mean |
| :-- | :-- |
| An event with `changedInPlace: true` | A reducer or other code changed the state in place |
| An event with no `changes` | The action reached the store and no reducer changed anything, or the reporter sits before a middleware that refused it |
| No event after a click that starts a thunk | A thunk is not an event; a `createAsyncThunk` whose `condition` returns false dispatches nothing, so no event follows |
| A console warning that two stores are reported under one label | A store was made twice (hot reload, React StrictMode, a store per request); the server shows the one that changed last, so give each store its own label |
| The state is right and the screen is not | The fault is in rendering, not in the store |

<BlogVisual id="reduxConnect.noEvent" />

The warning in the fourth row is real: in development our run printed <code><Fact name="reduxConnect.duplicateWarning" /></code> (`two-stores.ts`).

## What does it report, and where does it fit best?

The adapter reports what a Redux store tells it: the action, the state and each path that changed.

- **The action names the change.** Redux records what happened, not where it was dispatched from, so the events carry the action's type rather than a file, component or stack, and you find the code from the type. Rocket State's own engine adds the origin of a write.
- **The tools read.** They report what the store did and do not dispatch, so a browser tool, a test or you make the action happen, exactly as a user's click does. Reactotron's [MCP server](https://docs.infinite.red/reactotron/mcp/) takes the other side of that trade: its page describes React Native apps, says it can read the timeline, the latest state snapshot and the network log, and can dispatch Redux actions and replace the state. Choose by whether you want the agent to drive the store.
- **Development only.** With the session and the reporter behind the `NODE_ENV` check, as above, our minified production bundle held none of the package, so it sends nothing ([Out of your production build](/libraries/redux/setup#production)); production monitoring, network tracing and tests keep their own tools.
- **A cost while a session is on.** Each action writes the state down as JSON, which is what gives the exact changed paths. For a very large state, report one slice or trim it with `stateSanitizer`. The server keeps the latest <Fact name="mcp.eventLimit" /> events and the latest state of each label.
- **Changes without an action of their own.** `reportReduxStore()` names no action, and `replaceReducer()` and an injected slice are reported with the next action.

It fits best when an agent drives the app and has to chase runtime bugs. Redux DevTools stays beside it for your own debugging, and a unit test pins down pure reducer logic. Nothing here asks you to leave Redux; [Rocket State vs. Redux Toolkit: Which Should You Choose?](/blog/rocket-state-vs-redux-toolkit) compares Toolkit with Rocket State's own engine if you are curious.

## What should you do next?

Add the reporter to one store, connect your client, and ask your agent: "Add a fuel cell to the cart and tell me what that changed." Then read the [Redux guide](/libraries/redux/) for options, thunks, RTK Query and several stores. Related: [How to Debug React Applications With Claude Code and MCP](/blog/debug-react-with-claude-code-and-mcp), [How to Debug Zustand State With AI and MCP](/blog/debug-zustand-with-ai-and-mcp) and [Keep Your State Library. Give Your AI Superpowers.](/blog/keep-your-state-library)
