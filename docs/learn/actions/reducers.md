---
title: Redux-style reducers
description: Change state only through dispatched actions and a pure reducer, while readers still update one leaf at a time.
---

# Redux-style reducers

<p class="lede">Keep the Redux model, actions and a pure reducer, with field-level updates underneath. Every dispatch updates only the fields the reducer really changed, so only their readers react.</p>

```ts
import { reducerPod } from 'rocket-state/reducer';

type CounterAction = { type: 'increment' } | { type: 'decrement' } | { type: 'set'; payload: number };

function counterReducer(state: { count: number }, action: CounterAction): { count: number } {
  switch (action.type) {
    case 'increment':
      return { count: state.count + 1 };
    case 'decrement':
      return { count: state.count - 1 };
    case 'set':
      return { count: action.payload };
    default:
      return state;
  }
}

export const counter$ = reducerPod(counterReducer, { count: 0 }, { identify: 'Counter' });

counter$.dispatch((type) => ({ type: type.increment }));
counter$.count.get(); // 1
```

It suits state with strict transition rules (checkout flows, editors, game state) and teams that want every change to be a named action. A reducer you already have moves over as it is: [Coming from Redux Toolkit](/from/redux-toolkit) shows a slice reducer running in a reducer pod.

`dispatch` takes a function, `(type) => action`, for one reason: `type.` completes to every action of this pod and the action you return is checked field by field, with no action-type constants or action creators to write and import.

<LiveStage chapter="actions" />

## `reducerPod()` {#reducerpod}

```ts
reducerPod(reducer, initialState)
reducerPod(reducer, initialState, { identify, devtools, middleware })
```

A **pod** is a reactive value. `reducerPod()` from `rocket-state/reducer` returns a `ReducerPod<State, Action>`: a read-only pod plus `.dispatch()`. The reducer is `(state, action) => state`, as in Redux; [the reference](/reference/reducer) has the full signature.

### A read-only pod plus `dispatch`

It reads like any read-only pod: `.get()`, `.peek()`, `.onChange()`, `.snapshot()`, and child pods such as `counter$.count`. It has **no** `set`, `reset`, `restore`, `hydrate` or `readonly`. They are missing at runtime, not only in the types, so the reducer is the only way in. Assigning a property throws.

Everything that reads pods accepts it:

```tsx
import React from 'react';
import { satellite } from 'rocket-state';
import { Satellite, usePodValue } from 'rocket-state/react';
import { counter$ } from './counter';

satellite(() => console.log('count is', counter$.count.get()));

export function Counter() {
  const count = usePodValue(counter$.count);
  return (
    <button onClick={() => counter$.dispatch((type) => ({ type: type.increment }))}>
      Clicked {count} times (<Satellite>{counter$.count}</Satellite>)
    </button>
  );
}
```

Computed pods, `liftoff()` and [`<Satellite.Each>`](/learn/react/lists#satellite-each) work too. A list inside a reducer pod hands its rows read-only item pods.

## `.dispatch()` {#dispatch}

```ts
counter$.dispatch((type) => action)
counter$.dispatch((type) => action, origin('Toolbar'))
```

`dispatch()` takes a function that builds the action. The function receives `type`, an object that holds every action type of this pod under its own name: `type.set` is the string `'set'`. Nothing is declared for it, and there are no action-type constants to import.

```ts
counter$.dispatch((type) => ({ type: type.increment }));
counter$.dispatch((type) => ({ type: type.set, payload: 10 }));
```

TypeScript takes the names from the `type` field of your action union, so `type.` autocompletes every action, and it checks the action you return:

| You write | TypeScript says |
| :-- | :-- |
| `(type) => ({ type: type.set })` | Error: `payload` is missing |
| `(type) => ({ type: type.set, payload: 'ten' })` | Error: `payload` is a `number` |
| `(type) => ({ type: type.increment, payload: 1 })` | Error: `increment` has no `payload` |
| `(type) => ({ type: type.reset })` | Error: there is no `reset` action |

- **A type that is not a valid name** is read with brackets: `type['todos/add']`.
- **An action you already hold**, one that arrived over a socket for example, is dispatched with a function that ignores `type`: `counter$.dispatch(() => action)`. The same works in a helper that is generic over the action type.
- **Literals need nothing extra.** `(type) => ({ type: type.setTheme, theme: 'dark' })` compiles as it stands when `theme` is `'light' | 'dark'`, and so does the type written as a string: `() => ({ type: 'increment' })`.
- **An object is not accepted.** `dispatch({ type: 'increment' })` is a compile error, and in plain JavaScript it throws [`Rocket State: dispatch() takes a function`](/learn/practice/errors#dispatch-function).
- **The reducer is unchanged.** It still receives the finished action and compares `action.type` with a string, which TypeScript checks against the same union.
- **`origin('Toolbar')`** as the second argument names the place the dispatch was made from, for Redux DevTools. See [`origin()`](/learn/practice/origin#origin).

Each dispatch calls your function once, runs the reducer with the current state and the action, writes the result, then calls the middleware.

### One launch per dispatch

The whole dispatch is one **launch**: a batch of updates whose reactions run once, when it completes. A satellite or component reading several leaves that one action changed reacts once. A reducer that returns the same state object notifies nobody. The function that builds the action runs inside that launch too, under the dispatch's `origin()`: a pod it writes (`pending$.set(true)`) reaches its readers together with the state the action makes, never before it. If it throws, nothing is dispatched, and what it wrote stays written, as in any launch.

### Structural leaf diffing

Reducers usually return freshly built objects (`{ ...state, count: state.count + 1 }`). Taken as is, that would give every branch a new reference and wake every reader. `reducerPod()` instead **diffs** the reducer's result against the current state: a part that is equal keeps the object the state already holds, and only the pods whose part changed are told:

```ts
import { reducerPod } from 'rocket-state/reducer';

type State = { user: { name: string; visits: number }; theme: string };
type Action = { type: 'visit' };

const app$ = reducerPod(
  (state: State, action: Action): State => ({
    user: { ...state.user, visits: state.user.visits + 1 },
    theme: state.theme,
  }),
  { user: { name: 'Ada', visits: 0 }, theme: 'dark' },
);

const userBefore = app$.user.peek();
app$.dispatch((type) => ({ type: type.visit }));

// Readers of app$.user.name and app$.theme are not notified:
// their values are Object.is-equal to the previous ones.
app$.user.name.peek(); // 'Ada'
app$.user.peek() === userBefore; // false: visits changed inside it
```

<LeafDiffDiagram />

The diff walks plain objects key by key and arrays index by index, comparing with `Object.is`:

| What the reducer returned for a part | What is stored |
| :-- | :-- |
| The object the state holds there (`Object.is`) | That object: nothing changes |
| An object the state holds somewhere else | That object, as it is |
| A new plain object or array, equal in every part to what the state holds there | The object the state holds: its pod is not told |
| Any other new plain object or array | A copy, with each part of it worked out the same way |
| A new `Map` or `Set` | A copy, which holds the stored records, so that `state.stock.get(state.selected)` finds it |
| An instance of a class that extends `Map` or `Set`, or a `Map` with fields of its own | The reducer's value, as it is, and every record in it as it is, wherever else the reducer put it, so that `state.stock.get(state.selected)` finds it there too |
| A plain object or array with a getter of its own | A copy like any other: the getter is read when the dispatch stores it, and the state holds what it gave. Nothing kept as it is (a `Map`, a class instance, what they hold) has a getter called |
| `Date`, class instances, functions | The reducer's value, as a whole (they are [stored whole](/learn/state/hold-a-value#atomic-values)) |

Parts are compared with what the state holds under the same key, also when keys were added or the list grew: the rows a longer list still has keep their objects, and their readers are not told.

One object of the result is one object of the state, and two objects are two. A record the reducer puts in two places (`{ featured: updated, inventory: [updated] }`) is shared in the state too, whatever those two places held before, and a record that contains itself still does. Two records the reducer keeps apart stay apart, also when both are equal to the one object two places held: the first keeps that object, the second is stored as a copy, so a `Map` keyed by both still has two entries. The same holds when the object is still inside a part the reducer returned as it is: a draft built equal to the record a list or a `Map` of the state still holds is a copy, and its readers are told, so editing the draft never edits the record. Plain objects and arrays are matched by place before anything inside a `Map` or `Set` is looked at, so the order of the fields changes nothing.

The reducer's own objects are never what the state holds, so what the reducer or a middleware does to them afterwards does not reach the state. The whole dispatch is one write: a pod is told only when its part of the state is another object than before, and a keyed list on screen moves its rows when the reducer reorders them. The state itself may be a function, and function values the reducer returns are stored as values, never called as updaters.

### Actions that wait {#async-actions}

A reducer is synchronous. Work that waits happens outside it, and reports what happened as actions: one when it starts, one when it ends.

```ts
import { reducerPod } from 'rocket-state/reducer';

interface Order {
  id: string;
  total: number;
}
type CheckoutState = { status: 'idle' | 'paying' | 'paid' | 'failed'; order: Order | null };
type CheckoutAction =
  | { type: 'payStarted' }
  | { type: 'paySucceeded'; order: Order }
  | { type: 'payFailed' };

declare function payForCart(): Promise<Order>;

const checkout$ = reducerPod(
  (state: CheckoutState, action: CheckoutAction): CheckoutState => {
    switch (action.type) {
      case 'payStarted':
        return { ...state, status: 'paying' };
      case 'paySucceeded':
        return { status: 'paid', order: action.order };
      case 'payFailed':
        return { ...state, status: 'failed' };
      default:
        return state;
    }
  },
  { status: 'idle', order: null },
  { identify: 'Checkout' },
);

export async function pay(): Promise<void> {
  checkout$.dispatch((type) => ({ type: type.payStarted }));
  try {
    const order = await payForCart();
    checkout$.dispatch((type) => ({ type: type.paySucceeded, order }));
  } catch {
    checkout$.dispatch((type) => ({ type: type.payFailed }));
  }
}
```

For a request whose answer is simply shown (loading, data, error), an [async pod](/learn/async/fetch-data#asyncpod) is all of that already.

## `useReducerPod()` {#usereducerpod}

```ts
useReducerPod(reducer, initialState)
useReducerPod(reducer, initialState, { middleware, identify, devtools })
```

`useReducerPod()` from `rocket-state/react` takes the same arguments and gives one reducer pod per mounted component.

```tsx
import React from 'react';
import { Satellite, useReducerPod } from 'rocket-state/react';

type StepAction = { type: 'next' } | { type: 'back' };

export function Wizard({ lastStep }: { lastStep: number }) {
  const wizard$ = useReducerPod(
    (state: { step: number }, action: StepAction) => {
      if (action.type === 'next') return { step: Math.min(state.step + 1, lastStep) };
      return { step: Math.max(state.step - 1, 0) };
    },
    { step: 0 },
  );

  return (
    <button onClick={() => wizard$.dispatch((type) => ({ type: type.next }))}>
      Step <Satellite>{() => wizard$.step.get() + 1}</Satellite>
    </button>
  );
}
```

| What | Behavior |
| :-- | :-- |
| The reducer that runs | The one from the **latest render React committed**. The reducer above always sees the `lastStep` that is on screen |
| The initial state | Read once, on the first render |
| The options (`middleware`, `identify`, `devtools`) | Read once, on the first render |
| A bare `restorePods()` | Leaves it alone. `restorePods({ only: [wizard$] })` resets it |

## `middleware` {#middleware}

```ts
type ReducerMiddleware<State, Action> = (action: Action, previousState: State, nextState: State) => void;
```

`middleware` is an array of observers called **in order** after the new state has been applied, with `(action, previousState, nextState)`. They run after the state is written. `previousState` is the pod's own value: do not change it. `nextState` is what the reducer returned, with every part the store kept as it was put back as the store's own object: a branch the reducer rebuilt equal is the same object in `previousState` and `nextState`, so comparing the two by reference tells you what really changed. A part the reducer made is the reducer's object, not the state's: a middleware may change it (to redact a log entry, say) and neither the state nor DevTools sees that. A result that keeps nothing of the state is handed on exactly as the reducer returned it, so a middleware that writes `nextState` into another pod writes the object that pod may already hold. Middleware sees every committed change, in order, and none that was not made: what a log, an audit trail or analytics needs. To change, delay or stop an action before it reaches the reducer, there is [a recipe](/recipes/structure#intercepting-middleware).

| A middleware | What happens |
| :-- | :-- |
| Throws | Every other middleware is still called, then the first error is thrown from `dispatch()`. The state is already written, and the dispatch is still reported to DevTools |
| Dispatches | That dispatch runs to its end, middleware included, before the next middleware of the first one is called. Put a logger first to see actions in the order they were dispatched |
| Returns a function | `dispatch()` throws [`Rocket State: middleware is called with (action, previousState, nextState)`](/learn/practice/errors#middleware-shape): that is a Redux middleware, which would do nothing here |

```ts
import { reducerPod } from 'rocket-state/reducer';

declare const analytics: { track(event: string, detail: string): void };

const logged$ = reducerPod(counterReducer, { count: 0 }, {
  middleware: [
    (action, previousState, nextState) => console.log(action.type, previousState.count, '->', nextState.count),
    (action) => analytics.track('counter', action.type),
  ],
});
```

With `identify`, each dispatch has a name your [coding agent](/agent/session#mcp-option) and [Redux DevTools](/learn/practice/devtools#identify) see: `reducerPod/Counter`, with the action as its payload and the next state under `Counter`. `devtools: false` keeps a labelled reducer pod quiet.

## Good to know

- Keep reducers pure and synchronous. Do async work outside and dispatch the result, or use [`asyncPod()`](/learn/async/fetch-data#asyncpod).
- **A reducer returns a new state; it does not change the one it was given.** `state.count += 1; return state;` returns the same object, so nothing is written and nobody is told, while the object the pod holds has been changed behind its back. Write `{ ...state, count: state.count + 1 }`, or wrap the reducer in Immer's `produce` (a Redux Toolkit slice reducer already is).
- **A reducer may not dispatch.** It throws [`Rocket State: a reducer may not dispatch`](/learn/practice/errors#reducer-dispatch). Dispatch the second action from middleware, or from the code that dispatched the first.
- Do not dispatch from inside a satellite that reads the state the action changes. That loops, and [the loop guard](/learn/state/react-to-changes#loop-guard) throws `Rocket State: a satellite keeps updating a pod it reads`.
- `restorePods()` returns a changed reducer pod to `initialState`, like any global pod. It can be listed in `restorePods({ only: [counter$] })` or `{ except: [counter$] }`. Resetting bypasses the reducer: no action is dispatched and middleware does not run.

**Recipes for reducer pods:** [a reducer pod that persists](/recipes/structure#persisted-reducer), [middleware that can change, delay or stop an action](/recipes/structure#intercepting-middleware), and [an app driven by a reducer](/recipes/apps#react-reducers).

<p class="next">Next <a href="/learn/practice/devtools">Debug with Redux DevTools</a></p>
