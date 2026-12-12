---
title: 'Debug React Apps With OpenAI Codex and MCP: A Filter Bug'
description: Connect Codex to a local MCP server, read what each click did to a React app's state, find the write that lost a filter, and confirm the fix with a test.
date: 2026-12-12
author: rocket-state-team
topic: ai-coding
keywords:
  - OpenAI Codex
  - Codex CLI
  - MCP
  - React
  - debugging
  - Zustand
  - state management
  - AI coding agents
takeaways:
  - Codex reaches a local MCP server through one command, codex mcp add rocket-state -- npx rocket-state mcp, which writes a [mcp_servers.rocket-state] table into config.toml.
  - 'The loop is two calls around an action: status returns a cursor that marks now, and wait_for_event with that cursor returns what the action changed, with each value before and after.'
  - 'In this run, the event for ticking "In stock only" listed Catalog.filters.category as changed from "fuel" to nothing, which showed that the state was wrong and the list component was not.'
  - "OpenAI's documentation says the built-in browser is not available in Codex CLI and is in the ChatGPT desktop app, so with the CLI the click comes from you, from a script or test Codex runs, or from the desktop app."
  - An event is evidence, and a test that failed on the old code and passes on the new closes the fix.
faq:
  - question: Does Codex need a skill or an AGENTS.md entry to use the server?
    answer: The tools describe themselves to every client, and the server sends instructions that explain the loop. npx rocket-state skills can install two skills and offer an AGENTS.md section, which help before the server is connected.
  - question: "Can the server change an app's state?"
    answer: No tool writes to the app. Every tool but two reads what the app reported, and those two, start_server and stop_server, turn the server's listening off and on. Changes to state come the way a user's do, through the app.
  - question: Does it work with Redux, MobX or XState instead of Zustand?
    answer: Rocket State has an adapter for each. The loop and the tools are the same; see the libraries page.
  - question: "Is Rocket State's own state engine required?"
    answer: No. The adapter keeps your library; the engine is optional and adds more detail about each write.
order: 14
---

A product list has two filters, a category menu and an "In stock only" checkbox. Each works alone. Together they break: choose Fuel, tick the checkbox, and the list fills with products from every category. The app remembers which filters are on in its state, the information it holds between clicks. The screen cannot say whether the state or the page is wrong, so a coding agent that reads only the screen has to guess.

OpenAI Codex can read the state instead. Rocket State, the open-source project we build, ships a local MCP server. MCP is a standard that lets an agent call tools, and this server is a program Codex starts on your machine. Your app reports its state to it in development, and Codex asks what each click changed. One command connects it: `codex mcp add rocket-state -- npx rocket-state mcp`. Below are the setup, a real bug with real output, a fix and a test. The example keeps its state in Zustand, a library that holds state in an object called a store; the server also reads other libraries.

## What do you need before you start?

You need Codex, a React app, a store you can label, and Node.

- **Codex:** the CLI, the IDE extension or the desktop app. OpenAI's documentation says they [share one MCP configuration](https://learn.chatgpt.com/docs/extend/mcp?surface=cli). The commands below ran on Codex CLI <Fact name="codex.codexVersion" />.
- **Node:** <Fact name="codex.nodeMinimum" /> or later. The code here ran on Node <Fact name="codex.node" />.
- **The package:** `npm install rocket-state`. It is a 0.1 alpha, so pin the version you install; the code here ran on <Fact name="codex.release" />.
- **A React app with its state in a supported library.** This one uses React <Fact name="codex.react" /> and Zustand <Fact name="codex.zustand" />. [The libraries page](/libraries/) lists the others.

## How do you connect Codex to the server?

Add the server with Codex's own command, or write the same thing in `config.toml`. OpenAI documents the form `codex mcp add <server-name> --env VAR1=VALUE1 -- <stdio server-command>`, and Rocket State's server is a stdio command (Codex starts it and talks to it over standard input and output):

```bash
codex mcp add rocket-state -- npx rocket-state mcp
```

<<< @/.vitepress/theme/blog/articles/debug-react-with-openai-codex/captured/codex-add.txt

That wrote this table into Codex's `config.toml`. We ran it against a scratch `CODEX_HOME`, so our own file was not touched:

<<< @/.vitepress/theme/blog/articles/debug-react-with-openai-codex/captured/codex-config.toml

It is the entry [Rocket State's connect page](/agent/connect#clients) gives for Codex, character for character. Three more facts from OpenAI's [MCP page](https://learn.chatgpt.com/docs/extend/mcp?surface=cli):

- **Where it lives.** The global file is `~/.codex/config.toml`. A project can scope servers in `.codex/config.toml`, for trusted projects only.
- **Check it.** `codex mcp list` shows configured servers, and `/mcp` in the Codex terminal UI shows the active ones.
- **Timeouts.** `startup_timeout_sec` defaults to 10 seconds and `tool_timeout_sec` to 60. If the server needs longer to start, raise `startup_timeout_sec` in the same table. The server's longest wait, `wait_for_event`, ends after <Fact name="codex.longestWait" />, inside the default tool timeout.

<BlogVisual id="codex.config" />

The server sends a short description of the loop below in the `instructions` it returns when a client connects, and each tool describes itself.

The server lists <Fact name="mcp.tools" /> tools, and <Fact name="codex.readOnly" /> are marked read-only. The other two, `start_server` and `stop_server`, turn the server's listening off and on. No tool writes to your app. Codex has an approval mode per server (`default_tools_approval_mode`), so you decide how it treats the two that are not read-only.

<BlogVisual id="codex.flow" />

## How does the app report its state?

The app turns the session on once, in development, and labels each store it wants Codex to see. The label is the store's name in every event and path. An adapter, a small piece of Rocket State that reports one library's state, does the reporting; for Zustand it is `zustandReporter`, a middleware, meaning a wrapper around the function that makes the store. The essential lines of the store, with the bug in it:

<<< @/../recipes/blog/debug-react-with-openai-codex/catalog.buggy.ts#store

The third argument of `set` names the write. The event carries that name as its action, so give your writes names you can search for. The session switch goes in the app's entry file:

<<< @/../recipes/blog/debug-react-with-openai-codex/main.tsx#session

Behind that check the session never starts in a production build, so nothing reports. A reporter left in the store ships at most <Fact name="size.rocket-state/adapters/zustand" /> gzipped and runs as with no session; behind the same check it ships nothing ([Out of your production build](/agent/production)). The app sends to port <Fact name="mcp.port" /> unless both are given another. In our capture the server chose a free port, so the call was `rocketStateMcp.enable({ name: 'Orbit Supply', port })`.

The component filters the list from the same store. The line that matters is the filter itself:

<<< @/../recipes/blog/debug-react-with-openai-codex/CatalogList.tsx#filter

The full example is in the repository: the store with the bug and the fixed one, the list, the page for Node, the tests and the script that played the agent's side (`docs/scripts/blog-captures/debug-react-with-openai-codex.mjs`).

<RecipeSource path="blog/debug-react-with-openai-codex" />

## Can Codex click through the app itself?

OpenAI's browser page says that the built-in browser is not available in Codex CLI or the Codex IDE extension, and that in the ChatGPT desktop app, Computer Use lets Codex operate it: click, type and take screenshots. The Rocket State tools read what the app reported, so the click has to come from somewhere. Pick one:

- **You click.** Run the dev server in your own terminal, reproduce the bug, and tell Codex when you are done.
- **A script or test does.** Codex CLI can run commands, subject to your approvals, so it can run a component test or a browser script. Our capture does this with a script that clicks the real component in a jsdom page, a simulated browser page that runs in Node.
- **The desktop app's browser clicks.** Start the dev server, open the local route in the built-in browser and let Codex operate it.

## What does the server return while the bug reproduces?

Two calls surround the action. This is a prompt you can give Codex:

> The category filter resets when "In stock only" is ticked. Use the rocket-state tools. Call `status` first and keep its cursor. Then choose Fuel and tick "In stock only". Call `wait_for_event` with the cursor and `detail: "changes"`, and say which write changed which path before editing any code.

Our script made the tool calls below, speaking MCP to `rocket-state mcp` over standard input and output as an MCP client does, and the answers are the server's. We left out fields the story does not need (for example `msSinceSessionStart`, `valueNotShown` and the counters of `status`); the full answers are in the capture files.

First, `status`. Its `cursor` marks now, `connected: true` says the app is reporting, and the label `Catalog` with source `zustand` is the store:

<<< @/.vitepress/theme/blog/articles/debug-react-with-openai-codex/captured/status.json

The store already holds one event, because a store is reported as soon as it is connected. We chose Fuel, and the page listed <Fact name="codex.listedFuel" />. `wait_for_event` with the cursor returned:

<<< @/.vitepress/theme/blog/articles/debug-react-with-openai-codex/captured/wait-category.json

Then we ticked "In stock only". The page listed <Fact name="codex.listedTicked" />: products from three categories. Our script waited again with the new cursor and the filter `label: "Catalog"`:

<<< @/.vitepress/theme/blog/articles/debug-react-with-openai-codex/captured/wait-tick.json

## How do you read that event?

The second change says the write named `filters/inStockToggled` also removed `Catalog.filters.category`. A path with a `before` and no `after` means the value no longer exists, according to [what the server returns for an event](/agent/events#reading-events). A write that toggles a checkbox has no reason to touch the category. `get_state` with `path: "Catalog.filters"` returned the current state:

<<< @/.vitepress/theme/blog/articles/debug-react-with-openai-codex/captured/filters-before.json

<BlogVisual id="codex.tree" />

This answers the question the screen could not. The state is wrong, so the list component is not the place to look. The server's own guidance says that if the state were right and the screen wrong, the fault would be in rendering. The event is evidence, and the next step is to search the code for the action name, `filters/inStockToggled`:

<<< @/../recipes/blog/debug-react-with-openai-codex/catalog.buggy.ts#toggle

Zustand's [updating-state guide](https://zustand.docs.pmnd.rs/learn/guides/updating-state) says `set` merges what you pass into the state one level deep. This write passes a new `filters` object with one field, so it replaces the old `filters` and `category` is gone. TypeScript does not object, because `category` is optional: `tsc` <Fact name="codex.typescript" /> in strict mode printed no error for the buggy file.

## How do you confirm the fix with a test?

Write a test that fails on the old code, make the fix, and run it again. The fix keeps the other fields of `filters`:

```diff
       toggleInStock: () =>
         set(
-          (state) => ({ filters: { inStockOnly: !state.filters.inStockOnly } }),
+          (state) => ({ filters: { ...state.filters, inStockOnly: !state.filters.inStockOnly } }),
           false,
           'filters/inStockToggled',
         ),
```

The test uses Node's built-in runner: we ran `node --import ./node-jsx.mjs --test catalog.spec.tsx` in the example's folder, where `node-jsx.mjs` lets Node load the TypeScript and JSX files. The first test checks the store directly; the second clicks the component in jsdom and reads the list:

<<< @/../recipes/blog/debug-react-with-openai-codex/catalog.spec.tsx#tests

On the buggy store both tests fail. The first reports `{ inStockOnly: true }` where `{ category: 'fuel', inStockOnly: true }` was expected, and the second lists `Fuel cell`, `Heat shield` and `Flight suit` where only `Fuel cell` was expected. After the fix:

<<< @/.vitepress/theme/blog/articles/debug-react-with-openai-codex/captured/test-after.txt

Running the same two clicks against the fixed store returns an event in which only `inStockOnly` changed, and `get_state` holds both fields:

<<< @/.vitepress/theme/blog/articles/debug-react-with-openai-codex/captured/filters-after.json

The page lists <Fact name="codex.listedFixed" /> alone. A passing test and a clean event together are the proof: the test keeps the fix, and the event shows the store doing what it should.

<BlogVisual id="codex.fix" />

## What if Codex sees no events?

Start with `status`: it tells "no app is connected" from "a filter left the event out" from "nothing reached the state". The site's [troubleshooting page](/agent/troubleshooting) lists the causes. Three checks are specific to Codex.

- **Is the server active?** Run `/mcp` in the Codex terminal UI and confirm `rocket-state` is listed. If it did not start in time, raise `startup_timeout_sec`. A server scoped in a project's `.codex/config.toml` is read only for trusted projects, according to OpenAI's page.
- **Is a long wait cut off?** `tool_timeout_sec` defaults to 60 seconds, and the longest `wait_for_event` is shorter. A lower value in your own config can cut it.
- **Did Codex start the app inside its sandbox?** The sandbox is the limit Codex puts on commands it runs. OpenAI's documentation says the default `workspace-write` mode keeps network access off unless you turn it on in your configuration (`network_access = true` under `[sandbox_workspace_write]`). If `status` says `connected: false` after Codex starts your dev server inside its sandbox, start the dev server in your own terminal and check `status` again.

## What does it cover, and where does it fit best?

- **It reports what you labelled.** A store with no adapter call is not reported, and a Zustand write that was given no name arrives without an action, with the changed paths still shown.
- **It reports state; rendering, network and production monitoring stay with the tools built for them.** If the state is right and the screen is not, it tells you the fault is in rendering, and the component that shows the value is where you look. The session is for development: behind the `NODE_ENV` check it never starts in a production build, so nothing reports.
- **Rocket State's own engine reports more than an adapter.** For a Zustand store you get the store's writes and their names, and an origin of `persist` or `reset` where the store can say so. The engine's pods, its own units of state, add the origin you give a write and what each reaction was woken by.
- **What the server returns can reach your model.** Values under keys such as `password`, or keys ending in `token`, stay in the app and arrive as `{ "__type": "Redacted" }` ([What never leaves the page](/agent/redaction)). Name secrets as secrets, use synthetic data while you debug, and treat the rest as something your model provider will see.

A unit test of `toggleInStock` fails on the buggy code with no server at all, and a test is the right lock once the cause is known. The server is for the step before: finding which write to test, when the screen cannot say.

Other tools answer other questions. React's page on [React DevTools for agents](https://react.dev/reference/dev-tools/react-devtools-cdt-mcp) describes an experimental library that gives an agent the component tree, props, hooks, owners, source locations and render timing, through Chrome DevTools MCP; we read it as the tool for "which component rendered". Replay's [guide for Codex](https://www.replay.io/blog/how-to-set-up-replay-mcp-with-codex-in-under-10-minutes) describes querying a recording of the bug, and its one endpoint works with any recording without reconfiguration; we read it as the tool for "what happened in that session". This one answers "what did the state do".

## What should you do next?

[Run the server and connect your agent](/agent/connect) takes one command and one line of app code. Label one store, give Codex the loop above, and compare what it reads with what the screen shows. For the same loop in another client, read [How to Debug React Applications With Claude Code and MCP](/blog/debug-react-with-claude-code-and-mcp). For why an agent can fail the same bug repeatedly without this evidence, read [Why Your AI Coding Agent Keeps Failing to Fix the Same Bug](/blog/why-your-ai-agent-keeps-failing-to-fix-the-same-bug). For the wider path from a click to a root cause, read [From User Interaction to Root Cause: Debugging Application State With AI](/blog/from-user-interaction-to-root-cause). For more on Zustand, see [How to Debug Zustand State With AI and MCP](/blog/debug-zustand-with-ai-and-mcp).
