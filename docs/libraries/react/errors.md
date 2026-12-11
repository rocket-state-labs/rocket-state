---
title: The errors React catches, read by your agent
description: reportRootErrors() reports what an error boundary caught, what nothing caught and what React recovered from, with the components it was thrown in; which React calls which callback, and reportErrors() for a handler that throws.
---

# Errors React catches

<p class="lede">From React 19, an error a boundary caught, and a hydration mismatch React recovered from, are no longer thrown again: the screen shows a fallback, and only the console says why. A coding agent cannot read a console. Hand the root three callbacks, and it reads each error with the components it was thrown in.</p>

## `reportRootErrors()` {#reportrooterrors}

It returns the three error callbacks of a root, to hand to `createRoot` or `hydrateRoot`:

```tsx
import React from 'react';
import { createRoot } from 'react-dom/client';
import { reportRootErrors } from 'rocket-state/adapters/react';

class ReceiptBoundary extends React.Component<{ children: React.ReactNode }, { hasFailed: boolean }> {
  override state = { hasFailed: false };

  static getDerivedStateFromError() {
    return { hasFailed: true };
  }

  override render() {
    return this.state.hasFailed ? <p>The receipt failed to render.</p> : this.props.children;
  }
}

function Receipt({ order }: { order?: { total: number } }) {
  return <p>Total ${(order as { total: number }).total}</p>;
}

function Checkout() {
  return (
    <ReceiptBoundary>
      <Receipt />
    </ReceiptBoundary>
  );
}

createRoot(document.getElementById('root') as HTMLElement, reportRootErrors()).render(<Checkout />);
```

The receipt throws as it renders, the boundary shows its line, and the agent reads:

<HubResult tool="wait_for_event" call='error: true' open="events.0" result='{"events":[{"id":47324718640001,"msSinceSessionStart":24,"type":"error/react caught","action":{"message":"Cannot read properties of undefined (reading &apos;total&apos;)","name":"TypeError","components":["Receipt","ReceiptBoundary","Checkout"]},"error":"TypeError: Cannot read properties of undefined (reading &apos;total&apos;)"}],"cursor":"47324718641-47324718640001","timedOut":false}'>
<template #type>What became of it: <code>react caught</code>, <code>react uncaught</code> or <code>react recoverable</code>.</template>
<template #action>Its message and name, and the first five components of React's component stack, the one that threw first. React's own elements (<code>div</code>, <code>p</code>) are left out.</template>
<template #error>The error's name and message. Never its stack, and never the error object.</template>
</HubResult>

| Event | React calls | For |
| :-- | :-- | :-- |
| `error/react caught` | `onCaughtError` | An error an error boundary caught (React 19 and later) |
| `error/react uncaught` | `onUncaughtError` | An error thrown in rendering that no boundary caught: React unmounts the root (React 19 and later) |
| `error/react recoverable` | `onRecoverableError` | An error React recovered from: a hydration mismatch, or a render that threw and passed when React tried again (React 18 and later) |

- **None of them changes state**, and `status` counts them (`errorEvents`) and names the newest (`latestError`). `wait_for_event` with `error: true` waits for the next one.
- **It reports only while a session is on**, never throws, and keeps nothing.
- **Spread it with options of your own**: `createRoot(container, { ...reportRootErrors(), identifierPrefix: 'shop' })`.

## A hydration mismatch {#hydration}

A page rendered on a server whose text differs in the browser is regenerated there, and React says so only in the console. A component that wrote `typeof window === 'undefined' ? 'server time' : 'browser time'`:

<HubRows tool="list_events" call='error: true'>
<HubRow type="error/react recoverable" action='{ message: "Hydration failed because the server rendered text didn&apos;t match the client. …", name: "Error", components: ["Clock", "Page"] }' error="Error: Hydration failed because the server rendered text didn't match the client. …" />
</HubRows>

`components` names the component that rendered the text, and the one around it.

## The console reads as it did {#console}

Giving a root a callback replaces what React does by default for that kind of error. So each callback does what React's default does, unless you hand it your own, which is called instead, after the report:

```tsx
import React from 'react';
import { hydrateRoot } from 'react-dom/client';
import { reportRootErrors } from 'rocket-state/adapters/react';

declare function logToService(error: unknown, componentStack: string | null | undefined): void;

function App() {
  return <h1>Orbit Supply</h1>;
}

hydrateRoot(
  document.getElementById('root') as HTMLElement,
  <App />,
  reportRootErrors({
    onCaughtError: (error, errorInfo) => logToService(error, errorInfo.componentStack),
  }),
);
```

React's defaults, as React 19.0 to 19.3 have them, which the callbacks follow:

| Kind | Development build | Production build |
| :-- | :-- | :-- |
| Caught | `console.error` with two sentences naming the component that threw and the boundary | `console.error` alone |
| Uncaught | `reportError()`, then a `console.warn` that suggests an error boundary | `reportError()` |
| Recoverable | `reportError()` | `reportError()` |

Where there is no `reportError`, React 19 dispatches an `error` event on `window`, or emits `uncaughtException` on Node's `process`, or logs; React 18 logs. Which build React runs is read from `process.env.NODE_ENV`, as React's own entry chooses it. The console then reads as without the callbacks, but for three details: the name in React's sentences is the first frame of the component stack, which differs from React's where a `displayName` or a `forwardRef` renames a component; an error a Server Component threw is logged without the badge React puts before it; and React 19.0's own default also hands React DevTools the component stack, through React's internals, which this does not touch.

## A handler that throws {#handlers}

An error thrown in an event handler, a timer or a promise never passes through React's root: React's callbacks are not called for it. `reportErrors()` of `rocket-state/adapters` reports what nothing caught. The `Check out` button of the stage on [Connect your hooks](/libraries/react/setup), whose handler throws:

<HubRows tool="wait_for_event" call='error: true'>
<HubRow type="error/uncaught" action='{ message: "The checkout button is not wired yet", name: "Error", source: "http://localhost:5218/assets/stage-frames/reactStage.frame-2a4208f7ae.js:26244" }' error="Error: The checkout button is not wired yet" />
</HubRows>

`source` is where the browser says the error was thrown: the script, as the page loaded it, and its line. Turn both on in development: [Report what React catches](/libraries/react/setup#root-errors). What `reportErrors()` observes everywhere: [Errors](/agent/errors#reporterrors).

## Which React calls which {#versions}

| React | What reaches the agent |
| :-- | :-- |
| 19 and later | All three callbacks |
| 18 | `onRecoverableError` only: a hydration mismatch is reported, and React 18 hands over a second one, that the whole root is rendered again in the browser. An error nothing caught is thrown out of React, where `reportErrors()` reports it as `error/uncaught` |
| 18.0 and 18.1 | As 18, with no component stack: `components` is empty |
| 16.8 and 17 | No callbacks: the root takes no such options, and these are never called. An error nothing caught is thrown out of React, where `reportErrors()` reports it |

<p class="next">Next <a href="/libraries/react/privacy-and-cost">What never leaves, and what it costs</a></p>
