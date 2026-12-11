---
title: Connect React's hooks to your coding agent
description: Give useState, useReducer, useMemo and React 19's hooks a label, turn the session on with rocketStateMcp, report the errors a root catches, connect your coding agent, and try it on a live React app in the page.
---

# Connect your hooks

<p class="lede">One more argument on the hooks you want read, one line in your app's entry, and one in the root. Below, a real React app runs in this page with the real hooks: press its buttons, send its form, and read what your agent would.</p>

<ReactLiveStage />

The app on the stage, as the stage runs it (its buttons and its form are React's, in a frame of their own):

```tsx
import React from 'react';
import { useActionState, useMemo, useReducer, useState } from 'rocket-state/adapters/react';

const PRICES: Record<string, number> = { 'fuel-cell': 40, antenna: 25 };

function cartReducer(items: string[], action: { type: 'added'; item: string }): string[] {
  return [...items, action.item];
}

async function signIn(_message: string, form: FormData): Promise<string> {
  await new Promise((resolve) => setTimeout(resolve, 900));
  return `Welcome, ${String(form.get('email')).split('@')[0]}`;
}

function AddButton({ onAdd }: { onAdd: () => void }) {
  return <button onClick={onAdd}>Add a fuel cell</button>;
}

function BundleButton({ onAdd }: { onAdd: () => void }) {
  return <button onClick={onAdd}>Add the launch kit</button>;
}

function CouponButton({ onApply }: { onApply: () => void }) {
  return <button onClick={onApply}>Apply ORBIT10</button>;
}

function Banner({ onDismiss }: { onDismiss: () => void }) {
  const [message] = useState('Free shipping over $50', { identify: 'Banner' });
  return (
    <p>
      {message} <button onClick={onDismiss}>Dismiss</button>
    </p>
  );
}

function SignInForm() {
  const [message, submit, isPending] = useActionState(signIn, '', { identify: 'Sign-in' });
  return (
    <form action={submit}>
      <input name="email" defaultValue="ada@orbit.supply" />
      <input name="password" type="password" defaultValue="hunter2" />
      <button disabled={isPending}>Sign in</button>
      <output>{message}</output>
    </form>
  );
}

export function Shop() {
  const [items, dispatch] = useReducer(cartReducer, [], { identify: 'Cart' });
  const [coupon, setCoupon] = useState('', { identify: 'Coupon' });
  const total = useMemo(
    () => {
      const sum = items.reduce((amount, item) => amount + (PRICES[item] ?? 0), 0);
      return coupon === '' ? sum : Math.round(sum * 0.9);
    },
    [items, coupon],
    { identify: 'Total' },
  );
  const [isBannerShown, setBannerShown] = React.useState(true);
  return (
    <>
      {isBannerShown ? <Banner onDismiss={() => setBannerShown(false)} /> : null}
      <AddButton onAdd={() => dispatch({ type: 'added', item: 'fuel-cell' })} />
      <BundleButton
        onAdd={() => {
          dispatch({ type: 'added', item: 'fuel-cell' });
          dispatch({ type: 'added', item: 'antenna' });
        }}
      />
      <CouponButton onApply={() => setCoupon('ORBIT10')} />
      <button onClick={() => setCoupon((code) => code)}>Set the same coupon</button>
      <SignInForm />
      <p>Total ${total}</p>
    </>
  );
}
```

What to look for on the stage:

- **The first request carries every label**: `Banner`, `Sign-in`, `Cart`, `Coupon` and `Total`, each with the value its first commit showed.
- **`origin` names the component** whose button made the change: `AddButton`, `BundleButton`, `CouponButton`. React's owner stack says so in its development build, which the stage runs.
- **The launch kit is one event** with `{ batched: [...] }`: two dispatches in one click are one render, and the actions are listed in the order React applied them.
- **`Set the same coupon` sends nothing.** React keeps the state it had and commits nothing, so there is nothing to report.
- **Sign in is two events**, `isPending` going `true`, then the answer with `isPending` back to `false`. The form's fields are the action, and the password never leaves: pick the event and open *What the app sent*.
- **Dismiss ends the `Banner` label**: the component unmounted, and the agent is told.
- **Break the receipt** throws while React renders, and the boundary catches it: `error/react caught`, with the components it was thrown in. **Check out** throws in its handler: `error/uncaught`.

## One argument more {#label}

Each hook takes the label as one more, **last** argument, `{ identify: '...' }`, after every argument React's own hook takes. Without it, it is React's hook: it returns React's very setter and reports nothing.

| Hook | With a label |
| :-- | :-- |
| `useState` | `useState(initial, { identify: 'Coupon' })` |
| `useReducer` | `useReducer(reducer, initial, { identify: 'Cart' })`, or `useReducer(reducer, argument, init, { identify: 'Cart' })` |
| `useMemo` | `useMemo(factory, dependencies, { identify: 'Total' })` |
| `useActionState` (React 19) | `useActionState(action, initial, { identify: 'Sign-in' })`, or after a `permalink` |
| `useOptimistic` (React 19) | `useOptimistic(value, { identify: 'Likes shown' })`, or after a reducer |
| `useReport` | `useReport(value, { identify: 'Theme' })`: the label is required |

- **Give it on every render of a component, or on none.** A hook with a label calls more of React's hooks than one without, and React requires the same hooks on every render.
- **The label is the name the agent asks for**: in every event's type (`useReducer/Cart`), in every path (`Cart[0]`), and what the session's `only` and `except` match.
- **One label per mounted component.** The instances of one component are numbered for you (`Row`, `Row#2`); a label of their own reads better, `` { identify: `Row ${id}` } ``: [Labels, instances and endings](/libraries/react/labels).
- **Everything else is React's.** The state, the reducer, `init`, the dependencies and the setter's behaviour are React's own; the setter or `dispatch` you get back is a stable function of the adapter's, the same for the life of the component, which calls React's once, at once.

## Import them by their names {#imports}

Import each hook under its own name, from `rocket-state/adapters/react`, in a file where you want it read, and keep React's for the rest:

```tsx
import React, { useEffect } from 'react';
import { useState } from 'rocket-state/adapters/react';

export function Countdown({ seconds }: { seconds: number }) {
  const [left, setLeft] = useState(seconds, { identify: 'Countdown' });
  useEffect(() => {
    const timer = setInterval(() => setLeft((value) => Math.max(0, value - 1)), 1000);
    return () => clearInterval(timer);
  }, []);
  return <p>{left}</p>;
}
```

`react-hooks/exhaustive-deps` knows a setter as stable by the name of the hook that returned it, so `setLeft` needs no place in the list, as with React's own. Under another name (`import { useState as useReportedState }`) or through a namespace, the rule no longer knows it. What the React Compiler makes of them: [DevTools, the Compiler and React Native](/libraries/react/tooling#compiler).

## Turn the session on {#session}

The session is what your hooks report to. Turn it on once, in your app's entry, in development:

```ts
import { rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}
```

- **Before or after the first render**, in any order. A hook mounted before the session starts is told to it as it starts, with what its last commit showed.
- **`name`** is what the agent's `status` shows for the app. `port`, `host`, `lru`, `only`, `except` and `redact` are the session's other options: [the session](/agent/session#mcp-option).
- **Until it is on, the hooks send nothing** and read no owner stack.

**An app that has Rocket State's pods as well** turns the session on with the DevTools bridge it already uses, and leaves `rocketStateMcp` out. The hooks report into that session, beside the pods:

```ts
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ mcp: { port: 7717 } });
}
```

## Report what React catches {#root-errors}

From React 19 an error a boundary caught is no longer thrown again: only the console knows. Hand the root `reportRootErrors()`, and `reportErrors()` for what nothing catches:

```tsx
import React from 'react';
import { createRoot } from 'react-dom/client';
import { reportErrors } from 'rocket-state/adapters';
import { reportRootErrors } from 'rocket-state/adapters/react';

function App() {
  return <h1>Orbit Supply</h1>;
}

if (process.env.NODE_ENV !== 'production') {
  reportErrors();
}

createRoot(document.getElementById('root') as HTMLElement, reportRootErrors()).render(<App />);
```

The console reads as it does without it. Every kind, and which React calls which: [Errors React catches](/libraries/react/errors).

## Connect your agent {#agent}

The server ships in the package as `npx rocket-state mcp`. Your agent's client starts it:

```bash
claude mcp add rocket-state -- npx rocket-state mcp
```

Cursor, Codex and any other MCP client take the same command: [Run the server, connect your agent](/agent/connect#clients). Then run your app and ask, in your own words: "Add a fuel cell to the cart and tell me what that changed." The agent calls `status`, acts in the app, and calls `wait_for_event`. How it reads the answer: [State, actions and origins](/libraries/react/what-the-agent-reads).

## Where the hooks run {#where}

| Where | What happens |
| :-- | :-- |
| A client component | Reported as React commits it |
| Next.js, the App Router | In a file marked `'use client'`, as for any hook. The server's render reports nothing; the browser's commits do. Turn the session on in the browser |
| Server rendering (`renderToString`, streaming) | It renders as React's hook does, reporting nothing and throwing nothing: there is no commit on a server |
| React Native | The same hooks; the session needs the address of your computer: [React Native](/libraries/react/tooling#react-native) |
| A test | Nothing: with no session on, nothing is sent |

**Next.js.** Turn the session on in a client component near the root, so that it runs in the browser only:

```tsx
'use client';
import React from 'react';
import { rocketStateMcp } from 'rocket-state/adapters';

if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}

export function Session({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
```

## In a production build {#production}

The hooks are your app's state, so a production build keeps them. Behind the `NODE_ENV` check, it carries none of the session and none of its sender: no session is ever on, so each hook does what React's does, and sends nothing. What that costs, hook by hook: [What never leaves, and what it costs](/libraries/react/privacy-and-cost#cost).

<p class="next">Next <a href="/libraries/react/what-the-agent-reads">State, actions and origins</a></p>
