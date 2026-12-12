---
title: How to Debug React useState and useReducer With MCP
description: 'Give your coding agent the state of useState and useReducer: label the hooks you want read, reproduce one bug, read each change in order, fix it and test it.'
date: 2026-12-11
author: rocket-state-team
topic: integrations
keywords:
  - React
  - useState
  - useReducer
  - MCP
  - coding agents
  - debugging
  - component lifecycle
takeaways:
  - A coding agent can read the changes to useState and useReducer state with no state library, for the hooks you import from the adapter and give a label.
  - A labelled hook reports each committed change in order, with the action a reducer applied and the component whose handler made the call.
  - An ended event followed by a fresh value with no action and no origin is evidence that the component was replaced, which is not the same as its value being set.
  - A click that returns no event may have set a labelled hook to the value it already held, because React commits nothing for a set that changes nothing.
faq:
  - question: Does this work with React Native or Next.js?
    answer: Yes, with setup of its own. In Next.js the hooks are client hooks, so call them in a file marked 'use client' and turn the session on in the browser. In React Native, give the session the address of your computer. See the docs pages on where the hooks run and on React Native.
  - question: Do the hooks change how your components behave?
    answer: With a label, a hook returns React's value and a stable setter of the adapter's that calls React's once, at once. Without a label it is React's hook. The reducer is called exactly as often as React calls it.
  - question: Can a coding agent change your state through this?
    answer: No. The tools that look at state only read. A coding agent changes state the way a user does, through the app.
  - question: Which React versions does it support?
    answer: Every stable React release since 16.8.0 is tested. The origin of a change needs React 19.1 or later, in development.
order: 32
---

A shopper types a coupon code into a box, adds one more item to the cart, and the box is empty. No handler clears it. A screenshot shows only that the box is empty. The cause is in the order of three things: the typing, the new item, and a component that React threw away and made again.

You can let a coding agent read the state behind a bug like this without a state library. State is the information an app remembers, and a hook is a React function that lets a component remember something: `useState` holds one value, `useReducer` holds one that changes through named actions. Import those hooks from `rocket-state/adapters/react`, give the ones you want read a name, and an MCP server (MCP is the protocol a coding agent uses to call outside tools) returns each change in order. We build Rocket State, the open-source project behind this server, so read this as a demonstration from its team.

## What do you need before you start?

You need a React app, the `rocket-state` package, and an MCP client such as Claude Code. We ran everything below on React <Fact name="usestate.react" />, rocket-state <Fact name="usestate.release" /> and Node <Fact name="usestate.node" />. The adapter's tests run on every stable React release from 16.8.0 (so far <Fact name="releases.react" /> releases). One field depends on your React: the `origin` of a change, the component whose handler made it, needs React 19.1 or later in development. On older releases everything else is the same.

```bash
npm install rocket-state
claude mcp add rocket-state -- npx rocket-state mcp
```

The second line adds the server to Claude Code. [Cursor, Codex and other clients](/agent/connect) take the same command in their own configuration.

## What can an agent already see of your hooks?

Two tools we read already read hooks, and both show a moment, not a history. React's own DevTools for agents is [described on its page as experimental](https://react.dev/reference/dev-tools/react-devtools-cdt-mcp): it gives an agent the component tree, props, hooks, owners, source locations and render timing between a start and a stop of profiling. [Playwright React Debug MCP](https://lars-albinsson.github.io/playwright-react-debug-mcp/tools/react), a community project, reads the component tree with each component's hooks, `useState`, `useReducer`, `useRef` and `useContext` included, and its page lists no setup in your app. We did not run either.

In the pages we read, both describe the current value of a hook. A bug that lives in the order of changes needs the changes in order, and what made each one. That is what a label gives you, for the hooks you choose.

## How do you make a hook readable?

Make a hook readable by importing it from the adapter and passing a label as one more, last argument. Without the label, the adapter's hook is React's hook: it returns React's own setter and reports nothing.

```jsx
import { useReducer, useState } from 'rocket-state/adapters/react';

const [items, dispatch] = useReducer(cartReducer, [], { identify: 'Cart' });
const [coupon, setCoupon] = useState('', { identify: 'Coupon' });
```

<BlogVisual id="usestate.readable" />

Give the label on every render of a component or on none. A labelled hook calls more of React's own hooks than an unlabelled one, and React requires the same hooks, in the same order, on every render, so a label that appears and disappears between renders breaks that rule. Then turn the session on once, in development:

```js
import { rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}
```

Until a session is on, the hooks send nothing. In a production build, behind that check, none of the session ships, and each hook does what React's does ([setup](/libraries/react/setup#production)). The hooks report as React commits, so you never read a render React threw away.

## What does the coupon bug look like?

The bug is a coupon box that forgets what you typed. This is a constructed demo, written for this article: the prices and the code `ORBIT10` are made up. The part that matters is a component declared inside another:

<<< @/../recipes/blog/debug-usestate-and-usereducer-with-mcp/Checkout.jsx#checkout

The full example is in the repository:

<RecipeSource path="blog/debug-usestate-and-usereducer-with-mcp" />

The shopper adds the fuel cell, types `ORBIT10`, adds the antenna, and clicks Apply. This is what the page showed after each step (the box, then the two lines):

<<< @/.vitepress/theme/blog/articles/debug-usestate-and-usereducer-with-mcp/captured/screen-bug.txt

<BlogVisual id="usestate.timeline" />

Four suspects fit. The reducer could clear the box. The antenna button could reset the draft. `Apply` could be broken. Or the box was reset by something no handler says. Reading the file does not settle it: none of the four is a line you can point to.

## How do you reproduce it and read the evidence?

Reproduce it with the loop the server describes to every client: call `status` and keep its `cursor`, act in the app, then call `wait_for_event` with that cursor and `detail: "changes"` ([the loop](/agent/loop)). A script made these tool calls, in jsdom with React's `act`, against the real server. No model took part, so what follows is what the server returned to the calls it asks a client to make.

`status` lists one label per hook:

<<< @/.vitepress/theme/blog/articles/debug-usestate-and-usereducer-with-mcp/captured/labels-bug.json

After "Add antenna", `wait_for_event` returned these events (trimmed to the fields that matter):

<<< @/.vitepress/theme/blog/articles/debug-usestate-and-usereducer-with-mcp/captured/antenna-events-bug.json

<BlogVisual id="usestate.console" />

Each suspect is settled by reading:

- **Not the reducer.** `useReducer/Cart` shows one action, `added`, from `AddButton`, and one change: `Cart[1]` is the antenna. Nothing in the cart touches the draft.
- **Not the button.** The two `Coupon draft` events have no `origin` and no `action`. React names no cause for a `set`, and the server names a component only when a handler called the setter. No handler did.
- **A reset.** The first event says `ended`: the component that held `Coupon draft` unmounted, and the server dropped the label. The next event is the same label with an `after` of `""` and no `before`, because it is a new component with its own first state. `ORBIT10` was never overwritten. It was discarded.
- **`Apply` was fine.** After the click, `wait_for_event` returned `"events": [], "timedOut": true`. The draft was `""`, so `setCoupon('')` set the value `Coupon` already had. React keeps the state and commits nothing, so nothing is reported.

`get_state` at the end agrees: `"Coupon": ""` and `"Coupon draft": ""`. The same `ended` and restart pair appeared after the very first click, when the box was empty and nobody noticed.

An event is evidence, not proof. This one says the component holding the draft was replaced. It does not say why, so the next question is why `CouponForm` was replaced.

## Why was the component replaced, and how do you fix it?

`CouponForm` is declared inside `Checkout`, so every render of `Checkout` creates a different function, and React treats a different component at the same place in the tree as a new one. React's documentation says that when a different component gets rendered at the same position, React discards its state, and says not to nest component definitions ([Preserving and Resetting State](https://react.dev/learn/preserving-and-resetting-state)). Add an item, `Checkout` renders, and the box is made again.

<BlogVisual id="usestate.remount" />

The fix moves the component to the top level of the file and hands it what it needs (`Checkout` renders it with `onApply={setCoupon}`):

<<< @/../recipes/blog/debug-usestate-and-usereducer-with-mcp/CheckoutFixed.jsx#fix

On the same four steps the page now reads <Fact name="usestate.fixedScreen" />, the antenna click returns <Fact name="usestate.fixedAntennaEvents" /> events (`Cart` and `Total`) with no `ended`, and Apply returns `useState/Coupon` with origin `ApplyButton` and `Total` going from <Fact name="usestate.applyBefore" /> to <Fact name="usestate.applyAfter" />. In React's StrictMode, which in development sets every component's effects up again right after it mounts, the same run also had no `ended` event: the server sends no ending for that remount.

## How do you keep it fixed?

Keep it fixed with a test that fails on the bug. It needs no session: without one, the labelled hooks send nothing.

<<< @/../recipes/blog/debug-usestate-and-usereducer-with-mcp/coupon.test.jsx#test

The full test is in the repository:

<RecipeSource path="blog/debug-usestate-and-usereducer-with-mcp/coupon.test.jsx" />

We ran it with Node's own test runner, from the example's folder: `node --import ./page.mjs --import ./jsx.mjs --test coupon.test.jsx`, with `CHECKOUT=./CheckoutFixed.jsx` in front to test the fixed file. Against the nested version it fails with `'' !== 'ORBIT10'`. Against the fixed file both tests pass.

<BlogVisual id="usestate.tests" />

## What does this not show you?

The labels show only what you label, and only what React committed. We do not claim access to every hook in every component.

- **Unlabelled hooks report nothing.** We removed the label from the draft and ran the same steps. The box still emptied, `status` listed <Fact name="usestate.labelsUnlabelled" /> labels instead of <Fact name="usestate.labels" />, and typing into the box returned no event. With that evidence the reset is invisible.
- **React's own hooks, hooks inside libraries and hooks in components you did not edit are not reported.** Only a hook you import from the adapter and label is. For a context, a `useTransition` flag or a data-fetching result, `useReport(value, { identify })` reports the value, and the `Report` component does the same in a class component ([use-report](/libraries/react/use-report)).
- **A render React threw away is never reported**: a component that suspended, or a transition that was overtaken ([commits, not renders](/libraries/react/lifecycle)).
- **`origin` has limits.** It names the component whose element's handler made the call. After an `await`, in a timer, in an effect or in a form's `action` there is none.
- **The server keeps a limited history.** It holds the latest <Fact name="mcp.eventLimit" /> events and the current value of each label, and a controlled input is one event per keystroke.
- **It is for development, and values under keys like `password` and `token` stay in the app** ([what never leaves](/libraries/react/privacy-and-cost)). A secret under another name is sent as it is.

## When do you not need this?

You do not need this when the cause is in one place. React DevTools shows a hook's value now and shows each labelled hook under its label. A `console.log` in the one handler that does the wrong thing, or a test like the one above, finds a bug you already suspect. Events pay off when a bug lives between components or between commits, and when you want your coding agent to do the reading. If your state lives in a context or a store several components share, see [React Context vs. External State Management: When Should You Switch?](/blog/react-context-vs-external-state-management). If you use Zustand, [how to debug Zustand state with AI and MCP](/blog/debug-zustand-with-ai-and-mcp) shows the same loop for it.

## What if no event arrives?

Two cases are specific to hooks. A label is missing from `status` when the hook has no `{ identify }` as its last argument, or its component has not mounted. A wait times out after a click when the click set the value a hook already holds, as `Apply` did: check `get_state`. For `connected: false`, filters and everything else, see [the troubleshooting page](/agent/troubleshooting). For a wider method, see [the complete guide to debugging vibe-coded applications](/blog/debugging-vibe-coded-applications).

## What should you do next?

Pick the one component whose state you cannot explain, import `useState` and `useReducer` from `rocket-state/adapters/react` in that file, add a label to each, and ask your agent what changed after one click. The [React hooks guide](/libraries/react/) has every hook, `useActionState` and `useOptimistic` included.
