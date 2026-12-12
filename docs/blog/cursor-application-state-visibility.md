---
title: Give Cursor Real-Time Visibility Into Your App State
description: Connect Cursor to a local MCP server, label a Zustand store, and read what each click changed. A real drawer bug, traced to its cause and fixed.
date: 2026-12-11
author: rocket-state-team
topic: ai-coding
keywords:
  - Cursor
  - MCP
  - Zustand
  - React
  - debugging
  - application state
  - mcp.json
takeaways:
  - "Rocket State's local MCP server and one reporter per Zustand store are all that Cursor needs to read your app's state: one entry in .cursor/mcp.json and one middleware per store."
  - 'Comparing the store with the page shows where a bug lives: when the store holds the right value and the screen does not, the fault is in rendering.'
  - In the drawer bug below, the events showed that the click reached the store, so we looked at how the drawer reads it, and a change in how it reads the store fixed it.
  - "No tool writes to your app: six read what the app reported, and two start and stop the server's own listening. A person, or a separate browser tool you set up, does the clicking, and the session runs in development only."
faq:
  - question: Does it work if my Zustand store uses persist or devtools?
    answer: Yes. Put zustandReporter() inside the other middlewares, around the function that makes the state. Inside persist, a hydration from storage is marked with the origin persist, so it can be told from your own writes. Inside devtools, each write keeps its name.
  - question: What if I cannot change the place where a store is created?
    answer: Use reportZustandStore(store, { identify }) from the same entry. It reports every change but names no action, because a store tells its listeners that it changed and never who changed it. Use one of the two ways for a store, not both, or each change is reported twice.
  - question: Can the server change my app?
    answer: No tool writes to your app. Six tools read what the app reported, and two, stop_server and start_server, turn the server's listening off and on. State changes the way a user changes it, through the app.
order: 13
---

You ask Cursor's agent to fix a cart drawer that will not open. The badge counts up, the button works, and nothing slides in. Reading the code does not say what the app did when you clicked. This article shows how to give the agent evidence instead. You add one local MCP server to Cursor (MCP, the Model Context Protocol, is the standard way an editor lets an AI agent call tools), and you label your Zustand stores (Zustand is a React library that keeps state, the information an app remembers, such as what is in the cart and whether the drawer is open). Then the server's tools return each change to that state, which you compare with what the screen shows. We trace a real bug from one event to a fix. A script of ours made the tool calls shown here, against the real server, so each result repeats exactly. [What happens when your AI coding agent can actually see your application state](/blog/when-your-ai-agent-can-see-application-state) makes the wider case.

## What do you need before you start?

You need an app that uses Zustand, Node <Fact name="cursor.node" /> or later, and Cursor. Our code ran on Zustand <Fact name="cursor.zustand" />, React <Fact name="cursor.react" /> and the `rocket-state` package at <Fact name="cursor.release" />. The Zustand adapter (the small module that reads a Zustand store and reports it to the server) is tested on every Zustand release from <Fact name="cursor.zustandFrom" />, with <Fact name="cursor.zustandLeftOut" /> left out: see [tested releases](/libraries/zustand/releases).

```bash
npm install rocket-state
```

The server ships inside that package and has no dependencies of its own. Pin the version while Rocket State is a pre-release; the [agent setup page](/agent/connect) keeps the command current.

## How do you connect the MCP server to Cursor?

You add an `mcpServers` entry to a file called `mcp.json`, and the editor starts the server for you. The vendor's documentation says to create `.cursor/mcp.json` in your project for project-specific tools, or `~/.cursor/mcp.json` in your home folder for tools in every project. A project file you commit gives your team the same setup.

```json
{
  "mcpServers": {
    "rocket-state": { "type": "stdio", "command": "npx", "args": ["rocket-state", "mcp"] }
  }
}
```

The vendor's page lists `type` as required for a local server, with the value `"stdio"`, so the entry carries it. The rest is the entry on Rocket State's [connect page](/agent/connect#clients). Save the file and restart the editor, as the documentation says. Then open Customize in the sidebar and look for `rocket-state` among your servers. If something fails, the documentation points to the Output panel, where you select MCP Logs. By default the editor asks you to approve a tool before it runs, so expect to approve the first few calls.

The server listens on <Fact name="cursor.host" /> at port <Fact name="mcp.port" /> for your app to report, and answers the editor over standard input and output. We started the `rocket-state mcp` server built from this repository, the one the entry's `npx rocket-state mcp` runs from the package, and asked it for its tools: <Fact name="cursor.tools" />. Three matter here: `status`, `wait_for_event` and `get_state`.

<BlogVisual id="cursor.flow" />

## How do you label a Zustand store so the server can report it?

You wrap the function that creates the store in `zustandReporter()` and give it a name. A reporter is middleware (code that wraps a store's creation to add behaviour) that sends each change to the server, and the name is the label under which the server lists the store. The example shop has two stores, `Cart` and `Ui`. This is `Ui`:

<<< @/../recipes/blog/cursor-application-state-visibility/stores.ts#ui

The full example is in the repository: the two stores, the drawer before and after the fix, the page, its tests and the script that played the agent's side (`docs/scripts/blog-captures/cursor-application-state-visibility.mjs`).

<RecipeSource path="blog/cursor-application-state-visibility" />

Two details matter. The reporter goes inside `devtools` and any other middleware, around the function that makes the state, so it sees each write with its name ([where it goes](/libraries/zustand/middlewares)). And the third argument of `set`, such as `'drawer/opened'`, is the write's name, which the server reports as the action. A write you do not name is still reported, with what it changed and no action.

Then turn the session on once, in your app's entry file, in development only:

```ts
import { rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}
```

`Orbit Supply` is the name `status` shows for the app, a made-up shop we use in these examples. With that check, the session never starts in a production build, so nothing reports. To ship none of the package, put the reporter behind the same check ([Out of your production build](/libraries/zustand/setup#production)). With Vite, write the check as `import.meta.env.DEV`.

## What is the bug?

The drawer stays shut when it should be open. The "Add a fuel cell" button adds an item to the cart and then opens the drawer, and the drawer component reads the store like this:

<<< @/../recipes/blog/cursor-application-state-visibility/DrawerBuggy.tsx#drawer

From the outside you see only that the badge shows 1 and the drawer is shut. The fault could be in the button, in the store or in the drawer, and the code does not settle which.

## What do you ask Cursor to do?

You ask for evidence before a fix, and you say who clicks. Here is a prompt that asks for it. The calls it names are the ones our script made in the next section.

> The cart badge goes to 1 when I click "Add a fuel cell", but the drawer stays closed. Use the rocket-state tools. Call `status` and keep its cursor, then tell me to click. After I click, call `wait_for_event` with that cursor and `detail: "changes"`, then `get_state`. Tell me whether the state or the rendering is wrong before you change any code.

The tools work as two calls around each action. `status` returns a cursor that marks "now". You act in the app. `wait_for_event` with that cursor returns every event since, and with `detail: "changes"` each changed path with its value before and after ([the loop and the tools](/agent/loop)).

One boundary to keep clear. The server never clicks anything. The click comes from you, or from a separate browser tool you set up. This article does not assume that Cursor has such a tool, and does not need one: asking you to click is enough.

## What does the server return when you click?

It returns two events from one click, and the second is the answer. Our script made the same calls described above, a jsdom page stood in for the browser, and its click was made by code. The results below were trimmed only by leaving out fields that did not matter, never edited.

`status` shows the app connected, with two labels:

<<< @/.vitepress/theme/blog/articles/cursor-application-state-visibility/captured/status-before.json

After the click, `wait_for_event` with that cursor returned:

<<< @/.vitepress/theme/blog/articles/cursor-application-state-visibility/captured/wait-before.json

<BlogVisual id="cursor.loop" />

The click reached the app, because two events arrived. `cart/add` put the fuel cell in `Cart.items`. `drawer/opened` changed `Ui.drawerOpen` from `false` to `true`. A `get_state` call confirmed `Ui.drawerOpen` is <Fact name="cursor.drawerOpenState" />.

The page told a different story. Reading it back after the click gave <Fact name="cursor.pageBefore" />. The badge, which subscribes to the cart, updated. The drawer did not: the store says open and the screen says shut.

The site's docs describe this case: if the state is right and the screen is not, the fault is in rendering ([when something does not show up](/agent/troubleshooting#rendering)). An event is evidence: it points to the component that shows `Ui.drawerOpen`, and away from the button and the store. Our `Drawer` calls `useUi.getState()` while rendering. That reads the value once and never subscribes, so React has no reason to render the drawer again when the value changes. React's Profiler, a built-in component that reports each time its children render, agreed: the drawer committed once, at mount (<Fact name="cursor.commitsBefore" />), and never again.

## How do you fix it and prove the fix?

You subscribe the drawer to the value with a selector, a function that picks the one field the component needs, and then run the same click again. The change is two lines:

<<< @/../recipes/blog/cursor-application-state-visibility/DrawerFixed.tsx#fix

<BlogVisual id="cursor.storeScreen" />

The proof has three parts, and each comes from a run.

First, the events did not change. The fixed run returned the same `cart/add` and `drawer/opened` events with the same changes, as it should, because the store was never wrong. What changed is the page. After the click, it reads <Fact name="cursor.pageAfter" />.

Second, a test now holds the behaviour. It renders the shop in jsdom (a simulated browser page) under React's `act()`, clicks, and checks what a person would see:

<<< @/../recipes/blog/cursor-application-state-visibility/drawer.spec.tsx#test

Against the buggy drawer the check failed with "<Fact name="cursor.failed" />". Against the fixed drawer it passed, and so did the check after a click on Close, which produced a `drawer/closed` event with <Fact name="cursor.closedChange" />.

Third, a render count, which we report as a count and never as a time. With the Profiler around the drawer, the buggy version committed <Fact name="cursor.commitsBefore" />. The fixed version, after an open and a close, committed <Fact name="cursor.commitsAfter" />: one render for each change of `drawerOpen`.

## What if you see no events?

Ask `status` first: it tells "nothing happened" apart from "no app is connected", "the server is stopped" and "that label is filtered out". The full list of causes is on the site's [troubleshooting page](/agent/troubleshooting). These are the cases we reproduced against the real server.

**Nothing is connected.** The server is running and no app has reported, so `status` returns `connected` <Fact name="cursor.missingConnected" /> with a hint that names the port setting. We got the same answer when the app named the wrong port (we gave it port 1). The app never waits for the server, so reports are dropped and nothing in the app fails. Give both sides the same port: `rocketStateMcp.enable({ port })` and `npx rocket-state mcp --port`. Once the app named the right port, `status` showed `connected: true` and both labels.

**No event arrived, but the app did act.** We waited for a label that does not exist, `Drawer`, and the call timed out with `notMatching`:

<<< @/.vitepress/theme/blog/articles/cursor-application-state-visibility/captured/wait-filtered.json

When you see `notMatching`, the click reached a store and the filter was wrong. Widen it. A wait with no filter that times out with no `notMatching` means no write reached a reported store, or a write changed it in place; `status` and the [troubleshooting page](/agent/troubleshooting) separate the two.

<BlogVisual id="cursor.missing" />

Two causes are specific to this setup. A page reload starts a new session, so an old cursor returns everything of the new one. And the vendor's documentation says a server you turn off in Customize does not load or appear in chat.

## Where does it fit best?

If React DevTools, Redux DevTools or a `console.log` already shows you the bug, use them. The server fits where state and screen disagree and you cannot tell which is wrong, and it returns the same kind of reading to the editor, so you do not paste state into the chat.

What the Zustand adapter reports, from its documentation:

- The name you gave the write, and an origin of `persist` or `reset` where the store can say so. An origin is a name, never a line of code or a stack.
- A `set` with no third argument is reported with its changes and no action: the name is yours to give.
- Zustand's `set` does not throw, so `reportErrors()` is the call that reports what nothing catches.
- Zustand tells no listener of a write that mutates the state in place and returns it, so the report comes with the next write that makes a new object.
- Rocket State's own engine adds to the adapter: its pods report the origin you give a write and the reactions each write woke.

It sits beside your tests, a browser tool and network tracing, and the click comes from you or a browser tool. The session is on only in development and reports to <Fact name="cursor.host" /> on your machine by default. Values under keys such as `password` and `accessToken` stay in the app, written as `{ "__type": "Redacted" }`. That is a guard by key name, so name secrets as secrets, and local reporting does not decide what your model provider receives once the agent reads it ([what never leaves the page](/agent/redaction)). Use synthetic data in a sandbox first.

## What should you do next?

Add the entry to `.cursor/mcp.json`, label one store, and ask Cursor to explain one click. Start with the [agent setup guide](/agent/connect), then [connect your Zustand store](/libraries/zustand/setup). For more Zustand cases, read [how to debug Zustand state with AI and MCP](/blog/debug-zustand-with-ai-and-mcp). If your agent keeps proposing the same wrong fix, [why your AI coding agent keeps failing to fix the same bug](/blog/why-your-ai-agent-keeps-failing-to-fix-the-same-bug) explains why.
