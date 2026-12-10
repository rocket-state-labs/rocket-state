---
title: Hold a value
description: Create a pod, read it with or without subscribing, and change it.
---

# Hold a value

<p class="lede">Put any value in a pod, read it anywhere, and change it from anywhere. Everything that read it hears about the change; nothing else does.</p>

```ts
import { pod, satellite } from 'rocket-state';

const count$ = pod(0);

satellite(() => console.log('count is', count$.get()));
// logs "count is 0"

count$.set(5); // logs "count is 5"
count$.set((previous) => previous + 1); // logs "count is 6"
count$.set(6); // logs nothing: the value did not change
```

A **pod** is a reactive value. A **satellite** is a function that re-runs when the pods it read change; it is how you watch a pod outside React (see [Run code when state changes](/learn/state/react-to-changes)).

The same thing in an app: a pod with three fields, and components that each read one. Run a line and see which piece React renders.

<LiveStage chapter="hold" />

## `pod()` {#pod}

```ts
pod(initialValue)
pod(initialValue, shouldUpdate)
pod(initialValue, { shouldUpdate, identify, persist, restorable })
```

A pod can hold anything: a number, a string, a plain object, an array, a `Date`, a `Map`, a `Set`. By convention its name ends in `$`.

```ts
const count$ = pod(0);
const tags$ = pod<string[]>([]);
const profile$ = pod({ name: 'Ada', address: { city: 'London' } });
const lastSeen$ = pod(new Date());
```

Create pods in a module for state the whole app shares. For state that belongs to one component, use [`usePod()`](/learn/react/local-state#usepod), which takes the same arguments.

The second argument is optional. A function there is a comparator that decides what counts as a change ([`shouldUpdate`](/learn/state/should-update#shouldupdate)). The options object also takes a DevTools label ([`identify`](/learn/practice/devtools#identify)), storage ([`persist: persist('key')`](/learn/state/persist#persist)), and whether `restorePods()` may reset it ([`restorable`](/learn/state/restore-pods#restorable)).

Pass a function as the first argument and you get a computed pod instead: see [Derive state from other state](/learn/state/derive#computed).

## `.get()` {#get}

```ts
count$.get(); // 0
profile$.address.city.get(); // 'London'
```

Returns the current value. If a satellite, a computed pod or a `usePodValue()` selector is running at that moment, it also subscribes it: that code runs again when this pod changes.

A React component is not one of those. Calling `.get()` in the body of a component reads the value once and does not re-render the component later. In React, read with [`usePodValue()`](/learn/react/use-pod-value#usepodvalue).

The value you get is the stored value itself, not a copy. Treat it as read-only. See [How an update travels](/learn/state/objects#how-an-update-travels) for why that is safe and fast.

## `.peek()` {#peek}

```ts
const query$ = pod('');
const page$ = pod(1);

satellite(() => {
  // Re-runs when the query changes, not when only the page changes
  console.log('Search', query$.get(), 'from page', page$.peek());
});
```

Returns the current value without subscribing anything. Use it for values you need but should not react to. Outside a satellite, a computed pod or a selector, `.get()` and `.peek()` behave the same.

A value that is only ever read this way, such as a timer, the latest callback or a draft read on submit, can go in a [ref pod](/learn/react/ref-pod#refpod): a pod with no `.get()` at all, so nothing can follow it by mistake.

## `.set()` {#set}

```ts
count$.set(5); // a new value
count$.set((previous) => previous + 1); // an updater: receives the previous value
profile$.address.city.set('Paris'); // a child pod
profile$.set({ name: 'Grace', address: { city: 'New York' } }); // the whole object
```

`.set()` takes the next value, or an updater function that receives the previous value and returns the next one.

By default a write is ignored when the new value is `Object.is`-equal to the current one: `count$.set(count$.peek())` notifies nobody, and neither does `NaN` after `NaN`. Change that rule with [`shouldUpdate`](/learn/state/should-update#shouldupdate).

Readers do not run in the middle of `.set()`. Every pod the write affects is updated first; then each reader runs once. Several writes can share that single reaction: see [Update many things, react once](/learn/state/launch-pods#launchpods).

A last argument, `count$.set(5, origin('PlusButton'))`, names the place the write was made from, for Redux DevTools. Every write method takes one: see [`origin()`](/learn/practice/origin#origin).

## Values a pod stores whole {#atomic-values}

Plain objects and arrays are opened up: each key becomes a child pod. Everything else that is an object is **atomic**: the pod stores it as one value.

| Opened up into child pods | Stored whole |
| :-- | :-- |
| Plain objects (`{ ... }`, `Object.create(null)`) | `Date`, `RegExp`, `Promise`, `Error` |
| Arrays | Instances of your own classes |
| A `Map` and a `Set`, once the app calls [`enableMapsAndSets()`](/learn/state/maps-and-sets#enablemapsandsets) | A `Map` and a `Set` until then |

An atomic value has no usable child pods. Reading a key through one gives a pod of `undefined`, and writing one throws `Rocket State: atomic values have no child pods` and leaves the value untouched. Mutating it in place notifies nobody. Replace it with `.set()`:

```ts
const scores$ = pod(new Map<string, number>());
const selected$ = pod(new Set<string>());

scores$.set((previous) => new Map(previous).set('ada', 10));
selected$.set((previous) => new Set(previous).add('item-1'));
lastSeen$.set(new Date());
```

TypeScript already rejects `scores$.ada` for a `Map`, `Set` or `Date`. In plain JavaScript, `scores$.ada.set(10)` throws.

With the switch on, the same two writes are `scores$.set('ada', 10)` and `selected$.add('item-1')`, and each entry has a pod of its own: see [Look things up by key](/learn/state/maps-and-sets).

Class instances need care, because TypeScript cannot tell them from plain objects and still offers child pods:

```ts
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}

const shape$ = pod({ origin: new Point(0, 0) });

shape$.origin.get().x; // 0: reading the value works
shape$.origin.x.get(); // undefined: compiles, but x is not a child pod
shape$.origin.x.set(9); // throws "Rocket State: atomic values have no child pods"
shape$.origin.set(new Point(5, 5)); // replace the instance as a whole
```

Store plain data (`{ x: 0, y: 0 }`) when you want a pod per field.

## Good to know

- **Call methods on the pod.** `count$.set(1)` works; a detached method does not. `const { get } = count$; get()` throws a `TypeError`. Pods share one function per method name and find themselves through `this`, which is what keeps a pod from allocating a function per method. To pass a method around, wrap it: `onClick={() => count$.set(0)}`.
- **A function cannot be stored directly.** A function passed to `pod()` makes a computed pod, and a function passed to `.set()` is an updater. Keep it inside an object, or return it from an updater: `handlers$.onSave.set(() => mySaveHandler)`. A [ref pod](/learn/react/ref-pod#callback) holds a function given to `refPod()` as its value, and its `.set()` takes an updater all the same.
- **A pod of a string, number or boolean is as cheap as a value gets.** `pod(0)` is a plain object with methods and no Proxy, so a read is one method call. The pod you hold never turns into another one, so it has no child pods if you later set it to an object: type a root pod as an object, or a nullable one (`pod<{ value: number } | null>(null)`), from the start if it will ever hold one. Child pods do not have this limit.
- **Never mutate what `.get()` returns.** It changes the stored value without telling anyone. Always write through a pod method.
- **Some names are methods, not keys.** `get`, `set`, `reset` and a few others are reserved; see [Reach into objects](/learn/state/objects#child-pods).

<p class="next">Next <a href="/learn/state/objects">Reach into objects</a></p>
