---
title: The Best MCP Servers for React and TypeScript Developers
description: 'Eleven MCP servers and tools for React and TypeScript, grouped by job: docs, browser, repo, state, tests, errors. Checked against their own docs, none ranked.'
date: 2026-12-11
author: rocket-state-team
topic: ai-coding
keywords:
  - MCP
  - React
  - TypeScript
  - Claude Code
  - Playwright MCP
  - Chrome DevTools MCP
  - Context7
  - application state
takeaways:
  - 'In the pages we read, no single MCP server covers a React and TypeScript project: docs, a browser, the repository, state, tests and runtime errors are six jobs, each with its own maintained tool.'
  - 'Choose by the question your agent cannot answer: a stale API calls for a docs server, a button that does nothing for a browser, a store holding the wrong value for state evidence, a crash for an error tracker.'
  - Each tool here was checked against its own repository or documentation for owner, license, install command, what it exposes, and what it can change or send. None is ranked.
  - Tools that can act, such as a browser or GitHub, deserve scoped tokens, read-only modes and development-only use, and in the pages we read two of them send usage counts unless you switch that off.
  - We build Rocket State, one of the three running-app tools here. No tool of its server writes to your app, it runs on your machine, and it is published as 0.1 alpha, so pin the version.
faq:
  - question: Is there an official list of MCP servers?
    answer: The MCP project's repository points to the MCP Registry at registry.modelcontextprotocol.io for browsing published servers, and keeps only a small number of reference servers itself.
  - question: Do these servers work in Claude Code, Cursor and Codex?
    answer: The projects' own pages show setup for those clients, usually a claude mcp add command, a codex mcp add command or an mcpServers entry in a JSON file. Sentry's page lists Codex only as "any MCP-compatible client", so check it there.
order: 16
---

A coding agent that writes React and TypeScript works from what it learned in training and what you put in the prompt. It does not know the current API of a library released last month, what your page looks like, what a pull request says, what your app's state holds after a click (state is the information an app remembers, such as the items in a cart), or what threw in the browser. Each gap has an MCP server built for it. MCP, the Model Context Protocol, is [an open standard that lets an AI application call tools and read data through one shared interface](https://nextjs.org/docs/app/guides/mcp); an MCP server is a program that offers some of those tools.

The short answer: use one tool per gap, and pick by the question your agent cannot answer. Below, eleven tools are grouped into six jobs: docs, browser, repository, state, testing and runtime errors. None is ranked. We build Rocket State, one of the three tools in the running-app group, and we say so again where it appears.

## How were these servers chosen?

Every tool here was read from its own repository or documentation, against five checks: it does one of the six jobs for a React and TypeScript project; a named organization maintains it and states its license; it has a recent release or says it is experimental; its own pages show how to install it; and they say what it exposes and what it can change or send. There is no score, because the tools do different jobs. Popularity (stars, downloads) was not used, and a tool missing from this list is one this article does not cover. Commands below use Claude Code's form, where everything after `--` is the server's own command ([Anthropic's page](https://code.claude.com/docs/en/mcp)); the projects' pages show the same servers in other clients.

<BlogVisual id="mcpservers.byQuestion" />

## Which MCP server gives an agent current library docs?

Context7 is an MCP server that fetches version-specific documentation for a library and gives it to the agent, instead of the agent relying on training data. [Upstash maintains it](https://github.com/upstash/context7) under the MIT license. Its two MCP tools are `resolve-library-id`, which turns a library name into an ID, and `query-docs`, which takes that ID and a question.

Check two things first. The server is hosted, so the question the agent passes goes to Context7's service, and its README says the documentation is community-contributed, with accuracy and security not guaranteed. On Next.js 16 or later the docs may already be on your disk, at `node_modules/next/dist/docs/`.

## Which MCP server lets an agent drive a browser?

**Playwright MCP** is [Microsoft's browser server](https://github.com/microsoft/playwright-mcp) (Apache-2.0). Its strength is structure: it reads the page's accessibility tree, a text description of the page's elements, so the agent needs no screenshots or vision model, and its README marks each tool read-only or not. Tools include `browser_click`, `browser_snapshot`, `browser_console_messages` and `browser_network_requests`. It can use Chrome, Firefox, WebKit or Edge.

**Chrome DevTools MCP** is [the ChromeDevTools organization's server](https://github.com/ChromeDevTools/chrome-devtools-mcp) (Apache-2.0; its source lives in Chromium's DevTools Frontend and GitHub holds a read-only mirror). Its strength is what DevTools itself measures: `performance_start_trace`, `lighthouse_audit`, heap snapshots, `list_network_requests` and `list_console_messages`, besides `click` and `navigate_page`. It officially supports Chrome and Chrome for Testing only.

Their pages say what to watch. Playwright MCP "is not a security boundary" and ships a tool named `browser_run_code_unsafe`. Chrome DevTools MCP exposes the browser's content to your client, collects usage statistics by default (`--no-usage-statistics` turns it off) and may send trace URLs to Google's Chrome User Experience Report API (`--no-performance-crux`). Playwright's README also offers a command-line mode with skills, which it calls more token-efficient for coding agents, and keeps MCP for loops that need a persistent browser.

## Which MCP server reads the repository, pull requests and CI?

The GitHub MCP Server is [GitHub's own server](https://github.com/github/github-mcp-server) (MIT) for repositories, issues, pull requests and Actions runs. Its strength is control: `--toolsets` chooses groups of tools, `--read-only` offers only read tools, and a lockdown mode filters content that people without push access wrote, which the README calls a best-effort defence against prompt injection and not an authorization boundary. It runs hosted with OAuth or a personal access token, or as a Docker image, and the README advises minimum token scopes.

The MCP project also keeps [reference servers](https://github.com/modelcontextprotocol/servers), including Filesystem and Git, which its README calls reference implementations and not production-ready solutions. Check what your client already does with local files and git before adding either.

<BlogVisual id="mcpservers.layers" />

## Which tool shows an agent the state of a running React app?

Three tools answer three different questions.

**React DevTools for agents** answers "which component rendered this, with which props and hooks, and how long did it take". It is not an MCP server: [React's documentation](https://react.dev/reference/dev-tools/react-devtools-cdt-mcp) describes `react-devtools-cdt-mcp`, a library you import into your page in development, whose tools Chrome DevTools MCP then discovers (`react_get_component_tree`, `react_get_component_by_uid`, `react_start_profiling` and others). It does one thing well: it ties a DOM element to its component and owner. It is labelled experimental, slows the app, and runs only in a browser.

**Reactotron's MCP server** is part of [Infinite Red's Reactotron](https://docs.infinite.red/reactotron/mcp/) desktop app (MIT), and its documentation describes React Native apps. It reads the timeline, network log, Redux or MST (MobX-State-Tree) state and AsyncStorage, and it can dispatch Redux actions (send a named request to change state) and replace the whole state. It does redaction well: on by default at the MCP boundary, which its page calls defence in depth, not a guarantee.

**Rocket State's MCP server** is ours. It shows an agent which store changed after a click, the action that changed it and what threw. Run it with `claude mcp add rocket-state -- npx rocket-state mcp`, then add one reporting call per store in development. Adapters, small pieces of code that connect a library's store to the server, cover Redux, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query, React's own hooks and any store with a subscribe and a getSnapshot. The server lists <Fact name="mcp.tools" /> tools: six read what the app reported and two turn the server's own listening on and off, and none writes to your app. Rocket State is published as <Fact name="mcpservers.release" />; pin that version.

What it reads: an adapter reports the action where the library names one, and an origin where the library gives one (the component behind a React hook, the actor behind an XState event); Rocket State's own pods report which code wrote a change. Redaction goes by key name. It reads what the app reports and does not click, read the DOM or trace network requests, so it pairs with a browser tool.

## Which MCP servers help an agent test?

Playwright MCP's opt-in testing group (`--caps=testing`) adds assertions such as `browser_verify_text_visible` and `browser_generate_locator`. Separately, Playwright ships Test Agents, a planner, a generator and a healer, added with `npx playwright init-agents --loop=claude` (`vscode`, `codex` and `opencode` are the other values); its page says generated tests may include initial errors that the healer can fix.

If you use Storybook, [its MCP addon](https://storybook.js.org/docs/ai/mcp/overview) runs inside the dev server and exposes `docs-list`, `stories-changed` and `test-run`, which runs story tests and needs the Vitest addon. Storybook must be running.

## Which MCP servers show runtime errors?

[Sentry's MCP server](https://github.com/getsentry/toolkit) connects an agent to the errors, traces and issues Sentry has collected. Its strength is scoping: the hosted server uses OAuth, and a URL can be limited to one organization or project. The source is under the Functional Source License, not an open-source license; the data it reads may come from production.

The Next.js development server exposes `/_next/mcp` from version 16, enabled by default, and [Vercel's `next-devtools-mcp`](https://github.com/vercel/next-devtools-mcp) (MIT) connects an agent to it, with `get_errors`, `get_routes`, `get_logs` and compilation checks through its `nextjs_call` tool. It applies to Next.js apps only. Its README says it sends tool-call counts with system details and an anonymous ID, and gives `NEXT_TELEMETRY_DISABLED=1` to opt out.

## All eleven at a glance

Versions are the ones we read; re-read them before you rely on one.

| Tool                      | Job                   | Maintained by, license          | Version read     | Add it with                                                                     | Check first                            |
| :------------------------ | :-------------------- | :------------------------------ | :--------------- | :------------------------------------------------------------------------------ | :------------------------------------- |
| Context7                  | Docs                  | Upstash, MIT                    | 4.9.9            | hosted URL, or `npx ctx7 setup`                                                 | Hosted; docs community-contributed     |
| Playwright MCP            | Browser, testing      | Microsoft, Apache-2.0           | 0.0.87           | `claude mcp add playwright -- npx @playwright/mcp@latest`                       | "Not a security boundary"              |
| Chrome DevTools MCP       | Browser, performance  | ChromeDevTools, Apache-2.0      | 1.16.0           | `claude mcp add chrome-devtools --scope user -- npx chrome-devtools-mcp@latest` | Usage statistics on by default         |
| GitHub MCP Server         | Repository            | GitHub, MIT                     | 2.3.0            | hosted URL, or Docker                                                           | Token scopes; `--read-only`            |
| MCP reference servers     | Files, git            | MCP project, Apache-2.0 and MIT | repository 2.8.0 | `npx` or `uvx`, per server                                                      | Reference implementations              |
| React DevTools for agents | Components            | React, MIT                      | 0.1.0            | `npm install --save-dev react-devtools-cdt-mcp`, with Chrome DevTools MCP       | Experimental; development only         |
| Reactotron MCP            | State (React Native)  | Infinite Red, MIT               | app 3.11.0       | `claude mcp add --transport http reactotron http://localhost:4567/mcp`          | Can dispatch actions and replace state |
| Rocket State MCP          | State (many libraries) | Rocket State, MIT              | above            | `claude mcp add rocket-state -- npx rocket-state mcp`                           | Adapters report what their library names |
| Storybook MCP             | Testing, components   | Storybook, MIT                  | 11.0.5           | `npx storybook add @storybook/addon-mcp`                                        | Needs a running Storybook              |
| Sentry MCP                | Runtime errors        | Sentry, FSL                     | 4.8.0            | `claude mcp add --transport http sentry <hosted URL>`                           | Source-available license               |
| Next.js DevTools MCP      | Runtime errors        | Vercel, MIT                     | 0.4.2            | `claude mcp add next-devtools -- npx next-devtools-mcp@latest`                  | Next.js 16 or later; sends counts      |

## How do these servers work together on one bug?

Take a fault that no single job settles. A user clicks "Add to cart", and the button changes to "Saving..." and never changes back.

No model took part. Our script made every call, in the order a client would. The state calls are the real `rocket-state mcp` server. jsdom, a DOM simulator, stands in for the browser and performs the click, and a stub stands in for the server and keeps the request log a browser tool's network listing would show. Only the state calls come from a real server; the browser and the request log are stand-ins for what a browser tool would show.

The bug is in the store's failure path (React <Fact name="mcpservers.react" />, Zustand <Fact name="mcpservers.zustand" />, rocket-state <Fact name="mcpservers.release" />):

<<< @/../recipes/blog/best-mcp-servers-for-react-and-typescript/stuck-button.mjs#add

The full example is in the repository. In your app the session is one line behind a development check, `rocketStateMcp.enable({ name: 'Orbit Supply' })`; the example also reads a port from `ROCKET_STATE_PORT`, because our capture starts the server on a free one.

<RecipeSource path="blog/best-mcp-servers-for-react-and-typescript" />

What the run showed:

| Step                                                                             | Result                                                                                      |
| :------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------ |
| Browser stand-in, before                                                         | button "Add to cart"                                                                        |
| Browser stand-in, after the click                                                | button "Saving..." (disabled)                                                               |
| Stand-in server's request log                                                    | `POST /api/cart {"item":"fuel-cell"} -> 503`                                                |
| State, `wait_for_event` with the cursor from `status`                            | one event, `zustand/Cart`, action `cart/saving`, `Cart.status` from `"idle"` to `"saving"` |
| State, a second `wait_for_event` for <Fact name="mcpservers.secondWaitSeconds" /> seconds | `timedOut: true`, no event                                                          |
| State, `get_state` with `path: "Cart.status"`                                    | `"saving"`                                                                                  |

<<< @/.vitepress/theme/blog/articles/best-mcp-servers-for-react-and-typescript/captured/second-wait-stuck.json

<BlogVisual id="mcpservers.stuck" />

In this run the save started and no event followed it. Together with the 503, that points at the failure path, and reading the code confirms it. An event is evidence, not proof of which line is at fault, and a timeout can also mean a wrong filter: the site's [troubleshooting page](/agent/troubleshooting) lists the other causes. With one added line in the `catch`, `set({ status: 'idle' }, false, 'cart/saveFailed')`, the same click left the button on "Add to cart", and the state showed `cart/saving` then `cart/saveFailed`.

## How do you limit what these servers can do?

Three habits help with any tool above. Prefer scoped and read-only modes: GitHub has `--read-only`, Sentry has per-project URLs, and Playwright's README marks each tool. Know what leaves the machine: two of the pages we read describe usage counts sent by default. Keep development tools out of production: React DevTools for agents slows the app, and Rocket State's session sits behind a `process.env.NODE_ENV !== 'production'` check. Several READMEs show `@latest`; pinning an exact version is our suggestion, not theirs.

<BlogVisual id="mcpservers.access" />

## Where does state evidence fit?

If the bug shows in the page or the console, a browser server answers it first. If your client already reads files and runs git, it covers what the reference file servers offer. State evidence matters when the screen and the data disagree and an agent is doing the debugging: it reads every change with its action and values, where a person with Redux DevTools open reads the same changes by hand.

Rocket State reads the app's state and pairs with a browser tool for clicks and the page. Next step: [the agent guide](/agent/) shows how to connect Claude Code, Cursor or Codex and report one store. By client: [Debug React applications with Claude Code and MCP](/blog/debug-react-with-claude-code-and-mcp), [Give Cursor real-time visibility into your application state](/blog/cursor-application-state-visibility) and [Debug React applications with OpenAI Codex](/blog/debug-react-with-openai-codex). The browser and state pairing in depth: [Beyond browser MCP: teaching AI to understand what happens behind the UI](/blog/beyond-browser-mcp).
