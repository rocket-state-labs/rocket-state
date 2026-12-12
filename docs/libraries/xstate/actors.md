---
title: XState actors, labels and React
description: How the MCP server shows several XState actors, an actor that @xstate/react or StrictMode stops and starts again, an actor that stopped or finished, a session that starts later, and a report that ends.
---

# Actors, labels and React

<p class="lede">A label is the name the agent asks for, and it always shows one actor: the one your app is using. Several actors each get one; an actor React stops and starts again keeps its label; an actor that stops keeps its last snapshot on show; a report that ends says so.</p>

## The label {#label}

`identify` is the actor's name in the session: in every event's type (`xstate/Checkout`), in every path (`Checkout.context.items[0]`), and in what `only` and `except` match. One label holds a whole system, the root and every child. `status` lists it with its source:

```json
{ "label": "Checkout", "source": "xstate", "events": 3, "msSinceLastChange": 75 }
```

A store of XState Store has the source `xstateStore`. Pick the name you would say out loud, and give each root its own.

## Several actors {#several}

Give each root actor an inspector or a report of its own, under a label of its own. They all report to the one session, beside the stores of any other library and Rocket State's pods, and the agent reads each by its label.

The server keeps one value per label. When two actors report under one label, the label shows the one **connected or changed last**, and the other goes quiet until it changes, which takes the label back. In development, the first time a label is taken this way while a session is on, the console says so:

```text
Rocket State: two stores are reported as "Checkout" (xstate, then xstate); the server shows the one
that changed last. Give each its own label, or stop reporting the one not in use. (Under React's
StrictMode, a store made in a useState initializer is made twice.)
```

Once per label, for the first three labels of a program, then once that more are not listed. With no session on it says nothing; if two stores still share the label when a session starts, it says so then.

**A component that mounts many times** (a row of a list, a card per item) makes an actor per instance. Report each under a label of its own, from an effect:

```tsx
import React, { useEffect } from 'react';
import { useActorRef, useSelector } from '@xstate/react';
import { createMachine } from 'xstate';
import { reportXStateActor } from 'rocket-state/adapters/xstate';

const rowMachine = createMachine({
  id: 'row',
  initial: 'closed',
  states: { closed: { on: { OPEN: 'open' } }, open: { on: { CLOSE: 'closed' } } },
});

export function Row({ id }: { id: string }) {
  const rowRef = useActorRef(rowMachine);
  useEffect(() => reportXStateActor(rowRef, { identify: `Row ${id}` }), [rowRef, id]);
  const isOpen = useSelector(rowRef, (snapshot) => snapshot.matches('open'));
  return <button onClick={() => rowRef.send({ type: isOpen ? 'CLOSE' : 'OPEN' })}>{id}</button>;
}
```

An inspector made once outside the component, shared by every instance, would follow whichever actor last processed an event: [it reports one actor](/libraries/xstate/setup#xstateinspector).

## `useMachine()` and `useActorRef()` {#use-machine}

`@xstate/react` makes the actor as the component mounts and stops it as it unmounts. React's StrictMode, in development and from React 18, mounts every component twice: the hook stops the actor and starts the very same one again. Both are events of the actor, and the agent reads them as they happened.

**With the inspector** as the hook's `inspect` option, the report lives as long as the inspector, so the stop and the new start are two events of one label:

```tsx
import React from 'react';
import { useMachine } from '@xstate/react';
import { assign, createMachine } from 'xstate';
import { xstateInspector } from 'rocket-state/adapters/xstate';

const toggleMachine = createMachine({
  id: 'toggle',
  initial: 'off',
  context: { flips: 0 },
  states: {
    off: { on: { TOGGLE: { target: 'on', actions: assign({ flips: ({ context }) => context.flips + 1 }) } } },
    on: { on: { TOGGLE: { target: 'off', actions: assign({ flips: ({ context }) => context.flips + 1 }) } } },
  },
});

const inspect = xstateInspector({ identify: 'Toggle' });

export function Toggle() {
  const [snapshot, send] = useMachine(toggleMachine, { inspect });
  return <button onClick={() => send({ type: 'TOGGLE' })}>{snapshot.matches('on') ? 'On' : 'Off'}</button>;
}
```

<HubRows tool="list_events" call='since: "0-0"' caption="Under StrictMode: mounted, stopped, started again, then one click.">
<HubRow type="xstate/Toggle" changes="Toggle" />
<HubRow type="xstate/Toggle" action="xstate.stop" changes="Toggle.status" />
<HubRow type="xstate/Toggle" action="xstate.init" changes="Toggle.status" />
<HubRow type="xstate/Toggle" action="TOGGLE" changes="Toggle.value, Toggle.context.flips" />
</HubRows>

### With an effect {#use-actor-ref}

**With `reportXStateActor()` in an effect**, the report lives as long as the effect. StrictMode runs the effect, its cleanup and the effect again, so the label is connected, ends, and is connected again; at unmount, the actor stops and the label ends:

```tsx
import React, { useEffect } from 'react';
import { useActorRef, useSelector } from '@xstate/react';
import { assign, createMachine } from 'xstate';
import { reportXStateActor } from 'rocket-state/adapters/xstate';

const toggleMachine = createMachine({
  id: 'toggle',
  initial: 'off',
  context: { flips: 0 },
  states: {
    off: { on: { TOGGLE: { target: 'on', actions: assign({ flips: ({ context }) => context.flips + 1 }) } } },
    on: { on: { TOGGLE: { target: 'off', actions: assign({ flips: ({ context }) => context.flips + 1 }) } } },
  },
});

export function Toggle() {
  const toggleRef = useActorRef(toggleMachine);
  useEffect(() => reportXStateActor(toggleRef, { identify: 'Toggle' }), [toggleRef]);
  const isOn = useSelector(toggleRef, (snapshot) => snapshot.matches('on'));
  return <button onClick={() => toggleRef.send({ type: 'TOGGLE' })}>{isOn ? 'On' : 'Off'}</button>;
}
```

<HubRows tool="list_events" call='since: "0-0", detail: "changes"' caption="Under StrictMode: mounted twice, one click, then unmounted.">
<HubRow type="xstate/Toggle" changes='Toggle → { value: "off", status: "active", handles: ["TOGGLE"], context: { flips: 0 } }' />
<HubRow type="xstate/Toggle" action="xstate.stop" changes='Toggle.status "active" → "stopped"' />
<HubRow type="xstate/Toggle" flag="ended" />
<HubRow type="xstate/Toggle" changes='Toggle → { value: "off", status: "active", handles: ["TOGGLE"], context: { flips: 0 } }' />
<HubRow type="xstate/Toggle" action="TOGGLE" changes='Toggle.value "off" → "on", Toggle.context.flips 0 → 1' />
<HubRow type="xstate/Toggle" action="xstate.stop" changes='Toggle.status "active" → "stopped"' />
<HubRow type="xstate/Toggle" flag="ended" />
</HubRows>

| | Inspector as `inspect` | `reportXStateActor()` in an effect |
| :-- | :-- | :-- |
| Sees the actor from | Its first event | The effect, after the first render |
| Under StrictMode | `xstate.stop`, then `xstate.init`, one label all along | The label ends, and is connected again |
| At unmount | The actor's `xstate.stop`; the label stays, with the last snapshot | `xstate.stop`, then the label ends |
| For a component that mounts many times | One inspector each, made outside: so a fixed set | A label per instance, from props |

## How long a report lives {#lifetime}

**The report does not end when the actor stops, or is done.** The last snapshot is worth showing (the agent reads that the checkout is `done`, or which state it stopped in), and `@xstate/react` may start the same actor again. An event sent to it after it stopped is still reported, with `notProcessed`: [An event the actor did not process](/libraries/xstate/events#not-processed).

**A session that starts later** is told at once what every connected actor holds then, children included: an actor connected before the session, or one that ran while no session was on. Its events from then on follow. While no session is on, the inspector is called by XState for every event and returns at once: nothing is read.

**An actor connected late**, with `reportXStateActor()`, is read once as it is connected (or as a session first reads it): its state and every child it has then. What happened before is not replayed; a system announces none of the actors it already has.

## Ending a report {#ending}

The function `reportXStateActor()` and `reportXStateStore()` return ends the report; for an inspector, `stopReporting()`. While a session is on, the agent is told the label ended:

<HubRows tool="list_events" call='since: "…"'>
<HubRow type="xstate/Wizard" flag="ended" />
</HubRows>

`get_state` no longer shows the label, and answers a path of it with `ended` rather than "nothing at"; `status` says when:

<HubResult tool="get_state" call='path: "Wizard"' result='{"cursor":"32368354389-32368354388004","path":"Wizard","ended":"\"Wizard\" ended at event 32368354388004: its report was stopped (a store disconnected, a component unmounted), so it holds no state now. A new report under that label brings it back."}'>
<template #ended>Since which event, and why there is nothing under the label.</template>
</HubResult>

- **The actor goes on working**: the report only stops reading it. XState keeps an inspector handed to `createActor()` for the actor's life, and what it is told after `stopReporting()` is not read. An observer `reportXStateActor()` attached is removed from the system (on XState 5.14.0 and later; before, it stays, doing nothing).
- **Calling it twice** is the same as once.
- **When to call it**: when an actor is thrown away while the program goes on (one made per request on a server, or per test), so that the agent is not shown an actor nobody uses. An actor made by a component is ended by its effect's cleanup.

<p class="next">Next <a href="/libraries/xstate/options">Choose what is reported</a></p>
