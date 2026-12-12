---
title: Errors and what they mean
description: Every error Rocket State throws, word for word, with when it happens, a minimal example and the fix.
---

# Errors and what they mean

<p class="lede">Paste the message you saw into the search box, or find it below. Each error has what causes it, the smallest code that throws it, and the fix.</p>

Every error Rocket State throws starts with `Rocket State:`. There are seventeen, and one more that is
never thrown but stored. Three failures that are not Rocket State messages come up often enough to
have their own sections after them. An error thrown by **your** code (a satellite, a reducer, a
fetcher) is never swallowed: [where each one surfaces](#your-code) is the last section.

| Message | Thrown by |
| :-- | :-- |
| `Rocket State: a satellite keeps updating a pod it reads` | The write that started a reaction loop |
| `Rocket State: atomic values have no child pods` | A write to a key inside a `Date`, a class instance, or a `Map` or `Set` before the switch |
| `Rocket State: this pod is read-only` | Assigning a property on a pod that has no `.set()`: a computed pod, a reducer pod, a read-only view |
| `Rocket State: use .set() to change a pod` | Assigning a property on a pod you can write to |
| `Rocket State: call onCancel() in a fetcher, before its first await` | `onCancel()` called anywhere else |
| `Rocket State: onCancel() takes a function` | `onCancel()` given anything but a function |
| `Rocket State: dispatch() takes a function: dispatch((type) => ({ type: type.NAME }))` | `dispatch()` given anything but a function |
| `Rocket State: a reducer may not dispatch` | `dispatch()` called while that pod's reducer is running |
| `Rocket State: middleware is called with (action, previousState, nextState)` | A dispatch, when a middleware returned a function |
| `Rocket State: mcp takes "only" or "except", not both` | `rocketStateReduxDevTools.enable({ mcp })` given both lists |
| `Rocket State: restorePods() takes pods` | `restorePods({ only })` or `{ except }` given something that is not a pod |
| `Rocket State: persist takes persist('key')` | `pod()` or `usePod()` given a key or an object as the `persist` option |
| `Rocket State: persist() and pod() come from two copies of rocket-state` | `pod()` or `usePod()` given what `persist()` of another copy of the library returned |
| `Rocket State: call enableMapsAndSets() to use a Map or a Set as a pod` | `map$.get(key)`, `map$.set(key, value)` or `<Satellite.Each>` over a `Map` or a `Set`, before the switch |
| `Rocket State: import enableMapsAndSets from 'rocket-state/collections/react' to list a Map or a Set` | `<Satellite.Each>` over a `Map` or a `Set` when the switch came from `rocket-state/collections` |
| `Rocket State: a Set has no entries: use add(item) and delete(item)` | `set(item, value)` on the pod of a `Set` |
| `Rocket State: an instance of a subclass of Map or Set is one value: read it with get() and replace it with set(value)` | The members of a `Map` or a `Set` used on an instance of a class that extends one |
| `Rocket State: the request was rejected without a reason` | Nothing: it is the `error` of an async pod whose fetcher rejected with `undefined` |

## Rocket State: a satellite keeps updating a pod it reads {#satellite-loop}

**When:** a satellite (a function that re-runs when the pods it read change) writes a pod it also
reads with `.get()`. The write wakes the satellite, the satellite writes again, and so on. When one
satellite has run a hundred times for a single write, Rocket State stops and throws instead of
hanging. The error is thrown from the write that started the loop, which is `satellite()` itself
when it happens on the first run.

```ts
import { pod, satellite } from 'rocket-state';

const tags$ = pod(['b', 'a']);

satellite(() => {
  tags$.set([...tags$.get()].sort()); // a new array every time: the satellite wakes itself
});
// Error: Rocket State: a satellite keeps updating a pod it reads
```

<LoopGuardDiagram />

**Fix:** derive the value instead of writing it back, or read the input with `.peek()` so the
satellite does not depend on it.

```ts
const tags$ = pod(['b', 'a']);
const sortedTags$ = pod(() => [...tags$.get()].sort()); // a computed pod: no write, no loop
```

The same applies to `useSatellite()`, to `.onChange()` listeners, and to a satellite that dispatches
to a reducer pod whose state it reads. See [the loop guard](/learn/state/react-to-changes#loop-guard).

## Rocket State: atomic values have no child pods {#atomic-values}

**When:** you write a key inside a value that a pod stores whole: a `Date`, `Map`, `Set`, `RegExp`,
`Error`, `Promise`, or an instance of your own class. Only plain objects and arrays have child pods.
TypeScript cannot tell a class instance from a plain object, so this compiles:

```ts
import { pod } from 'rocket-state';

class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}

const shape$ = pod({ origin: new Point(0, 0) });

shape$.origin.x.set(9);
// Error: Rocket State: atomic values have no child pods
```

A refused write changes nothing: `shape$.origin.get()` is still the same `Point`,
`shape$.origin.x.peek()` is still `undefined`, and nothing that reads them is woken.

**Fix:** replace the whole value with `.set()`, or store plain data when you want a pod per field.

```ts
shape$.origin.set(new Point(9, 0)); // replace the instance

const plainShape$ = pod({ origin: { x: 0, y: 0 } });
plainShape$.origin.x.set(9); // plain objects have child pods
```

For a `Map` or `Set`, switch on [`enableMapsAndSets()`](/learn/state/maps-and-sets#enablemapsandsets)
and write it with its own calls, `tags$.add('new')`; without the switch, build a new one:
`tags$.set((previous) => new Set(previous).add('new'))`. See
[values a pod stores whole](/learn/state/hold-a-value#atomic-values).

## Rocket State: this pod is read-only {#computed-read-only}

**When:** you assign a property on a pod that cannot be written to: a computed pod, a reducer pod,
a `.readonly()` view, or one of an async pod's pods. This happens in plain JavaScript, or in
TypeScript behind a cast.

```js
import { pod } from 'rocket-state';

const price$ = pod(10);
const summary$ = pod(() => ({ total: price$.get() * 2 }));

summary$.total = 50;
// Error: Rocket State: this pod is read-only
```

These pods have no write methods at all. `summary$.set`, `.restore`, `.reset` and `.hydrate` are
`undefined` on them, in the types and at run time, so calling one is a
`TypeError: summary$.set is not a function`. `.push` and `.remove` are no methods of theirs either:
`undefined` on a list of a read-only view, a reducer pod or an async pod, and ordinary keys on a
computed pod, where calling one is the same `TypeError`. You also meet that when you meant to store a function:
`pod(() => save())` does not hold the function, it creates a computed pod whose value is the
function's result.

**Fix:** write what the pod comes from. For a computed pod that is its source pods
(`price$.set(12)`); for a reducer pod, `dispatch()`; for a read-only view, the pod it is a view of.
To store a function as a value, keep it inside an object:
`pod<{ onSave: (() => void) | null }>({ onSave: null })`. See
[derive state](/learn/state/derive#computed).

## Rocket State: use .set() to change a pod {#use-set}

**When:** you assign a property on a pod, as you would on a plain object. A pod's keys are child
pods, not values, so assignment is refused. This happens in plain JavaScript, or in TypeScript
behind a cast (the types mark every child as `readonly`).

```js
import { pod } from 'rocket-state';

const settings$ = pod({ theme: 'dark' });

settings$.theme = 'light';
// Error: Rocket State: use .set() to change a pod
```

A pod that has no `.set()` says [it is read-only](#computed-read-only) instead.

**Fix:** call `.set()` on the child pod, or set the parent with a new object.

```js
settings$.theme.set('light');
settings$.set((previous) => ({ ...previous, theme: 'light' }));
```

## Rocket State: call onCancel() in a fetcher, before its first await {#oncancel-placement}

**When:** `onCancel()` is called anywhere except during the synchronous start of an async pod's
fetcher: at module level, in an event handler, in a `setTimeout` or `.then()` callback, or after the
fetcher's first `await`. Rocket State knows which request is asking only while the fetcher's first
synchronous part runs.

```ts
import { asyncPod, onCancel } from 'rocket-state/async';

declare function getToken(): Promise<string>;

const user$ = asyncPod(async (id: string) => {
  const token = await getToken();
  const controller = new AbortController();
  onCancel(() => controller.abort()); // too late: the fetcher already awaited
  const response = await fetch(`/api/users/${id}`, {
    headers: { authorization: token },
    signal: controller.signal,
  });
  return response.json();
});
```

Inside an `async` fetcher, the throw becomes the request's rejection: the error lands in
`user$.error`, and the request never fetches. Called outside any fetcher, `onCancel()` throws where it
is called.

**Fix:** create the controller and register it first, then await.

```ts
const user$ = asyncPod(async (id: string) => {
  const controller = new AbortController();
  onCancel(() => controller.abort()); // before the first await
  const token = await getToken();
  const response = await fetch(`/api/users/${id}`, {
    headers: { authorization: token },
    signal: controller.signal,
  });
  return response.json();
});
```

See [`onCancel()`](/learn/async/fetch-data#oncancel).

## Rocket State: onCancel() takes a function {#oncancel-function}

**When:** `onCancel()` is given `undefined`, a promise, an `AbortController`, or anything else that
is not a function. It is a `TypeError`, thrown where `onCancel()` is called and not later, when the
request is cancelled.

```js
const controller = new AbortController();
onCancel(controller.abort()); // called now; onCancel() receives undefined
```

TypeScript rejects this; it happens in plain JavaScript.

**Fix:** pass a function: `onCancel(() => controller.abort())`.

## Rocket State: the request was rejected without a reason {#rejected-without-reason}

This one is not thrown. When a fetcher rejects with `undefined` (`Promise.reject()`, or `reject()`
called with nothing), the async pod stores an `Error` with this message in `error`, so that reading
`error` always tells a failed request from one that has not failed. Any other reason, `null`
included, is stored as it is.

**Fix:** reject with an `Error` that says what went wrong.

## Rocket State: dispatch() takes a function {#dispatch-function}

The full message is `Rocket State: dispatch() takes a function: dispatch((type) => ({ type:
type.NAME }))`.

**When:** a reducer pod's `dispatch()` is given an action object, or anything else that is not a
function. TypeScript rejects this, so it happens in plain JavaScript or behind a cast.

```js
import { reducerPod } from 'rocket-state/reducer';

const counter$ = reducerPod((count, action) => (action.type === 'increment' ? count + 1 : count), 0);

const action = { type: 'increment' };
counter$.dispatch(action); // an action object, as in Redux
// Error: Rocket State: dispatch() takes a function: dispatch((type) => ({ type: type.NAME }))
```

Nothing is dispatched and the state is unchanged.

**Fix:** pass a function that returns the action. It receives every action type by name.

```js
counter$.dispatch((type) => ({ type: type.increment }));
```

To dispatch an action object you already hold, return it: `counter$.dispatch(() => action)`. See
[`.dispatch()`](/learn/actions/reducers#dispatch).

## Rocket State: a reducer may not dispatch {#reducer-dispatch}

**When:** a reducer calls `dispatch()` on its own pod while it runs. The state the outer reducer
returns would be laid over what the inner dispatch wrote, and the result would be a state neither
reducer returned. Redux refuses the same thing.

```ts
import { reducerPod, type ReducerPod } from 'rocket-state/reducer';

type StepAction = { type: 'increment' } | { type: 'double' };

const steps$: ReducerPod<number, StepAction> = reducerPod((count: number, action: StepAction) => {
  if (action.type === 'double') {
    steps$.dispatch((type) => ({ type: type.increment })); // throws
  }
  return count + 1;
}, 0);
```

The dispatch that was running is abandoned and the state is unchanged.

**Fix:** work the next state out in the reducer itself, or dispatch the second action after the
first: from the code that dispatched it, or from [middleware](/learn/actions/reducers#middleware),
which runs when the state is already written.

## Rocket State: middleware is called with (action, previousState, nextState) {#middleware-shape}

**When:** a function in `middleware` returned a function. That is the shape of a Redux middleware,
`(store) => (next) => (action) => ...`, which type-checks here and would do nothing: it is called
once per dispatch with the action as its `store`, and what it returns is dropped.

```js
const logger = (store) => (next) => (action) => next(action); // Redux's shape

const counter$ = reducerPod(reducer, 0, { middleware: [logger] });
counter$.dispatch((type) => ({ type: type.increment })); // throws
```

The state is written before middleware runs, so this dispatch has taken effect.

**Fix:** write it as one function that looks at what happened:
`(action, previousState, nextState) => console.log(action.type)`. To stop or change an action on its
way in, as Redux middleware can, see the
[intercepting-middleware recipe](/recipes/structure#intercepting-middleware).

## Rocket State: restorePods() takes pods {#restorepods-pods}

**When:** `restorePods({ only: [...] })` or `{ except: [...] }` was given something that is not a
pod: a value (`cart$.get()` instead of `cart$`), or, in a program that holds two copies of the
library, a pod the other copy made. It is thrown before any pod is reset, so a log out is never
left half done. TypeScript catches the first case; the second needs
[one copy of the library](/reference/caveats#one-copy).

```ts
import { pod, restorePods } from 'rocket-state';

const cart$ = pod({ items: [] as string[] });

// @ts-expect-error a pod is expected, not the value it holds
restorePods({ only: [cart$.items.get()] }); // throws: Rocket State: restorePods() takes pods
```

**Fix:** pass the pod itself: `restorePods({ only: [cart$.items] })`.

## Rocket State: persist takes persist('key') {#persist-call}

**When:** the `persist` option of `pod()` or `usePod()` is given a key or an object, the way you
would name a key, instead of what `persist()` returns. It is a `TypeError`, thrown before any
storage is read or written, so nothing stored is touched. TypeScript rejects this (`Type 'string'
is not assignable to type 'PersistOption'`), so it happens in plain JavaScript or behind a cast.

```js
import { pod } from 'rocket-state';

const key = 'cart';
const cart$ = pod({ items: [] }, { persist: key }); // a key where persist(key) belongs: throws
```

**Fix:** import `persist` and call it with the key, or with the key and a storage:

```js
import { persist, pod } from 'rocket-state';

const cart$ = pod({ items: [] }, { persist: persist('cart') });
const draft$ = pod({ text: '' }, { persist: persist({ key: 'draft', storage: sessionStorage }) });
```

To leave a pod unpersisted, leave the option out, or give it `undefined` or `null`. See
[`persist()`](/learn/state/persist#persist).

## Rocket State: persist() and pod() come from two copies of rocket-state {#persist-two-copies}

**When:** the program holds two copies of `rocket-state`, and a pod of one copy is given what
`persist()` of the other returned. Two installed versions do this (one workspace of a monorepo on
another version than the rest, or a dependency that brings its own), and so does a tool told to
resolve the package its own way, such as an alias to one of its builds. It is a `TypeError`, thrown
as the pod is created and before any storage is read or written, so nothing stored is touched.

It means more than this one pod. Two copies are two engines: a pod of one is not a pod of the
other, and `restorePods()` of one resets nothing of the other. `persist()` is where it shows first,
because what it returns carries the code of the copy that made it.

**Fix:** one version, one copy. List the copies (`npm ls rocket-state`, `pnpm why rocket-state`),
bring every workspace and dependency to the same version, and remove any alias that points the
package at one of its builds. In Node and in every bundler, `import` and `require` of one installed
version already load one copy: see [one copy of the library](/reference/caveats#one-copy).

## Rocket State: call enableMapsAndSets() to use a Map or a Set as a pod {#maps-and-sets-switch}

**When:** a pod holds a `Map` and is asked for one entry, `users$.get('u1')`, or written one,
`users$.set('u2', user)`, before the app called
[`enableMapsAndSets()`](/learn/state/maps-and-sets#enablemapsandsets). `<Satellite.Each>` given a
`Map` or a `Set` before it throws the same. Without the switch a `Map` is one value: the call would
have handed out the whole `Map` as the entry's pod, or stored the key as the new value. It throws
instead, and the `Map` stays as it was.

```ts
import { pod } from 'rocket-state';

const users$ = pod(new Map([['u1', { name: 'Ada' }]]));

users$.get('u1'); // throws: the switch was not called
```

**Fix:** call the switch once, at the top of the file that starts your app, before any pod of a
`Map` or a `Set` is read:

```ts
import { enableMapsAndSets } from 'rocket-state/collections';

enableMapsAndSets();
```

In a React app that lists a `Map` or a `Set` with `<Satellite.Each>`, import it from
`rocket-state/collections/react` instead.

## Rocket State: import enableMapsAndSets from 'rocket-state/collections/react' to list a Map or a Set {#maps-and-sets-react}

**When:** `<Satellite.Each>` was given a pod that holds a `Map` or a `Set`, and the switch was
imported from `rocket-state/collections`. That entry has no React in it, so it carries no rows for
a list to render.

**Fix:** import the switch from the React entry. It does everything the other one does, so the
import is the only line that changes:

```ts
import { enableMapsAndSets } from 'rocket-state/collections/react';

enableMapsAndSets();
```

## Rocket State: a Set has no entries: use add(item) and delete(item) {#set-has-no-entries}

**When:** `set(item, value)` was called on the pod of a `Set`, the way an entry of a `Map` is
written. A `Set` has members, not entries. TypeScript rejects the call, so it happens in plain
JavaScript.

```js
const tags$ = pod(new Set(['red']));

tags$.set('blue', true); // throws
```

**Fix:** `tags$.add('blue')` puts a member in, `tags$.delete('red')` takes one out, and
`tags$.set(new Set(['blue']))` replaces the whole `Set`.

## Rocket State: an instance of a subclass of Map or Set is one value: read it with get() and replace it with set(value) {#subclass-of-map}

**When:** the pod holds an instance of a class that extends `Map` or `Set`, and is used with the
members of one: `get(key)`, `set(key, value)`, `has`, `size`, `add`, `delete`, `clear`. A class
may keep private fields, which nothing outside it can copy, so such an instance is one value, as
any class instance is. TypeScript cannot tell it from a `Map`, so the call compiles.

```ts
import { pod } from 'rocket-state';

class Stock extends Map<string, number> {}

const stock$ = pod(new Stock([['bolts', 3]]));

stock$.get('bolts'); // throws
```

**Fix:** read it with `stock$.get()`, and replace it with `stock$.set(next)`. For a pod per entry,
hold a plain `Map` and keep the class's methods as functions beside it.

## Rocket State: mcp takes "only" or "except", not both {#mcp-only-except}

`enable({ mcp })` was given both lists. `only` names the labels to report and `except` the labels
to leave out, so together they would say two things about every other label.

```js
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

rocketStateReduxDevTools.enable({ mcp: { only: ['Cart'], except: ['Session'] } }); // throws
```

**Fix.** Keep one: `mcp: { only: ['Cart'] }` reports the cart and nothing else,
`mcp: { except: ['Session'] }` everything but the session. See
[`enable({ mcp })`](/agent/session#mcp-option).

## A pod method called on its own (`TypeError`) {#detached-method}

**When:** a pod method is taken off its pod and called later. Pod methods find their pod through
`this`, so a detached call has no pod to work on. The message comes from the JavaScript engine and
names whatever it tried to read. The name in brackets is an internal one, and is shortened in the
published package, so search for the first half:

```text
TypeError: Cannot read properties of undefined (reading 'Symbol(rocket-state.node)')
TypeError: Cannot read properties of undefined (reading 'a')
```

Safari words it as `undefined is not an object`. TypeScript does not catch a destructured method.
The usual causes:

```tsx
<button onClick={count$.reset}>Reset</button> // throws when clicked

const { get, set } = count$; // destructured methods
set(1); // throws
```

**Fix:** call the method on the pod. To pass one around, wrap it in a function.

```tsx
<button onClick={() => count$.reset()}>Reset</button>
```

A reducer pod's `.dispatch` and an async pod's `.fetch`, `.refetch` and `.cancel` are plain functions
and work detached. Even so, `onClick={posts$.fetch}` passes the click event as the first argument:
write `onClick={() => posts$.fetch(nextPage)}`.

## Rendered more hooks than during the previous render {#rendered-more-hooks}

This is React's error (its twin is "Rendered fewer hooks than expected"). It appears when a hook runs
on some renders and not others. Every Rocket State hook (`usePodValue`, `usePod`,
`useReducerPod`, `useAsyncPod`, `useSyncedPod`, `useSatellite`) follows React's rules of
hooks.

**When:** a hook is called conditionally, after an early return, in a loop, or inside a `<Satellite>`
render function or a `<Satellite.Each>` row function. Those functions run during the render of the
`<Satellite>` component, so a hook there belongs to it, and React's lint rule does not catch it
because the function is not a component.

```tsx
import React from 'react';
import type { ReadonlyPod } from 'rocket-state';
import { usePodValue } from 'rocket-state/react';

function Price({ product$ }: { product$: ReadonlyPod<{ visible: boolean; price: number }> }) {
  if (!usePodValue(product$.visible)) {
    return null; // an early return: the next hook is skipped on this render
  }
  const price = usePodValue(product$.price);
  return <b>{price}</b>;
}
```

**Fix:** call every hook on every render, before any return. Inside `<Satellite>` render functions,
read pods with `.get()` instead of `usePodValue()`. A list row that needs hooks should render a component:

```tsx
function Price({ product$ }: { product$: ReadonlyPod<{ visible: boolean; price: number }> }) {
  const visible = usePodValue(product$.visible);
  const price = usePodValue(product$.price);
  return visible ? <b>{price}</b> : null;
}

// In a list: <Satellite.Each pod={products$}>{(product$) => <Price product$={product$} />}</Satellite.Each>
```

## A pod in a log line or a failed assertion (`RangeError`, `TypeError`) {#pod-as-value}

**When:** a pod is handed to code that expects a value and walks it.

| You wrote | What happens |
| :-- | :-- |
| `` `${pod$}` `` or `String(pod$)` | `TypeError: Cannot convert object to primitive value` |
| `JSON.stringify(pod$)` | `TypeError: Converting circular structure to JSON` |
| `expect(pod$).toBe(other$)` that fails, or `.not.toBe()` | `RangeError: Maximum call stack size exceeded`, from the test runner as it prints the pod |
| `console.log(pod$)` | The engine's own object, not your value |

Every property of a pod is another pod, so a walk over one never ends.

**Fix:** hand over the value: `pod$.peek()` in a log line, `expect(pod$.peek()).toEqual(...)` in a
test. To assert that two pods are the same pod, compare them yourself:
`expect(first$ === second$).toBe(true)`.

The same `RangeError` comes from a computed pod that reads itself, directly or through another
computed pod, and from a chain of more than about a thousand computed pods that each read the next.

## Errors from your own code {#your-code}

Rocket State does not swallow errors your functions throw. Where they surface:

| What threw | Where the error appears |
| :-- | :-- |
| A satellite on its first run | Thrown from `satellite()`. Nothing stays subscribed |
| A satellite or `.onChange()` listener on a later run | Thrown from the write that woke it, after every other reaction of that launch has run |
| A computed pod's function | Thrown from the read (`.get()` or `.peek()`), so a `try` / `catch` around the read catches it, in a satellite and in another computed pod too. The next read runs the function again; an old value is never served, and a reader that caught the error runs again when the pod can be worked out |
| A reducer | Thrown from `dispatch()`. The state is unchanged |
| A reducer pod's middleware | Thrown from `dispatch()`, after every other middleware ran. The state is already written |
| The work of `launchPods()` | Thrown from `launchPods()`, also when a reaction throws as the launch closes: the error of the work is the one you get |
| A `usePodValue()` selector | Thrown during the component's render, so error boundaries catch it |
| A `liftoff()` selector on its first run | Rejects the promise, or is thrown from `liftoff()` in the callback form |
| An async pod's fetcher | Stored in `error`. The promise from `.fetch()` / `.refetch()` still resolves |
| A function registered with `onCancel()` | Thrown from what caused the cancellation (`.fetch()`, `.refetch()`, `.cancel()`, `restorePods()`), after the other cancel functions ran and any new request started |

## Good to know

- **`This expression is not callable. Type 'String' has no call signatures`** on a line with `origin('...')` means `origin` was not imported: a browser has a global of that name (`window.origin`, a string), so TypeScript does not say "Cannot find name". Add `import { origin } from 'rocket-state'`.
- Each `Rocket State:` message is fixed text. Search your logs for `Rocket State:` to find them all.
- The loop guard counts how often one satellite runs after one write (a hundred times at most), not writes: a satellite may write other pods freely, and a long chain of reactions, each of which wakes the next, runs to its end.
- The engine restores its tracking and launch state in `finally` blocks, so after you catch one of
  these errors, pods and reactions keep working.

<p class="next">Next <a href="/reference/cheat-sheet">Every export on one page</a></p>
