---
title: Connect your RecoilRoot
description: Render ReportRecoilState inside a RecoilRoot, or call useReportRecoilState(), turn the session on with rocketStateMcp, connect your coding agent, and try it on a live RecoilRoot in the page.
---

# Connect your RecoilRoot

<p class="lede">One line inside your root and one in your app's entry, both in development only. Below, the real Recoil runs in this page, on React 18, with the real reporter: press its buttons and read what your agent would.</p>

<RecoilLiveStage />

The state on the stage, as the stage runs it (its buttons call the setters of these atoms, and `<Summary>` reads the two selectors):

```tsx
import React from 'react';
import { atom, RecoilRoot, selector } from 'recoil';
import { ReportRecoilState } from 'rocket-state/adapters/recoil';

const PRICES: Record<string, number> = { 'fuel-cell': 40, 'heat-shield': 120 };

export const cartState = atom({ key: 'cart', default: { items: [] as string[] } });
export const couponState = atom<string | null>({ key: 'coupon', default: null });
export const sessionState = atom({
  key: 'session',
  default: { user: null as string | null, accessToken: null as string | null },
});

export const cartTotal = selector({
  key: 'cartTotal',
  get: ({ get }) => {
    const sum = get(cartState).items.reduce((total, id) => total + PRICES[id], 0);
    return get(couponState) === null ? sum : Math.round(sum * 0.9);
  },
});

// A request, as a carrier would answer it: free over $100
export const shippingQuote = selector({
  key: 'shippingQuote',
  get: async ({ get }) => {
    const total = get(cartTotal);
    await new Promise((resolve) => setTimeout(resolve, 900));
    return { fee: total > 100 ? 0 : 9, days: 3 };
  },
});

export function Shop({ children }: { children: React.ReactNode }) {
  return (
    <RecoilRoot>
      <ReportRecoilState selectors />
      {children}
    </RecoilRoot>
  );
}
```

What to look for on the stage:

- **The first events are every atom read so far**, each under its key: `cart`, `coupon` and `session`. The selectors follow, once the reporter has looked at them after the render: `cartTotal`, and `shippingQuote` as a promise, then with its value.
- **Every change is an event per atom.** *Add a fuel cell* is `recoil/cart`, then `recoil/cartTotal`, reported once React has rendered the new total, then `recoil/shippingQuote` twice: a promise while the quote loads, and its value.
- **No action, and no origin.** Recoil names neither for a change: the event says what changed, not who asked.
- **Sign in sends a token**, and the session never gets it: the token is written `{ "__type": "Redacted" }` before it leaves the app, and the event lists `session.user` alone. Pick the event and open *What the app sent*.
- **Hide the summary, then change the cart.** Nothing reads the two selectors now, and their values are gone: both labels end, and `get_state` no longer shows them. Show the summary again, and they come back with their values.
- **Empty the cart** puts the atom back to its default: one more change of `cart`.

## The reporter {#reportrecoilstate}

`<ReportRecoilState />` renders nothing. Put it **inside** the `<RecoilRoot>` whose state you want read, once:

```tsx
import React from 'react';
import { RecoilRoot } from 'recoil';
import { ReportRecoilState } from 'rocket-state/adapters/recoil';

export function Root({ children }: { children: React.ReactNode }) {
  return (
    <RecoilRoot>
      {process.env.NODE_ENV !== 'production' && <ReportRecoilState selectors />}
      {children}
    </RecoilRoot>
  );
}
```

- **As it mounts**, it reports every atom that has been read. After that, at every transaction, every atom the transaction changed. [What the agent reads](/libraries/recoil/what-the-agent-reads).
- **`selectors`** reports each selector a component reads as well. It is off by default, and read as the reporter mounts. [Selectors](/libraries/recoil/selectors).
- **`identify`** names what is reported, or leaves it out. [Labels, families and roots](/libraries/recoil/labels#identify).
- **Unmounting it ends every label it reported**: the agent is told each ended. Under React's StrictMode, the unmount and mount React makes as it first mounts are not an ending: the reports go on.
- **Outside a `<RecoilRoot>`** it fails as any Recoil hook does there, with Recoil's own error, which the adapter leaves as it is.

## As a hook {#hook}

`useReportRecoilState()` is the same reporter, called in a component of your own inside the root. It takes `identify`, and not `selectors`:

```tsx
import React from 'react';
import { atom, useRecoilValue } from 'recoil';
import { useReportRecoilState } from 'rocket-state/adapters/recoil';

const nameState = atom({ key: 'name', default: 'Ada' });

// Rendered inside <RecoilRoot>
export function App() {
  useReportRecoilState({ identify: (key) => `App ${key}` });
  return <h1>{useRecoilValue(nameState)}</h1>;
}
```

Why not `selectors`: a selector's value is read after the render that follows each transaction, so the reporter renders again after every transaction. As a component of its own it renders nothing; as a hook, it would render the component that calls it. Use the component when you want the selectors.

## Turn the session on {#session}

The session is what the reporter reports to. Turn it on once, in your app's entry, in development:

```ts
import { rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}
```

- **Before or after the root mounts**, in any order. The reporter watches its root from the moment it mounts, and a session that starts later is told at once what every atom and selector holds.
- **`name`** is what the agent's `status` shows for the app. `port`, `host`, `lru`, `only`, `except` and `redact` are the session's other options: [the reference](/reference/adapters#rocketstatemcp).
- **Until it is on, nothing is sent.** What the reporter still does with no session, and what that costs: [What it costs](/libraries/recoil/privacy-and-cost#cost).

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

Cursor, Codex and any other MCP client take the same command: [Run the server, connect your agent](/agent/connect#clients). Then run your app and ask, in your own words: "Add a fuel cell to the cart and tell me what that changed." The agent calls `status`, acts in the app, and calls `wait_for_event`. How it reads the answer: [What the agent reads](/libraries/recoil/what-the-agent-reads).

## Where the root is {#where}

| Your app has | What to do |
| :-- | :-- |
| One `<RecoilRoot>` at the top | The reporter inside it, as above |
| Several roots (an editor and its preview, a widget mounted apart) | A reporter in each. Their atoms share keys, and are told apart: [Several roots](/libraries/recoil/labels#several-roots) |
| A tree bridged with `useRecoilBridgeAcrossReactRoots_UNSTABLE` | Nothing more: it shares its root's state, and its root's reporter |
| A `<RecoilRoot override={false}>` inside another | Nothing more: it adds no state of its own |
| The App Router of Next.js | The root and the reporter in a client component, and the session turned on in the browser: below |
| Tests | Nothing: with no session on, nothing is sent |

**Next.js.** `<RecoilRoot>` needs a client component. Turn the session on in the browser: a page rendered on the server runs no effect, so the reporter reports nothing there.

```tsx
'use client';
import React from 'react';
import { RecoilRoot } from 'recoil';
import { rocketStateMcp } from 'rocket-state/adapters';
import { ReportRecoilState } from 'rocket-state/adapters/recoil';

if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <RecoilRoot>
      {process.env.NODE_ENV !== 'production' && <ReportRecoilState selectors />}
      {children}
    </RecoilRoot>
  );
}
```

## Out of your production build {#production}

Put the reporter behind the same check as the session, as every sample on these pages does. A bundler then leaves both out of a production build, with everything they import: the entry has no side effects. The reporter is built on Recoil's transaction observer, for which Recoil copies the root's state at every transaction, session or not, so it belongs in development only.

Vite and React Native write the check as they do for the DevTools bridge: [the table](/learn/practice/devtools#production). What the reporter costs while it is there: [What never leaves, and what it costs](/libraries/recoil/privacy-and-cost#cost).

<p class="next">Next <a href="/libraries/recoil/what-the-agent-reads">Atoms, changes and effects</a></p>
