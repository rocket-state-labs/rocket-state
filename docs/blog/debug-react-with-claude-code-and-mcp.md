---
title: 'Debug React With Claude Code and MCP: A Cart Bug, Fixed'
description: Add an MCP server to Claude Code, let your React app report its state in development, and fix a real cart bug with before and after state and a test.
date: 2026-12-11
author: rocket-state-team
topic: ai-coding
keywords:
  - Claude Code
  - MCP
  - React
  - Zustand
  - debugging
  - application state
  - tutorial
takeaways:
  - "Claude Code can read what your clicks do to a React app's state once you add one MCP server to it, one development-only line to the app and a label to each store; no state has to move into a new library."
  - 'The loop is two calls around every action: status returns a cursor, and wait_for_event after the click returns each write with the paths it changed and their values before and after.'
  - 'In the cart session the events pointed at the write before any code was read: the write named cart/add moved the total from 3600 to 6500 and left the coupon alone.'
  - Its tools read what the app reported, the server listens on your machine, and a check your bundler settles at build time keeps the session, and with it the reporting, out of a production build.
  - When no event follows a click, status separates a stopped server, a missing connection and a filtered label from a click that reached nothing, so the next step is a fact and not a guess.
faq:
  - question: Do I have to move my state into Rocket State to use this?
    answer: "No. The adapter reads the store you already have. Rocket State's own engine is optional; an app can use an adapter alone, the engine alone, or both in one session."
  - question: Does the server change my app?
    answer: "No tool writes to your app. Six read what the app reported, and two, start_server and stop_server, start and stop the server's own listening."
  - question: Should I commit .mcp.json?
    answer: Only if your team wants the server shared. A project-scoped server in .mcp.json is available to everyone who clones the repository, and Claude Code asks each person to approve it. The default local scope keeps it private to you.
  - question: Does this work with Redux or another library?
    answer: "Yes, for the libraries that have an adapter: Redux, Redux Toolkit, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query and React's own hooks. The setup in this guide is the same; the reporter call changes."
order: 6
---

A cart page shows the wrong total, and Claude Code, which reads your code and runs your tests, has only the screen to go on. It cannot see what your click did to the app's state: the information the app remembers, such as the items in the cart and the coupon. A state library keeps that information in one place called a store. The fix is three small steps: add one MCP server to Claude Code (MCP, the Model Context Protocol, is how it uses outside tools), add one development-only line to your app, and label the store. Claude Code can then read every write to the store, with the paths it changed and their values before and after. This guide does it on a React cart whose total forgets its coupon, using a real Claude Code session, from setup to a passing test. We build Rocket State, the project this server belongs to. It reads the state library you already use; the example uses Zustand.

## What do you need before you start?

You need a React app, a state library the server has an adapter for (an adapter is the small piece of code that lets the server read that library's store), Node <Fact name="cc.node" /> or later, and Claude Code signed in.

- **Rocket State:** `npm install rocket-state` (<Fact name="cc.sessionRelease" /> here, a pre-release, so pin the version you install; no dependencies of its own).
- **The state library:** the example ran on Zustand <Fact name="cc.zustand" />. The adapter is tested on <Fact name="releases.zustand" /> releases of it, from the oldest release it supports. Redux, MobX, Jotai, Valtio, Recoil, Legend-State, XState, TanStack Query and React's own hooks have adapters too: see [the libraries directory](/libraries/).
- **React:** <Fact name="cc.react" /> here. The adapter reads the store, not the components.

## How do you add the server to Claude Code?

You add it with `claude mcp add`, run in your terminal inside the project, with the server's own command after a double dash.

```bash
claude mcp add rocket-state -- npx rocket-state mcp
```

Anthropic's [MCP guide](https://code.claude.com/docs/en/mcp-quickstart) gives the form as `claude mcp add [options] <name> -- <command> [args...]`, and Rocket State's [connect page](/agent/connect) gives the command above. Anthropic explains `npx -y` as installing a package without prompting. With `rocket-state` already installed in the project, our check of `npx rocket-state mcp` started with no prompt, so the command has no `-y`. The session below had the server connected already, so the setup commands in this section are the form Anthropic's documentation gives, with the command Rocket State's connect page lists.

Check the connection with `claude mcp list`, or `/mcp` inside a session. The default scope, `local`, is private to you and tied to the project directory where you ran the command. `--scope project` writes a `.mcp.json` at the project root that teammates share; Claude Code asks each of them to approve it and reads the file when a session starts:

```json
{
  "mcpServers": {
    "rocket-state": { "type": "stdio", "command": "npx", "args": ["rocket-state", "mcp"] }
  }
}
```

The server listens on port <Fact name="mcp.port" /> of your own machine for the app, and answers Claude Code over standard input and output. Only `start_server` and `stop_server` do more than read what the app reported: they switch the server's own listening, and no tool writes to your app. The server sends its own instructions to every client that connects, a short description of the loop below, and each tool describes itself.

<BlogVisual id="cc.flow" />

## How does the app report its state, in development only?

You give the store a reporter (a middleware, a wrapper around the function that makes the state, that reports each write) and turn one session switch on. The switch goes behind a check your bundler settles at build time; put the reporter behind the same check to ship none of the package.

The reporter goes inside your other middleware. Name each write with the third argument of `set`, as Zustand's [`devtools` middleware](https://zustand.docs.pmnd.rs/reference/middlewares/devtools) takes it; the name becomes the action in the events. The essential lines of the cart:

<<< @/../recipes/blog/debug-react-with-claude-code-and-mcp/app-before/cartStore.ts#store

The full example is in the repository: the store before and after the fix, the page, its entry file and the test.

<RecipeSource path="blog/debug-react-with-claude-code-and-mcp" />

Turn the session on once, in the app's entry file:

<<< @/../recipes/blog/debug-react-with-claude-code-and-mcp/main.tsx#session

Vite writes the check as `import.meta.env.DEV`. Behind it, the session never starts in a production build, so nothing reports. A reporter left in the store ships at most <Fact name="size.rocket-state/adapters/zustand" /> gzipped and runs as with no session; behind the same check it ships nothing ([how it is kept out](/agent/production), [Zustand setup](/libraries/zustand/setup#production)). Until the session is on, the reporter sends nothing and writes nothing of your store down. Reports go to `127.0.0.1`, your own machine. The value under a key that names a secret (`password`, `authorization`, a key ending in `token`) stays in the app and arrives as `{ "__type": "Redacted" }` ([what never leaves the page](/agent/redaction)); the match is by key name, so a secret under another name is sent as it is.

## What does the cart bug look like, and who made the calls?

The page shows a total that ignores a coupon it still says is applied. The cart has two product buttons, a button for the coupon `ORBIT10` (10 percent off) and a total.

What follows is a real session, not a script. We bundled the demo for a browser (the code above, with the session on) and served it locally. A Claude Code session in the desktop app opened the page with Claude Code's built-in browser tools (`navigate`, `read_page`, `left_click`) and read the state with the rocket-state tools (`status`, `wait_for_event`, `get_state`). A model chose and made every call; nothing was scripted. We recorded the session by hand from the Claude Code desktop app, and every result below is pasted from that recording as returned, with the session's own ids and times. You can start the same way with a prompt like "the total looks wrong after an item is added and ORBIT10 is applied; use the rocket-state server to see what each click did".

The page, as the browser tool returned it, with the element references that `read_page` adds left out:

<<< @/.vitepress/theme/blog/articles/debug-react-with-claude-code-and-mcp/captured/recorded-page.txt

## How does Claude Code read what each click did?

It makes two calls around every action: `status` before, whose `cursor` marks now, and `wait_for_event` after, which returns what happened since that cursor. `detail: "changes"` adds each value before and after, and `settleMs: 300` keeps collecting until the app has been quiet that long. The session's `status`, trimmed to the fields that matter:

<<< @/.vitepress/theme/blog/articles/debug-react-with-claude-code-and-mcp/captured/recorded-status.json

`eventsHeld: 1` is the store's first report, made when it was connected, before any click. Then the session clicked the three buttons in turn and called `wait_for_event` after each, passing the cursor from the call before:

<<< @/.vitepress/theme/blog/articles/debug-react-with-claude-code-and-mcp/captured/recorded-clicks.txt

Then it read the page and the state:

<<< @/.vitepress/theme/blog/articles/debug-react-with-claude-code-and-mcp/captured/recorded-read.txt

<BlogVisual id="cc.events" />

A fuel cell at <Fact name="cc.fuelPrice" /> and a helmet at <Fact name="cc.helmetPrice" />, less 10 percent, is <Fact name="cc.rightTotal" />, and the page says <Fact name="cc.totalBefore" />. The session's own reading, in its words, as recorded:

<<< @/.vitepress/theme/blog/articles/debug-react-with-claude-code-and-mcp/captured/recorded-reading.txt

<BlogVisual id="cc.console" />

## What does the evidence say?

It says the store is wrong, not the screen, and it points at one write. Each click produced one event under the name the code gave it, so every click reached the store. The page's <Fact name="cc.totalBefore" /> is the store's <Fact name="cc.brokeAfter" /> cents, so the component is faithful to a wrong state. The last `cart/add` is the only write that moved the total away from the right number, and the coupon is absent from its changes: that write left it alone.

An event is evidence: it tells Claude Code which write to open, and reading `cartStore.ts` is the next step, where `add` calls `sumCents(items)` and ignores `cart.coupon`. Had the state been right and the page wrong, the fault would be in rendering.

## How do you fix it, and prove it with a test?

The fix is one line, and the test is written against the order of clicks that failed. We made the change ourselves and rebuilt the page from the fixed file.

```diff
-            return { items, totalCents: sumCents(items) };
+            return { items, totalCents: priced(items, cart.coupon) };
```

Both actions now make the total the same way, in `priced`. A test of the store alone needs no React and no session, because with no session on the reporter sends nothing. This one runs on Node's built-in test runner (we ran `node --import ./node-jsx.mjs --test app-before/cartStore.spec.ts` in the example's folder, where `node-jsx.mjs` lets Node load the TypeScript files); any runner works. The test that matches the bug:

<<< @/../recipes/blog/debug-react-with-claude-code-and-mcp/app-before/cartStore.spec.ts#test

In our script run, before the fix this test fails with <Fact name="cc.failed" /> while the two tests beside it (no coupon, and a coupon applied last) pass; after the fix all three pass. Then the same Claude Code session reloaded the rebuilt page and made the same three clicks. Its last call and the page, as recorded:

<<< @/.vitepress/theme/blog/articles/debug-react-with-claude-code-and-mcp/captured/recorded-after.txt

| | Before the fix | After the fix |
| :-- | :-- | :-- |
| Last event's change to `Cart.totalCents` | <Fact name="cc.brokeBefore" /> to <Fact name="cc.brokeAfter" /> | <Fact name="cc.brokeBefore" /> to <Fact name="cc.fixedAfter" /> |
| The page | Total <Fact name="cc.totalBefore" /> | Total <Fact name="cc.totalAfter" /> |

<BlogVisual id="cc.versions" />

## What if no event shows up?

Start with `status`: it separates "nothing happened" from "the server is stopped", "no app is connected" and "that label is filtered out". The site's [troubleshooting page](/agent/troubleshooting) lists the cases for every library. Two are worth seeing here, and a script of ours produced them against the real server.

**A Zustand store changed in place.** If `set` is given the same object back after a `push`, Zustand tells no listener (a function the store calls after a change, which is how components learn to re-render), so there is no event and no render. In our script run `wait_for_event` returned `timedOut` <Fact name="cc.inPlaceTimedOut" /> and `get_state` still showed the old list; the next write that makes a new object carried both changes in one event. If the page does not move and the server is silent, look for a mutation before a missing connection.

**A call that waits for the wrong label.** The result says `"timedOut": true` and, when the filters left events out, `notMatching`: "<Fact name="cc.notMatching" />". Widen the filters.

On the Claude Code side, `claude mcp list` shows the status. A slow first start while `npx` fetches a package can be given more time with `MCP_TIMEOUT`, in milliseconds. `/mcp` listing no servers usually means `claude mcp add` ran in a different project, because a local-scoped server belongs to the directory where it was added. Restart the session after editing `.mcp.json`. Anthropic notes that each connected server's tool names and instructions take space in the context window; `claude mcp remove rocket-state` removes it.

## Where does it fit beside your current tools?

Once you suspect a store and an action, a failing test and Claude Code reading the file take it from there; this server covers the step before the suspicion. Zustand's `devtools` middleware with the Redux DevTools extension shows the same named writes to a person. For clicking and reading the page, Claude Code can use `claude --chrome`, which per Anthropic's [Chrome page](https://code.claude.com/docs/en/chrome) needs the Claude in Chrome extension and a signed-in Anthropic account (not an API key) and reads console errors and DOM state; our session used the built-in browser tools of the desktop app instead. Those are the right evidence for a layout fault, a console error or a page that did not load. This server adds the state's changes, as data Claude Code reads itself.

## What does the server cover?

- **It is for development.** With the session behind the build-time check, nothing reports in a production build, so it is not production monitoring. In development the Zustand adapter entry is held to <Fact name="size.rocket-state/adapters/zustand" />.
- **It reports what the store holds, under the names you give.** A write with no name still arrives, with its changes and no action. The Zustand adapter reports the name you give a write, and an origin of `persist` for a hydration or `reset` for a reset. Rocket State's own engine adds an origin for every write you name and what woke each reaction, as an opt-in.
- **What the server returns goes to the model.** A tool result becomes part of the conversation, so treat it like any text you give Claude Code ([Anthropic's data usage page](https://code.claude.com/docs/en/data-usage) says what Claude Code sends). Redaction is by key name; name secrets as secrets, or leave a store out with `except`.
- **It reads state.** Clicking, network tracing and tests stay with the tools built for them.

## What should you do next?

Run the three steps on one store of your own, then ask Claude Code something the screen cannot answer: the [agent setup guide](/agent/connect) has the commands, and [your library's page](/libraries/) has its adapter.

Read next: [What happens when your agent can see your application state](/blog/when-your-ai-agent-can-see-application-state), [Why your agent keeps failing the same bug](/blog/why-your-ai-agent-keeps-failing-to-fix-the-same-bug), [Connecting Redux to Claude Code and other agents](/blog/connect-redux-to-ai-coding-agents).
