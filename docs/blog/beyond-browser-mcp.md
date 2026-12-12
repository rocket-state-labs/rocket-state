---
title: Browser MCP Shows the Page. State MCP Shows What Saved
description: A page can say Gift note saved while the state never changed. One click read by a browser tool and by a state tool, and when the browser alone is enough.
date: 2026-12-12
author: rocket-state-team
topic: ai-coding
keywords:
  - browser MCP
  - Playwright MCP
  - Chrome DevTools MCP
  - state debugging
  - coding agents
  - Zustand
  - React
takeaways:
  - In the documentation pages we read, Playwright MCP, Chrome DevTools MCP and React DevTools for agents report the page, the console, the network or components, and none describes a record of state changes.
  - A success message on the page does not prove that the state changed, and state evidence shows directly whether a write reached the store.
  - In the example, the page said the gift note was saved, no state event followed the click, and the store's gift note stayed empty, which pointed to the save handler.
  - 'A browser tool alone answers whether a click changed what the user sees: in the session, Add fuel cell moved the page from Items: 0 to Items: 1, and the state event confirmed it and named the action.'
  - Rocket State's MCP server reads what an app reports; the browser tool clicks, takes screenshots and reads the page, and the two run side by side.
faq:
  - question: Does the state tool work with any browser the agent drives?
    answer: The server does not drive a browser, so it does not depend on which one. It receives reports from your app. A page served from localhost, a name ending in .localhost or .test, or a private network address may report; a page served from another host is refused until you start the server with --allow-origin and that origin.
  - question: Does my state go to the model?
    answer: What a state tool returns is read by the agent, so it reaches the model your client uses. The server runs on your machine and keeps events in memory, but local reporting does not mean the data never reaches a model provider. Values under keys such as password or accessToken are replaced in the app before they are sent, and anything under another name is not. Use synthetic data while you try it.
  - question: Will the agent change my state through the MCP server?
    answer: No tool of the server writes to your app. The agent changes state the way a user does, by acting in the app, for instance through the browser tool.
order: 19
---

A coding agent with a browser tool can open your app, click a button and read what the page says afterwards. Sometimes the page says everything went well while nothing was saved. The page shows what the user sees. The state is what the app remembers behind it: the items in a cart, a gift note. A store is the object that holds it, and a page can show a message its own code wrote without consulting the store.

So an agent needs two kinds of evidence. A browser tool reports the page, the console and the network. A state tool reports whether the click changed the state. This article reads one click through both, on a page that says "Gift note saved" while the note never reached the store. It also shows a click where the browser tool alone is enough. The team that builds Rocket State wrote it, and Rocket State's MCP server is the state tool in the examples. It runs beside the browser tool.

## What do browser MCP tools show an agent?

A browser MCP tool lets a coding agent drive a real page and read what it exposes. MCP, the Model Context Protocol, is the standard way an agent calls tools. These are three we read, each from its own documentation as it stood when we wrote this. The session below used none of them; this section describes what their pages say.

**Playwright MCP** ([README](https://github.com/microsoft/playwright-mcp)) works from Playwright's accessibility tree, not from pixels. It lists tools to navigate, click, type, snapshot the page, read console messages, inspect network requests and run a JavaScript expression on the page (`browser_evaluate`). Opt-in groups add cookies, local and session storage, and network mocking. It needs Node.js 20 or newer.

**Chrome DevTools MCP** ([README](https://github.com/ChromeDevTools/chrome-devtools-mcp), [tool reference](https://github.com/ChromeDevTools/chrome-devtools-mcp/blob/main/docs/tool-reference.md)) lets an agent control and inspect a live Chrome. Its tools include `take_snapshot` (a text accessibility tree), `click`, `list_console_messages`, `list_network_requests`, `evaluate_script` and performance traces. An experimental group lets a page expose its own developer tools to the agent.

**React DevTools for agents** ([React's page](https://react.dev/reference/dev-tools/react-devtools-cdt-mcp)) is an experimental library you import into your page in development. It registers React tools that Chrome DevTools MCP can call: the component tree, props, hooks, owners, source locations and render timing. React's own page says the DOM does not tell an agent which component rendered a button or what state it holds, and this library is built for that gap.

All three answer what is on the page, what happened when a button was pressed, and what the page printed and requested. In the pages we read, none describes a record of an app's state changes; React DevTools for agents is the closest, with components, props and hooks.

## Can a browser tool read the app's state with a script?

Sometimes. Playwright MCP's `browser_evaluate` and Chrome DevTools MCP's `evaluate_script` run JavaScript in the page and return the result, so an agent can read a store that the app exposes to page scripts. A store kept in a module is not on `window`: modules run in their own scope ([MDN on modules](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules)), and the example page below loads as a module. The two tools' descriptions mention no log of earlier writes, so a script sees the value as it is now. A state tool keeps that log: each change with its action and the value before and after.

## A page says "Gift note saved". Did it save?

This is a hypothetical bug, written for this article. A shop page has an "Add fuel cell" button, a text box labelled "Gift note" and a "Save gift note" button. The store is Zustand, a React state library Rocket State has an adapter for. An adapter is the piece that reports a library's state to the MCP server. The store reports under the label `Cart`:

<<< @/../recipes/blog/beyond-browser-mcp/giftStore.ts#store

`zustandReporter` is middleware: a wrapper around the store's setup that reports each write. The app's entry turns reporting on in development only:

<<< @/../recipes/blog/beyond-browser-mcp/main.tsx#session

The save handler has the bug. The comparison is the wrong way round, so only a note longer than 40 characters is written, and the message is set either way:

<<< @/../recipes/blog/beyond-browser-mcp/GiftShop.tsx#save

The full example is in the repository.

<RecipeSource path="blog/beyond-browser-mcp" />

A Claude Code session made every call below, on a real page in a real browser. For the page it used Claude Code's built-in browser tools, `navigate`, `read_page` and `left_click`. For the state it used the tools of the Rocket State MCP server. It was not Playwright MCP or Chrome DevTools MCP. A model chose each call and nothing was scripted; results are pasted as returned. We recorded the session's transcript by hand as it ran, and keep it beside this article as recorded, with the element references that `read_page` adds left out. `read_page` returns the page's accessibility tree. The page was our example, bundled for a browser in development mode and served from `127.0.0.1`.

The loop is the one the server describes to its client: call `status` first, because it returns a cursor that marks now; act in the browser; then call `wait_for_event` with that cursor. [The loop and the tools](/agent/loop) lists every call.

**Step 1: the page and the cursor.** The browser tool reads the page before any click:

```text
main
 heading "Orbit Supply"
 button "Add fuel cell"
 generic "Items: 0"
 label "Gift note"
  textbox "Happy launch day!"
 button "Save gift note"
 status
```

Then `status` (trimmed to the fields that matter here):

```json
{
  "running": true,
  "connected": true,
  "app": "Orbit Supply",
  "cursor": "34899395450-34899395411097",
  "labels": [{ "label": "Cart", "source": "zustand", "events": 1, "msSinceLastChange": 2060 }]
}
```

**Step 2: a click that reaches the state.** Claude Code clicks "Add fuel cell" first, as a click that works. `wait_for_event` with `since` set to that cursor and `detail: "changes"` returns:

```json
{
  "events": [
    {
      "id": 34899395411098,
      "msSinceSessionStart": 5021,
      "type": "zustand/Cart",
      "action": { "type": "cart/add" },
      "changes": [{ "path": "Cart.items[0]", "after": "fuel-cell" }]
    }
  ],
  "cursor": "34899395450-34899395411098",
  "timedOut": false
}
```

The page read afterwards has `generic "Items: 1"` and no other change.

**Step 3: the click that says it saved.** Claude Code clicks "Save gift note" and reads the page. The last line is now `status "Gift note saved"`, and `Items: 1` is unchanged. Then `wait_for_event` from the cursor of step 2, with a `timeoutMs` of <Fact name="browser.saveTimeoutMs" />:

```json
{ "events": [], "cursor": "34899395450-34899395411098", "timedOut": true }
```

**Step 4: the state.** `get_state` with `path: "Cart"`:

```json
{
  "cursor": "34899395450-34899395411098",
  "path": "Cart",
  "state": {
    "items": ["fuel-cell"],
    "giftNote": "",
    "add": { "__type": "Function", "value": "add" },
    "setGiftNote": { "__type": "Function", "value": "setGiftNote" }
  }
}
```

<BlogVisual id="browser.calls" />

Claude Code's own reading at that point, in its words: the page says "Gift note saved", and the browser tool has no way to doubt it. No event followed the click and the store still holds an empty `giftNote`, so the save never reached the state.

<BlogVisual id="browser.lanes" />

## What did the two tools disagree about?

The browser tool reported success: the page says the note was saved. The state tool reported no event after the click, and `get_state` shows the gift note empty. A page message is something the page's own code wrote, so it is evidence of what the code showed, not of what the store holds. Here the state side matches the store.

That places the fault between the click and the store: the handler showed a message and did not write. The server's own instructions give the rule: if no event followed an action, the action did not reach the reported state, unless the state was changed in place, the field is not observed, or another instance of the store took it ([When something does not show up](/agent/troubleshooting)). A missing event is evidence, not proof of which line is wrong, so the next step is to read the handler.

This differs from the cart badge that stays at zero while the store is right, which [What Happens When Your AI Coding Agent Can Actually See Your Application State?](/blog/when-your-ai-agent-can-see-application-state) walks through. There the state is right and the screen is wrong. Here the screen is wrong about the state.

## How do you fix it and prove the fix?

The fix writes the note, and shows the message only after the write:

```diff
 function saveNote() {
-  // The comparison is the wrong way round: only a note that is too long is written
-  if (draft.length > MAX_NOTE_LENGTH) setGiftNote(draft);
+  if (draft.length > MAX_NOTE_LENGTH) {
+    setMessage(`Gift note is too long (at most ${MAX_NOTE_LENGTH} characters)`);
+    return;
+  }
+  setGiftNote(draft);
   setMessage('Gift note saved');
 }
```

The same steps on the fixed page, after a reload (a new session). Step 6 repeats the click on "Add fuel cell" and returns the same kind of `cart/add` event. In step 7 Claude Code clicks "Save gift note"; the page reads `status "Gift note saved"` and `Items: 1`, as before. Then `wait_for_event` with `detail: "changes"` and `settleMs: 300`:

```json
{
  "events": [
    {
      "id": 68098512197003,
      "msSinceSessionStart": 9161,
      "type": "zustand/Cart",
      "action": { "type": "giftNote/set" },
      "changes": [{ "path": "Cart.giftNote", "before": "", "after": "Happy launch day!" }]
    }
  ],
  "cursor": "68098512198-68098512197003",
  "timedOut": false
}
```

Step 8, `get_state` for `Cart`, returns `"items": ["fuel-cell"]` and `"giftNote": "Happy launch day!"`. The page and the state now agree.

<BlogVisual id="browser.fix" />

A test keeps it fixed. Our test script renders the page in jsdom, a DOM implementation in Node, clicks the button, and checks the message, then the store:

<<< @/../recipes/blog/beyond-browser-mcp/gift.test.tsx#check

Run against the buggy page, the first assertion passes and the second fails, which is the same split the two tools showed:

```text
✖ writes a short gift note to the store when Save gift note is clicked
  AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:
  + actual - expected

  + ''
  - 'Happy launch day!'
```

Against the fixed page, the test passes.

<BlogVisual id="browser.test" />

## Which tool answers which question?

A browser tool answers when the page shows the answer the user cares about. Step 2 is one: the click on "Add fuel cell" moved the page from `Items: 0` to `Items: 1`, and the question "did the click change what the user sees" was answered by the page alone. The `cart/add` event confirmed it and named the action and the path, and the browser tool had already settled whether the click worked.

<BlogVisual id="browser.enough" />

The same holds for a layout that overlaps, a wrong text, a failed request or an exception in the console: Playwright MCP and Chrome DevTools MCP both document console and network tools for those.

The state tool fits when the page reports success and you want to know whether the app agrees, as in step 3: the page reported success, and the missing event and the empty `giftNote` showed it had not saved.

<BlogVisual id="browser.which" />

## How do you run the two tools together?

Connect each tool once, then keep one order in every task: cursor, act, wait.

1. Add a browser tool. For Playwright MCP the README gives `claude mcp add playwright npx @playwright/mcp@latest`. Chrome DevTools MCP takes an `mcpServers` entry that runs `npx -y chrome-devtools-mcp@latest`. A client's own browser tools work too, as in the session above.
2. Add the state server, which ships in the package: `claude mcp add rocket-state -- npx rocket-state mcp`. It needs only Node <Fact name="browser.minimumNode" /> or later. Other clients use the same command: [Run the server, connect your agent](/agent/connect).
3. Put the reporter on the store and the session switch behind the development check. [Connect your Zustand store](/libraries/zustand/setup) has the lines, and [Find your library](/libraries/) covers the others.
4. Have the agent call `status` before it acts in the browser and `wait_for_event` after.

If `status` says no app has reported, reload the page. In our session the server had started again between the two runs, `status` answered `connected: false` with a hint to reload, and the reload reconnected it. A reload also starts a new session, so call `status` again for a fresh cursor. A page served from a host other than `localhost`, a name ending in `.localhost` or `.test`, or a private network address is refused until you name it with `--allow-origin`. [When something does not show up](/agent/troubleshooting) has the other causes.

## What does the state tool read, and what does the browser tool read?

The browser tool clicks, types, takes screenshots, reads the DOM and watches the browser's network. Rocket State's server reads what the app reported, and it also reports the queries and mutations of a TanStack Query client and the status of Rocket State's async pods. Of its tools, <Fact name="browser.readingTools" /> read what the app reported and <Fact name="browser.listeningTools" /> start and stop its listening. None writes to your app.

What it reports is what you connect:

- **A label for each store.** A store is reported once an adapter or reporter is given it.
- **Adapters report what their library gives them.** Zustand names a write when the `set` call is given a name. Where a library says who made a change, the adapter reports it as the origin (the component behind a React hook, the actor behind an XState event); Rocket State's own pods report the origin you pass with `origin()` and what triggered each reaction.
- **Development only, with a window of recent events.** Behind a build-time check, a production build carries none of the session. The server keeps the last <Fact name="mcp.eventLimit" /> events in memory and nothing on disk: the recent clicks, ready to read.
- **Secrets by key name.** A value under a key such as `password` is replaced before it leaves the app; a secret under another name is sent, so name secrets as secrets ([What never leaves the page](/agent/redaction)).

If your bugs live in the page, the console or the network, the browser tool answers first. The state tool fits when the page reports success and you cannot tell whether the app agrees. The Zustand adapter has a gzip size limit of <Fact name="size.rocket-state/adapters/zustand" />, and an app can leave it out of production.

## What should you try next?

Pick one button whose page says it worked and check it. Have your agent call `status`, click in the browser, then call `wait_for_event`, and compare what the page says with what the state did. The [agent guide](/agent/) walks through the setup. The same loop for Claude Code is in [How to Debug React Applications With Claude Code and MCP](/blog/debug-react-with-claude-code-and-mcp), and from click to root cause in [From User Interaction to Root Cause: Debugging Application State With AI](/blog/from-user-interaction-to-root-cause).
