---
title: Move over one screen at a time
description: Keep your library and add its adapter, or move to pods one screen at a time - which guide is yours, and the walkthrough every guide shares.
---

# Move over one screen at a time

<p class="lede">You do not stop and rewrite. Rocket State runs next to the library you have, two lines carry a value from one to the other in the same render, and you move a screen when it suits you.</p>

<BridgeDiagram />

## Keep it, or move {#keep-or-move}

You do not have to move to give your agent your state. Every library these guides start from has an adapter: one call per store reports it to the same MCP server, and your agent reads every change, with the action that made it where the library names one, and none of Rocket State's engine in your app. [Find your library](/libraries/).

Moving is for what the engine adds on top of that:

| Keep your library, add its adapter | Move to pods |
| :-- | :-- |
| Your agent reads each store, each change and, where the library names one, its action | Your agent reads each write with the origin you give it, and each reaction with the change that woke it |
| Your components render as they do today | A change renders the one element that read it, where a component did |
| Your library's speed | [Measured](/why/speed) against each of these libraries |
| Nothing to rewrite | One screen at a time, with both in one app, and the agent watching both |

Both start the same day: the adapter now, and the move one screen at a time, in one session.

## Which guide is yours {#guides}

Each guide puts your code and the same code in Rocket State side by side, says what you gain and what you trade for it, and keeps what is particular to that library. What they share is on this page.

<Cards columns="3">
<Card title="Redux Toolkit" href="/from/redux-toolkit">

Your slice reducers run as they are, read one field at a time.

</Card>
<Card title="Zustand" href="/from/zustand">

The same small modules, with no selectors to write.

</Card>
<Card title="Jotai" href="/from/jotai">

One pod holds what took many atoms.

</Card>
<Card title="MobX" href="/from/mobx">

Observables and reactions, as plain immutable values.

</Card>
<Card title="Valtio" href="/from/valtio">

The module shape stays; only the write changes.

</Card>
<Card title="Recoil" href="/from/recoil">

A way forward to React 19.

</Card>
<Card title="Context and useState" href="/from/context">

Only what reads a value renders for it.

</Card>
<Card title="Legend-State" href="/from/legend-state">

The closest in design; much of the code changes only its import.

</Card>
</Cards>

## The walkthrough {#walkthrough}

### 1. Install it next to what you have {#install}

```sh
npm install rocket-state
```

There is no provider to add, no store to create and no build plugin. Nothing in the app changes until a file imports a pod.

### 2. Bridge in: your library's value as a pod {#bridge-in}

[`useSyncedPod()`](/learn/react/synced-pod#usesyncedpod) takes any value a hook returns and gives back a read-only pod that holds it, in the same render. Everything under that component can then be written for pods today, while the state above it has not moved:

```tsx
import React from 'react';
import type { ReadonlyPod } from 'rocket-state';
import { Satellite, useSyncedPod } from 'rocket-state/react';

declare function useNameFromYourStore(): string; // the hook your library has

export function Greeting() {
  const name = useNameFromYourStore();
  const name$ = useSyncedPod(name); // a read-only pod, current in this render
  return <Banner name$={name$} />;
}

const Banner = React.memo(function Banner({ name$ }: { name$: ReadonlyPod<string> }) {
  // Renders once: name$ is the same pod on every render of Greeting
  return (
    <h1>
      Hello, <Satellite>{name$}</Satellite>
    </h1>
  );
});
```

`React.memo` is what makes the bridge pay at once. A child renders with its parent unless it is memoized; the pod is the same object on every render, so a memoized child that takes it never renders again, and the one leaf that shows the value does.

### 3. Bridge back: a pod's value in your library {#bridge-back}

State that has moved may still be needed by code that has not. A satellite (a function that re-runs when the pods it read change) writes it there:

```ts
import { pod, satellite } from 'rocket-state';

declare const yourStore: { setTheme(theme: string): void }; // the store you still have

const theme$ = pod('dark');

satellite(() => yourStore.setTheme(theme$.get())); // now, and whenever theme$ changes
```

Each guide shows both bridges with its library's own calls.

### 4. Move one screen {#one-screen}

Pick a screen whose state few others share. The same four moves apply whatever you come from:

| What you have | Becomes |
| :-- | :-- |
| The state | A [pod](/learn/state/hold-a-value#pod), in a module of its own |
| The functions that change it | Plain functions that call `.set()`, `.push()` or `.remove()`. A reducer you keep runs as it is in a [reducer pod](/learn/actions/reducers#reducerpod) |
| Values worked out from it | [Computed pods](/learn/state/derive#computed): `pod(() => ...)` |
| Code that reacts to it, and requests | [`satellite()`](/learn/state/react-to-changes#satellite) and [`asyncPod()`](/learn/async/fetch-data#asyncpod) |

Components read with [`usePodValue()`](/learn/react/use-pod-value#usepodvalue), or put the one element that changes in a [`<Satellite>`](/learn/react/satellite#satellite).

### 5. Test what moved {#tests}

Pods need no test harness. One line in your setup file starts every test from the values the pods were created with, and the tests of the code that has not moved are untouched:

```ts
import { afterEach } from 'vitest';
import { restorePods } from 'rocket-state';

afterEach(() => {
  restorePods();
});
```

See [Test your state](/learn/practice/testing).

### 6. Let your coding agent check the move {#agent}

Report the store that has not moved with its adapter, and the pods that have with their labels, in one session. Your agent then reads both while it clicks through the screen, with the action or origin of each change where there is one: a migration checked by events, where a screenshot can only say that the page looks the same.

```ts
import { pod } from 'rocket-state';
import { create } from 'zustand';
import { reportZustandStore } from 'rocket-state/adapters/zustand';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

export const useSettings = create(() => ({ theme: 'dark' })); // not moved yet
export const cart$ = pod({ items: [] as string[] }, { identify: 'Cart' }); // moved

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ mcp: {} }); // reports to `npx rocket-state mcp`
  reportZustandStore(useSettings, { identify: 'Settings' });
}
```

The agent sees `zustand/Settings` and `pod/Cart` side by side, with the same tools. See [Alongside pods](/agent/session#alongside-pods), and [Run the server, connect your agent](/agent/connect).

### 7. Remove what is left {#remove}

When no file imports the old library, delete the bridges (the components under them do not change), the stores and the package.

## What every app gains {#everyone}

Each guide lists what is particular to its library. These come with every move:

<ProofTiles />

- **One element renders, where a component did.** [`<Satellite>`](/learn/react/satellite#satellite) updates a text node without its component; [`<Satellite.Each>`](/learn/react/lists#satellite-each) renders the one row whose item changed.
- **Derived values that run once.** A [computed pod](/learn/state/derive#computed) recalculates only when something it read changed and something reads it, and a value derived from two others that change together is worked out once.
- **Your coding agent sees the state.** Every labelled change says what it woke and, with an origin, who made it: [to an agent](/agent/), and in [Redux DevTools](/learn/practice/devtools#what-triggered-it).
- **Requests that cannot arrive out of order.** [`asyncPod()`](/learn/async/fetch-data#asyncpod) lets only the newest request write, and [`onCancel()`](/learn/async/fetch-data#oncancel) stops the real one with any request library.
- **React 16.8 to 19**, with one build. See [React 16.8 to 19](/why/react-compatibility).
- **Speed and memory, measured** against each of these libraries: [Speed, memory and startup](/why/speed).

## What stands in for age {#instead-of-age}

Rocket State is newer than the library you are leaving, so its guides do not ask you to take it on its age. They ask you to look at what is checked on every change: the coverage that is enforced, the whole suite on four React versions, randomized tests against a plain model, and real Next.js and React Native apps built from the published files. [It is new](/why/trade-offs#new) has the reasoning, and the move itself is the cheapest test there is: one screen, beside what you have.

## What leaving would cost {#leaving}

Little, by design. A pod holds your plain values: `.get()` hands back the object you gave it, typed as you typed it, and a write never changes an object you hold. The two bridges work in both directions, so moving off is this page walked the other way: [`usePodValue()`](/learn/react/use-pod-value#usepodvalue) reads a pod into any component, and a satellite writes one into any store.

<p class="next">Next <a href="/learn/quickstart">Build something in 5 minutes</a></p>
