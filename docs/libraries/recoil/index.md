---
title: Your Recoil atoms, read by your coding agent
description: Report the atoms and selectors of a RecoilRoot to the Rocket State MCP server, so a coding agent reads each one under its key, every change a transaction made, what is loading, and a selector by the value Recoil already computed.
---

# Your Recoil atoms, read by your coding agent

<p class="lede">Keep Recoil. Render one component inside your <code>&lt;RecoilRoot&gt;</code>, and the coding agent driving your app reads its state as a graph: every atom under its key, every change a transaction made, what is still loading, and, if you ask, every selector your components read, by the value Recoil already computed. Every release from 0.0.11 to 0.7.7.</p>

<HubHero library="recoil" lines="recoil" imports="ReportRecoilState, useReportRecoilState" fact="Runs none of your selectors" fact-text="It peeks at what Recoil holds: no selector of yours runs, and no request starts, because of it." />

## An agent at work on a Recoil app {#watch}

<div class="rs-visual vp-raw rs-bay">
<AgentScene library="recoil" />
</div>

Two sessions on one `<RecoilRoot>`. In the first, the cart badge stays at 0: the agent clicks, reads that the `cart` atom did get the item and the `cartTotal` selector followed, and so knows the fault is in the badge, which kept its count in a `useMemo` that never ran again. In the second, it adds a coupon and checks it in the running app: `cart.coupon` changed, and `cartTotal` went from 40 to 36. Neither answer is on the screen. Both are in the root.

## A setting the reload lost {#effect-reload}

<RecoilAgentReplay />

Dark mode works until the page reloads, and nothing on screen says where it went. The session can: the switch reached the atom, and after the reload the atom connects with its default and nothing follows it. An atom effect that restored the saved value would have set it a moment later, as a change of its own. It never does, because the effect saves under one key and loads another. Here it is two events. [Atom effects](/libraries/recoil/what-the-agent-reads#atom-effects).

## What the agent reads {#what-it-reads}

Every atom and every selector is a label of its own, under its key. One click on *Add a fuel cell* is two events, as `npx rocket-state mcp` returned them:

<HubResult tool="wait_for_event" call='since: "…", detail: "changes"' open="events.1" result='{"events":[{"id":37025823126004,"msSinceSessionStart":42,"type":"recoil/cart","changes":[{"path":"cart.items[0]","after":"fuel-cell"}]},{"id":37025823126005,"msSinceSessionStart":42,"type":"recoil/cartTotal","changes":[{"path":"cartTotal","before":0,"after":40}]}],"cursor":"37025823127-37025823126005","timedOut":false}'>
<template #id>The server's number for the event. The atom's change is the one before it.</template>
<template #type>The library and the key: <code>cartTotal</code> is a selector, reported after the render that computed it.</template>
<template #changes>Every path that changed, with its value before and after. A side that is missing did not exist.</template>
</HubResult>

The same server reads every other library and Rocket State's own pods, with the same eight tools. What the agent can read of a `<RecoilRoot>`:

<Cards>
<Card title="Atoms, changes and effects" href="/libraries/recoil/what-the-agent-reads">Each atom under its key, every change a transaction made, an atom that is loading, and what an atom effect set.</Card>
<Card title="Selectors, read without running them" href="/libraries/recoil/selectors">Each selector a component reads, by the value Recoil computed for the render, and when its label ends.</Card>
<Card title="Labels, families and roots" href="/libraries/recoil/labels">Readable labels for a family's members, and two roots told apart.</Card>
<Card title="A second root, found step by step" href="/libraries/recoil/worked-session">A whole session: an agent finds the drawer that wrote to a root of its own.</Card>
</Cards>

## Three steps {#three-steps}

**1. The root gets the reporter**, inside it, in development:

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

**2. The app turns the session on**, in development:

```ts
import { rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}
```

**3. The agent gets the server.** It ships in the package; your agent's client starts it:

```bash
claude mcp add rocket-state -- npx rocket-state mcp
```

Then ask the agent about your app. Cursor, Codex and every other MCP client connect the same way: [Connect your RecoilRoot](/libraries/recoil/setup#agent).

## Recoil today {#recoil-today}

Recoil's repository was [archived by its owner on 1 January 2025](https://github.com/facebookexperimental/Recoil), with 0.7.7 its last release, and Recoil renders on React up to 18. Many apps run it, and will for a while: the adapter is tested on every release Recoil published from 0.0.11, and needs nothing from you when you upgrade within them. When your team wants React 19, [What the engine adds](/libraries/recoil/engine) is where the way starts.

<p class="next">Next <a href="/libraries/recoil/setup">Connect your RecoilRoot</a></p>
