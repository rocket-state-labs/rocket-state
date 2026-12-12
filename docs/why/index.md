---
title: Why Rocket State
description: Your coding agent reads what every click did to your state, in the library you already use. And when you want the fastest state for React, Rocket State's own engine is built around the same server.
---

# Why Rocket State

<p class="lede">Your coding agent can read what your state is doing, so it stops guessing from the screen. That works with the state library you have today. And when you want state that re-renders only what read a change, Rocket State's own engine is built around the same server, and measured against the libraries it would replace. Both are running on this page.</p>

## Your agent can see your state {#agents}

A coding agent that clicks through your app sees pixels. Turn one session on in your app, run one command, and it also sees what each click did: which state changed, the action that did it and who made it where those are named, what that woke up, and what threw.

<div class="rs-visual vp-raw rs-bay">
<AgentScene />
</div>

If the badge on screen says 0 and the state says 1, the bug is in rendering. If no event followed the click, the click did not reach the reported state. The agent knows which, from data, in two calls per action. A fix it makes, it checks the same way.

- **It reads, and never writes.** Every tool that looks at state only reads; the agent changes state the way a user does, through the app.
- **Secrets stay in the app.** Passwords, tokens and keys are kept out of every report, as the report is written.
- **It sends nothing from production.** Behind one build-time check a production build carries none of the session and none of its sender; of the adapters, only React's drop-in hooks stay, as your components' own hooks.

See [Give your agent your state](/agent/).

## Whatever holds your state {#any-library}

Keep the library you chose. Redux and Redux Toolkit, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query and React's own hooks each report through an adapter of one call, and the agent reads them with the same tools, with the action that made each change where the library names one:

```ts
import { configureStore } from '@reduxjs/toolkit';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reduxReporter } from 'rocket-state/adapters/redux';
import { cartReducer } from './cart';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}

export const store = configureStore({
  reducer: { cart: cartReducer },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(reduxReporter({ identify: 'Shop' })),
});
```

```sh
npx rocket-state mcp   # your agent's client starts it
```

Nothing to migrate, and none of Rocket State's engine in your app. Here four libraries report into one session, and one click reads as what it did to each:

<div class="rs-visual vp-raw rs-bay">
<AdapterScene />
</div>

Every release of each of those libraries, from the oldest its adapter supports, is run against its adapter, and each new one the day it is published: [every release, tested](/why/adapter-compatibility). [Find your library](/libraries/).

## The engine built around it {#engine}

Rocket State is also a state library of its own, built from the ground up around that server: a write carries the name of the code that made it, and every reaction says which change woke it, from one label each. And it is fast. A change re-renders only the code that read it, with nothing for you to tune.

<BenchHeadline show="case" />

### A change touches only what read it {#fine-grained}

This panel is the library running. Run a line and watch which pieces React renders, and how many stay still.

<LiveProof />

What it takes to write a piece of that panel:

```tsx
import React from 'react';
import { pod } from 'rocket-state';
import { usePodValue } from 'rocket-state/react';

const mission$ = pod({ name: 'Artemis IX', fuel: 82 });

export function FuelGauge() {
  // Subscribes to fuel. A new name does not re-render this.
  const fuel = usePodValue(mission$.fuel);
  return <span>{fuel}%</span>;
}
```

No store to configure, no provider, no selector to write for a field, no dependency array to keep right.

### Measured against eight libraries {#measured}

The same app, written in each library, timed in the same Chrome on the same machine, <BenchSampleCount /> times per test. Every bar grows at one speed and stops at its measured figure.

<BenchRaces :tests="[
  ['04_select1k', 'Select one row of 1,000'],
  ['07_create10k', 'Create 10,000 rows'],
]" />

Every test, every library and the method are on [Speed, memory and startup](/why/speed). What each part of the package adds to your bundle is on [Bundle size](/why/bundle-size), and how it compares feature by feature on [Feature comparison](/why/comparison).

### What you get {#features}

<ProofTiles />

## Where to go next {#next}

<Cards columns="3">
<Card title="Give your agent your state" href="/agent/" tag="Any library">

The server, the session and the loop, for the library you have.

</Card>
<Card title="Build something" href="/learn/quickstart" tag="The engine, 5 minutes">

A todo list in six small files, from an empty folder.

</Card>
<Card title="Bring your app over" href="/from/" tag="One screen at a time">

Side by side with Redux, Zustand, Jotai, MobX and four more.

</Card>
</Cards>

<p class="next">Next <a href="/why/adapter-compatibility">Every release of every library, tested</a></p>
