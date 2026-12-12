---
title: Your Legend-State observables, read by your coding agent
description: Report a Legend-State observable of version 1, 2 or 3 to the Rocket State MCP server, so a coding agent reads its value, every change with what it changed, where loaded data came from, and the sync state of a local-first app.
---

# Your Legend-State observables, read by your coding agent

<p class="lede">Keep Legend-State. Hand an observable to one function, and the coding agent driving your app reads it: the value under a label, every change with the paths it changed, whether loaded data came from the device or the server, and, for a synced observable, the sync state beside it, with the changes still waiting for the server. Versions 1, 2 and 3: every release from 1.2.0, and every pre-release of 3 from 3.0.0-alpha.35.</p>

<HubHero library="legend-state" lines="legend-state-2,legend-state-3" imports="reportLegendObservable" fact="Imports nothing of Legend-State" fact-text="It listens with onChange and reads with peek(). It never writes to an observable, and never throws into one." />

## An agent finds a Legend-State bug {#watch}

<div class="rs-visual vp-raw rs-bay">
<AgentScene library="legend-state" />
</div>

The badge says 0 after a click, and the screen cannot say why. The state can: the click reached the cart, `Cart.items[0]` is new, and the computed total changed with it. The state is right and the screen is not, so the fault is in the badge, which read the count with `.peek()` and never heard of the change. Then the agent builds a coupon form and checks in the running app that the total moved.

## What the agent reads {#what-it-reads}

A change is an event, `legend/<label>`, with every path it changed. A synced observable also reports its sync state, under a label of its own. This is what the agent read of a save the server refused, as `npx rocket-state mcp` returned it:

<HubResult tool="get_state" call='path: "Todos sync"' open="state" result='{"cursor":"16820175604-16820175603009","path":"Todos sync","state":{"isPersistLoaded":true,"isLoaded":true,"isPersistEnabled":true,"isSyncEnabled":true,"isGetting":false,"isSetting":true,"numPendingGets":0,"numPendingSets":1,"error":{"__type":"Error","value":"Error: 401 Unauthorized"},"pendingChanges":{"items/1":{"previous":null,"value":"Pack the antenna"}}}}'>
<template #isLoaded>The flags of <code>syncState(todos$)</code>, as Legend-State sets them. Each flip is an event.</template>
<template #isSetting>A save went out.</template>
<template #error>What the save threw: its name and message, never its stack.</template>
<template #pendingChanges>Legend-State's own list of the changes still queued for the server, by its path, each with the value before and after.</template>
</HubResult>

Legend-State keeps that list behind a function and fills it a moment after a change, telling nobody. The adapter looks at it after every change, so the agent sees what the screen never shows: a todo on the screen that the server does not have.

<LegendStateAgentReplay />

The same server reads every other library and Rocket State's own pods, with the same eight tools. What the agent can read of an observable:

<Cards>
<Card title="Changes, values and labels" href="/libraries/legend-state/what-the-agent-reads">Every change with what it changed, once per set or per batch, a computed by its value, and a child under a label of its own.</Card>
<Card title="Where a change came from" href="/libraries/legend-state/origins">Data loaded from the device marked persist, data from the server marked sync, and a change the app made marked by nothing.</Card>
<Card title="The sync state" href="/libraries/legend-state/sync-state">Whether it is loaded, a save in flight, the error it left, and the changes still queued for the server.</Card>
<Card title="Observables, labels and history" href="/libraries/legend-state/observables">Several observables, a label shown twice, an ending, and the history helpers of Legend-State.</Card>
</Cards>

## Three steps {#three-steps}

**1. Report the observable**, beside it, under a label:

```ts
import { observable } from '@legendapp/state';
import { reportLegendObservable } from 'rocket-state/adapters/legend-state';

export const cart$ = observable({ items: [] as string[], coupon: null as string | null });

reportLegendObservable(cart$, { identify: 'Cart' });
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

Then ask the agent about your app. Cursor, Codex and every other MCP client connect the same way: [Connect your observables](/libraries/legend-state/setup#agent).

<p class="next">Next <a href="/libraries/legend-state/setup">Connect your observables</a></p>
