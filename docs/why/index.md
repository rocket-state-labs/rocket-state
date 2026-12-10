---
title: Why Rocket State
description: Two reasons to choose Rocket State, shown running and measured against eight state libraries.
---

# Why Rocket State

<p class="lede">Two things set it apart. Your coding agent can read what your state is doing, so it stops guessing from the screen. And a change re-renders only the code that read it, with nothing for you to tune. Both are running on this page.</p>

<BenchHeadline show="case" />

## Your agent can see your state {#agents}

A coding agent that clicks through your app sees pixels. Add one option to your app and run one command, and it also sees what each click did: which state changed, who changed it, and what that woke up.

<div class="rs-visual vp-raw rs-bay">
<AgentScene />
</div>

```ts
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

rocketStateReduxDevTools.enable({ mcp: {} }); // in your app, in development
```

```sh
npx rocket-state mcp   # on your machine
```

If the badge on screen says 0 and the state says 1, the bug is in rendering. If no event followed the click, the click never reached the state. The agent knows which, and so do you: the same reports show in the Redux DevTools you may already have open. See [Let a coding agent see your state](/learn/practice/mcp).

## A change touches only what read it {#fine-grained}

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

## Measured against eight libraries {#measured}

The same app, written in each library, timed in the same Chrome on the same machine, <BenchSampleCount /> times per test. Every bar grows at one speed and stops at its measured figure.

<BenchRaces :tests="[
  ['04_select1k', 'Select one row of 1,000'],
  ['07_create10k', 'Create 10,000 rows'],
]" />

Every test, every library and the method are on [Speed, memory and startup](/why/speed).

## What you get {#features}

<ProofTiles />

## Where to go next {#next}

<Cards columns="3">
<Card title="Build something" href="/learn/quickstart" tag="5 minutes">

A todo list in six small files, from an empty folder.

</Card>
<Card title="Bring your app" href="/from/redux-toolkit" tag="One screen at a time">

Side by side with Redux, Zustand, Jotai, MobX and four more.

</Card>
<Card title="Check the choices" href="/why/trade-offs" tag="For the careful">

Every design decision, why it was made, and what it comes to.

</Card>
</Cards>

<p class="next">Next <a href="/why/speed">Speed, memory and startup</a></p>
