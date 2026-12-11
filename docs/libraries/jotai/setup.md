---
title: Connect your Jotai atoms
description: Report Jotai atoms with reportJotaiAtoms() from the default store, a store given to a Provider, or a Provider with no store, turn the session on, connect your coding agent, and try it on a live store in the page.
---

# Connect your atoms

<p class="lede">One call names the atoms your agent reads, one line in your app's entry turns the session on, all in development only. Below, the real Jotai runs in this page with the real adapter: press its buttons and read what your agent would.</p>

<JotaiLiveStage />

The atoms on the stage, as the stage runs them (the buttons write them through the store):

```ts
import { atom, createStore } from 'jotai';
import { splitAtom } from 'jotai/utils';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';

interface Product {
  name: string;
  price?: { amount: number };
}

const catalogue: Record<string, Product> = {
  'fuel-cell': { name: 'Fuel cell', price: { amount: 40 } },
  'heat-shield': { name: 'Heat shield', price: { amount: 120 } },
  'mystery-crate': { name: 'Mystery crate' },
};

export const cartAtom = atom<string[]>([]);
// The mystery crate has no price: this read throws for it
export const totalAtom = atom((get) =>
  get(cartAtom).reduce((sum, id) => sum + (catalogue[id].price as { amount: number }).amount, 0),
);
export const addToCartAtom = atom(null, (get, set, id: string) => {
  set(cartAtom, [...get(cartAtom), id]);
});

export const couponAtom = atom<string | null>(null);
export const discountAtom = atom(async (get) => {
  const code = get(couponAtom);
  if (code === null) {
    return 0;
  }
  await new Promise((resolve) => setTimeout(resolve, 900));
  return code === 'ORBIT10' ? 10 : 0;
});

export const sessionAtom = atom({ user: null as string | null, accessToken: null as string | null });
export const signInAtom = atom(null, (get, set, credentials: { user: string; accessToken: string }) => {
  set(sessionAtom, { ...get(sessionAtom), ...credentials });
});

const stepsAtom = atom([
  { title: 'Fuel the rocket', done: false },
  { title: 'Check the heat shield', done: false },
]);
export const checklistAtom = splitAtom(stepsAtom);
export const tickStepAtom = atom(null, (get, set, index: number) => {
  const stepAtom = get(checklistAtom)[index];
  set(stepAtom, { ...get(stepAtom), done: !get(stepAtom).done });
});

export const store = createStore();

reportJotaiAtoms(
  store,
  {
    Cart: cartAtom,
    Total: totalAtom,
    Coupon: couponAtom,
    Discount: discountAtom,
    Session: sessionAtom,
    Checklist: checklistAtom,
  },
  { actions: { AddToCart: addToCartAtom, SignIn: signInAtom, TickStep: tickStepAtom } },
);
```

What to look for on the stage:

- **Every atom is shown as soon as it is connected**, each under its label: six labels, six first events. `Discount` comes twice: an async atom is a promise first, then what it resolved to.
- **One write, every atom it changed.** *Add a fuel cell* writes `AddToCart`, and both `Cart` and the derived `Total` are events with that action and its argument.
- **The coupon is two moments.** `Coupon` changes with the write, and `Discount` becomes a promise with it; 900 ms later it resolves to 10, with no action: no write of yours made that change.
- **Sign in sends a token**, and the session never gets it: `accessToken` is written `{ "__type": "Redacted" }` before it leaves the app, in the state and in the action's argument. Pick the event and open *What the app sent*.
- **The checklist is a list of atoms** (`splitAtom`), read through: the agent sees `Checklist[0].done` change, not Jotai's own objects.
- **The mystery crate breaks `Total`.** Its read throws, and `Total` is reported as the error it threw. The app keeps running.

## `reportJotaiAtoms()` {#reportjotaiatoms}

Give it the store, and the atoms to report under their labels: the keys of the object are the names your agent asks for. Name the atoms whose writes are actions in `actions`. It returns the function that ends all of it.

```ts
import { atom, getDefaultStore } from 'jotai';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';

const cartAtom = atom<string[]>([]);
const userAtom = atom({ name: 'Ada' });

export const stopReporting = reportJotaiAtoms(getDefaultStore(), { Cart: cartAtom, User: userAtom });
```

- **Any atom that holds state**: primitive, derived, async, and those of `jotai/utils` (`atomWithStorage`, `atomWithReset`, `atomWithReducer`, `splitAtom`). A write-only atom, `atom(null, write)`, holds nothing: TypeScript refuses it among the atoms, and it goes in `actions`.
- **Reporting an atom mounts it**, as a component that uses it would: its `onMount` runs now. [Mounting, stores and labels](/libraries/jotai/mounting).
- **Only the atoms you name** are reported. [Why you list them](/libraries/jotai/what-the-agent-reads#why-list).

### The default store {#default-store}

An app with no `<Provider>`, or one whose hooks run outside any, uses Jotai's default store: `getDefaultStore()`, as above.

### A store you give `<Provider>` {#provider-store}

Report the store you made, the one you hand the provider:

```tsx
import React from 'react';
import { atom, createStore, Provider } from 'jotai';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';

const cartAtom = atom<string[]>([]);
const store = createStore();

if (process.env.NODE_ENV !== 'production' && typeof window !== 'undefined') {
  reportJotaiAtoms(store, { Cart: cartAtom });
}

export function App({ children }: { children: React.ReactNode }) {
  return <Provider store={store}>{children}</Provider>;
}
```

### A `<Provider>` with no store {#provider}

A `<Provider>` that is given no store makes one of its own, which no code outside it can reach. A component inside it can: Jotai's `useStore()` hands it over, and an effect reports it for as long as the provider lives.

```tsx
import React, { useEffect } from 'react';
import { atom, Provider, useStore } from 'jotai';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';

const cartAtom = atom<string[]>([]);

function ReportAtoms() {
  const store = useStore();
  useEffect(() => reportJotaiAtoms(store, { Cart: cartAtom }), [store]);
  return null;
}

export function App({ children }: { children: React.ReactNode }) {
  return (
    <Provider>
      {process.env.NODE_ENV !== 'production' && <ReportAtoms />}
      {children}
    </Provider>
  );
}
```

The effect's cleanup is the function `reportJotaiAtoms()` returned: when the provider unmounts, every label ends and every atom it mounted is unmounted. Several providers at once, each reported under the same labels: [Mounting, stores and labels](/libraries/jotai/mounting#stores).

## Turn the session on {#session}

The session is what your atoms report to. Turn it on once, in your app's entry, in development:

```ts
import { rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}
```

- **Before or after `reportJotaiAtoms()`**, in any order. Atoms connected before the session starts are told to it as it starts, with what they hold then.
- **`name`** is what the agent's `status` shows for the app. `port`, `host`, `lru`, `only`, `except` and `redact` are the session's other options: [the session](/agent/session#mcp-option).
- **Until it is on, nothing is read or sent**, and no write is named. The atoms are mounted all the same, since mounting is Jotai's: [Mounting](/libraries/jotai/mounting#on-mount).

**An app that has Rocket State's pods as well** turns the session on with the DevTools bridge it already uses, and leaves `rocketStateMcp` out. The atoms report into that session, beside the pods:

```ts
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ mcp: { port: 7717 } });
}
```

## Connect your agent {#agent}

The server ships in the package as `npx rocket-state mcp`. Your agent's client starts it:

```bash
claude mcp add rocket-state -- npx rocket-state mcp
```

Cursor, Codex and any other MCP client take the same command: [Run the server, connect your agent](/agent/connect#clients). Then run your app and ask, in your own words: "Add a fuel cell to the cart and tell me what that changed." The agent calls `status`, acts in the app, and calls `wait_for_event`. How it reads the answer: [Atoms, labels and changes](/libraries/jotai/what-the-agent-reads).

## Where to call it {#where}

`reportJotaiAtoms()` mounts what it reports, whether or not a session is on, so call it where the session is turned on: in the browser, in development.

| The store is | What to do |
| :-- | :-- |
| `getDefaultStore()`, or one made in a module | Call it once, in code that runs only in the browser, as above |
| Made for a `<Provider>` you give it to | The same, with that store |
| Made by a `<Provider>` given no store | A component inside it, with `useStore()` and an effect: [above](#provider) |
| On a server, while it renders (Next.js, Remix) | Not there: the default store is shared by every request, and the atoms would stay mounted on it. Report it in the browser |
| In a test | Call the function it returned after each test: the atoms stay mounted until then |

**Next.js.** With the App Router, put both calls in a client component, the session at module level behind a check for the browser, and the report in an effect:

```tsx
'use client';
import React, { useEffect } from 'react';
import { atom, Provider, useStore } from 'jotai';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';

export const cartAtom = atom<string[]>([]);

if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}

function ReportAtoms() {
  const store = useStore();
  useEffect(() => reportJotaiAtoms(store, { Cart: cartAtom }), [store]);
  return null;
}

export function AtomsProvider({ children }: { children: React.ReactNode }) {
  return (
    <Provider>
      {process.env.NODE_ENV !== 'production' && <ReportAtoms />}
      {children}
    </Provider>
  );
}
```

An effect never runs while the server renders, so the server's stores report nothing and mount nothing.

## Out of your production build {#production}

Put the call behind the same check as the session. A production build then carries nothing of Rocket State: the bundler drops the code behind the check, and the imports with it.

```ts
import { atom, getDefaultStore } from 'jotai';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';

export const cartAtom = atom<string[]>([]);

if (process.env.NODE_ENV !== 'production' && typeof window !== 'undefined') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
  reportJotaiAtoms(getDefaultStore(), { Cart: cartAtom });
}
```

Vite and React Native write the check as they do for the DevTools bridge: [the table](/agent/production#production). What the adapter costs while it is there: [What never leaves, and what it costs](/libraries/jotai/privacy-and-cost#cost).

<p class="next">Next <a href="/libraries/jotai/what-the-agent-reads">Atoms, labels and changes</a></p>
