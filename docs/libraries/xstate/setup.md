---
title: Connect your XState actors
description: Hand an XState actor xstateInspector() as its inspect option, or report an actor you already have with reportXStateActor(), in plain TypeScript or with @xstate/react, turn the session on, and try it on a live machine in the page.
---

# Connect your actors

<p class="lede">One option on the actor and one line in your app's entry, both in development only. Below, the real XState runs in this page with the real inspector: press its buttons, watch the machine move, and read what your agent would.</p>

<XStateLiveStage />

The machine on the stage, as the stage runs it. The buttons send it events; the charge is a promise it invokes, and a card ending in 0002 makes it fail:

```ts
import { assign, createActor, fromPromise, setup } from 'xstate';
import { xstateInspector } from 'rocket-state/adapters/xstate';

interface ChargeInput {
  card: string;
  paymentToken: string;
  amount: number;
}

export const checkoutMachine = setup({
  types: {} as {
    context: {
      items: string[];
      total: number;
      card: string | null;
      paymentToken: string | null;
      receipt: string | null;
    };
    events:
      | { type: 'ADD'; item: string; price: number }
      | { type: 'CLEAR' }
      | { type: 'CHECKOUT'; card: string; paymentToken: string }
      | { type: 'CANCEL' };
  },
  actors: {
    charge: fromPromise(async ({ input }: { input: ChargeInput }) => {
      // (Slow enough to watch the payment under way)
      await new Promise((resolve) => setTimeout(resolve, 1200));
      if (input.card.endsWith('0002')) {
        throw new Error('card declined');
      }
      return { receipt: `rc_${input.amount}` };
    }),
  },
  guards: {
    hasItems: ({ context }) => context.items.length > 0,
  },
}).createMachine({
  id: 'checkout',
  context: { items: [], total: 0, card: null, paymentToken: null, receipt: null },
  initial: 'cart',
  states: {
    cart: {
      on: {
        ADD: {
          actions: assign({
            items: ({ context, event }) => [...context.items, event.item],
            total: ({ context, event }) => context.total + event.price,
          }),
        },
        CLEAR: { actions: assign({ items: [], total: 0 }) },
        CHECKOUT: {
          guard: 'hasItems',
          target: 'payment',
          actions: assign({
            card: ({ event }) => event.card,
            paymentToken: ({ event }) => event.paymentToken,
          }),
        },
      },
    },
    payment: {
      tags: ['busy'],
      invoke: {
        id: 'charge',
        src: 'charge',
        input: ({ context }) => ({
          card: context.card ?? '',
          paymentToken: context.paymentToken ?? '',
          amount: context.total,
        }),
        onDone: {
          target: 'paid',
          actions: assign({ receipt: ({ event }) => event.output.receipt }),
        },
        onError: 'declined',
      },
      on: { CANCEL: 'cart' },
    },
    declined: {
      after: { 3000: 'cart' },
    },
    paid: { type: 'final' },
  },
});

export const checkout = createActor(checkoutMachine, {
  id: 'checkout',
  inspect: xstateInspector({ identify: 'Checkout' }),
}).start();
```

What to look for on the stage:

- **The first event carries the whole actor**: its state, status, the events it handles, and its context. The actor is shown from its first event on.
- **Check out on an empty cart** changes nothing, and the drawing says why: `Checkout.handles` lists `CHECKOUT`, so the guard `hasItems` refused it. **Cancel** in the cart changes nothing too, and is not in `handles`: no state there handles it.
- **Check out with an item** is three events: the charge starting (`xstate.init`, sent by `checkout`, with its input), `CHECKOUT` taking `cart` to `payment`, and a moment later `xstate.done.actor.charge`, sent by `charge`.
- **The card ending in 0002** ends in `xstate.error.actor.charge` with the error, then `declined`, and three seconds later `xstate.after.3000.checkout.declined`: a delayed event, sent by the actor itself.
- **The payment token never leaves the page**: open *What the app sent* on the `CHECKOUT` event. `paymentToken` is written `{ "__type": "Redacted" }`, in the event, in the context and in the charge's input.
- **Once paid**, the actor is `done`. Press anything: the event is reported with `notProcessed: "checkout is done"`.

## The inspector {#xstateinspector}

`xstateInspector()` makes an inspection observer, the kind XState's own `inspect` option takes. Give it a label, and hand it to `createActor()`. It sees the actor from its first event on, and every actor of its system after: the machines it invokes or spawns, their promises and callbacks.

```ts
import { createActor, createMachine } from 'xstate';
import { xstateInspector } from 'rocket-state/adapters/xstate';

const toggleMachine = createMachine({
  id: 'toggle',
  initial: 'off',
  states: { off: { on: { TOGGLE: 'on' } }, on: { on: { TOGGLE: 'off' } } },
});

export const toggle = createActor(toggleMachine, {
  inspect: xstateInspector({ identify: 'Toggle' }),
}).start();
```

- **One inspector, one actor.** Handed to a second actor, it follows the root it last saw process an event, and leaves out the events of the other's system: make one for each.
- **The `id` option names the actor** in what the agent reads: the origin of an event it sends itself (a delayed one, a raised one) and of what it sends its children, and the `notProcessed` of an event sent after it stopped. Without one, XState calls the root `x:0`.
- **`stopReporting()`** ends the label. XState keeps an observer for the life of the actor; what this one is told after is not read. [Actors, labels and React](/libraries/xstate/actors#ending).

## An actor you already have {#reportxstateactor}

An actor made before you could hand it an option (one a library made, or one your code has already started) is reported with `reportXStateActor()`. It attaches an inspection observer to the actor's system as it is called, and returns the function that ends the report:

```ts
import { createActor, createMachine } from 'xstate';
import { reportXStateActor } from 'rocket-state/adapters/xstate';

const toggleMachine = createMachine({
  id: 'toggle',
  initial: 'off',
  states: { off: { on: { TOGGLE: 'on' } }, on: { on: { TOGGLE: 'off' } } },
});

export const toggle = createActor(toggleMachine).start();

export const stopReporting = reportXStateActor(toggle, { identify: 'Toggle' });
```

- **Hand it the root**, the actor `createActor()` made. Its children are shown inside it, under its one label.
- **It sees what happens from the call on.** What the actor and its children hold then is read once, as a session first reads it; a system announces none of the actors it already has.
- **The same report as the inspector**, with the same options. What differs is only when each starts to see the actor.

## In React {#react}

With `@xstate/react`, hand the inspector to the hook that makes the actor. Make it **once, outside the component**: an inspector made at every render would be a new report each time.

```tsx
import React from 'react';
import { useActorRef, useSelector } from '@xstate/react';
import { createMachine } from 'xstate';
import { xstateInspector } from 'rocket-state/adapters/xstate';

const toggleMachine = createMachine({
  id: 'toggle',
  initial: 'off',
  states: { off: { on: { TOGGLE: 'on' } }, on: { on: { TOGGLE: 'off' } } },
});

const inspect = xstateInspector({ identify: 'Toggle' });

export function Toggle() {
  const toggleRef = useActorRef(toggleMachine, { inspect });
  // The button renders again when this changes, and at no other change
  const isOn = useSelector(toggleRef, (snapshot) => snapshot.matches('on'));
  return <button onClick={() => toggleRef.send({ type: 'TOGGLE' })}>{isOn ? 'On' : 'Off'}</button>;
}
```

`useMachine(toggleMachine, { inspect })` takes it the same way, and so does the provider of `createActorContext()`:

```tsx
import React from 'react';
import { createActorContext } from '@xstate/react';
import { createMachine } from 'xstate';
import { xstateInspector } from 'rocket-state/adapters/xstate';

const toggleMachine = createMachine({
  id: 'toggle',
  initial: 'off',
  states: { off: { on: { TOGGLE: 'on' } }, on: { on: { TOGGLE: 'off' } } },
});

export const ToggleContext = createActorContext(toggleMachine);

const inspect = xstateInspector({ identify: 'Toggle' });

export function ToggleProvider({ children }: { children: React.ReactNode }) {
  return <ToggleContext.Provider options={{ inspect }}>{children}</ToggleContext.Provider>;
}
```

**With an effect** instead, `reportXStateActor()` returns its own cleanup, so the report ends as the component unmounts:

```tsx
import React, { useEffect } from 'react';
import { useActorRef, useSelector } from '@xstate/react';
import { createMachine } from 'xstate';
import { reportXStateActor } from 'rocket-state/adapters/xstate';

const toggleMachine = createMachine({
  id: 'toggle',
  initial: 'off',
  states: { off: { on: { TOGGLE: 'on' } }, on: { on: { TOGGLE: 'off' } } },
});

export function Toggle() {
  const toggleRef = useActorRef(toggleMachine);
  useEffect(() => reportXStateActor(toggleRef, { identify: 'Toggle' }), [toggleRef]);
  const isOn = useSelector(toggleRef, (snapshot) => snapshot.matches('on'));
  return <button onClick={() => toggleRef.send({ type: 'TOGGLE' })}>{isOn ? 'On' : 'Off'}</button>;
}
```

What React's StrictMode does to each of the two, and which one to pick for a component that mounts many times: [Actors, labels and React](/libraries/xstate/actors#use-machine).

## Turn the session on {#session}

The session is what your actors report to. Turn it on once, in your app's entry, in development:

```ts
import { rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}
```

- **Before or after the actor**, in any order. An actor connected before the session starts is told to it, as it is then, the moment it starts.
- **`name`** is what the agent's `status` shows for the app. `port`, `host`, `lru`, `only`, `except` and `redact` are the session's other options: [Turn a session on](/agent/session#mcp-option).
- **Until it is on, nothing is read.** XState calls the inspector for every event, and it returns at once.

**An app that has Rocket State's pods as well** turns the session on with the DevTools bridge it already uses, and leaves `rocketStateMcp` out. The actors report into that session, beside the pods:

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

Cursor, Codex and any other MCP client take the same command: [Run the server, connect your agent](/agent/connect#clients). Then run your app and ask, in your own words: "Check out with the card ending in 0002 and tell me what the machine did." The agent calls `status`, acts in the app, and calls `wait_for_event`. How it reads the answer: [Every event, and who sent it](/libraries/xstate/events).

## A store of XState Store {#store}

`@xstate/store` has its own call, `reportXStateStore()`, for a store or an atom. It returns the function that ends the report:

```ts
import { createStore } from '@xstate/store';
import { reportXStateStore } from 'rocket-state/adapters/xstate';

export const cart = createStore({
  context: { items: [] as string[] },
  on: { add: (context, event: { item: string }) => ({ items: [...context.items, event.item] }) },
});

reportXStateStore(cart, { identify: 'Cart' });
```

Every event the store is sent, an atom's value, `persist` and the other extensions: [Stores and atoms of XState Store](/libraries/xstate/store).

## Where the actor is made {#where}

| The actor is made | What to do |
| :-- | :-- |
| Once, in a module | `inspect: xstateInspector({ identify })` in `createActor()`, as above |
| By `useActorRef()`, `useMachine()` or `createActorContext()` | The same option, with an inspector made once outside the component |
| In a component, and the effect is where you want its life to end | `reportXStateActor()` in an effect, which returns its cleanup |
| By a library, or before your code could add an option | `reportXStateActor()` with the actor |
| Per request on a server, or per test | `reportXStateActor()`, and the function it returns when the actor is thrown away. With no session on, nothing of the actor is read |

## Out of your production build {#production}

Put the inspector behind the same check as the session. A production build then carries nothing of Rocket State: the bundler drops the inspector, the session and the sender with the code that cannot run.

```ts
import { createActor, createMachine } from 'xstate';
import { xstateInspector } from 'rocket-state/adapters/xstate';

const toggleMachine = createMachine({
  id: 'toggle',
  initial: 'off',
  states: { off: { on: { TOGGLE: 'on' } }, on: { on: { TOGGLE: 'off' } } },
});

export const toggle = createActor(toggleMachine, {
  inspect:
    process.env.NODE_ENV !== 'production' ? xstateInspector({ identify: 'Toggle' }) : undefined,
}).start();
```

Vite and React Native write the check as they do for every library: [Out of your production build](/agent/production). What the inspector costs while it is there: [What never leaves, and what it costs](/libraries/xstate/privacy-and-cost#cost).

<p class="next">Next <a href="/libraries/xstate/snapshots">The actor, as plain data</a></p>
