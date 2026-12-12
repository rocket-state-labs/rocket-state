---
title: Derive state from other state
description: Compute a value from other pods once, keep it cached until an input changes, and never see it half-updated.
---

# Derive state from other state

<p class="lede">Write a function that reads pods, wrap it in <code>pod()</code>, and you have a value that is always up to date, worked out only when needed, and never seen half-updated.</p>

```ts
import { pod } from 'rocket-state';

const quantity$ = pod(2);
const unitPrice$ = pod(50);

const subtotal$ = pod(() => quantity$.get() * unitPrice$.get());

subtotal$.get(); // 100
quantity$.set(5);
subtotal$.get(); // 250
```

## `pod(() => ...)` {#computed}

```ts
pod(compute)
pod(compute, shouldUpdate)
pod(compute, { shouldUpdate, identify })
```

A function as the first argument makes a **computed pod**: a read-only pod whose value is whatever `compute` returns. Every pod the function reads with `.get()` is a dependency, including child pods, other computed pods, and pods read only in some branches. A branch it stops taking stops being a dependency.

Read a computed pod like any other: `.get()`, `.peek()`, `.onChange()`, `.snapshot()`, `usePodValue(subtotal$)`, `<Satellite>{subtotal$}</Satellite>`.

| Property | What it means for you |
| :-- | :-- |
| Lazy | Nothing runs when you create it. The function runs on the first `.get()` or `.peek()`; a computed pod nobody reads never runs. |
| Memoized | The result is cached. Reading it again costs nothing until a pod it read really holds a new value. |
| Glitch-free | Whatever reads it sees it consistent with every other pod, after every source has its new value. |
| Quiet when equal | Recalculated to an equal value, it wakes nobody. |
| Read-only | It has no `.set()`. Change its inputs instead. |

### Memoized

When an input changes, the computed pod only marks itself stale. It recalculates on the next read, and only if a pod it read in its last run really changed. Reading it twice runs the function once, and several input changes in one launch (a batch: many updates, one reaction) lead to one recalculation.

### Glitch-free

In a diamond, two computed pods depend on the same source and a third reader depends on both. One write reaches both sides before the reader runs, so the reader runs once and sees a consistent pair: `220`, never the new `240` beside the old `10`.

<DiamondDiagram />

This works because a write first updates every plain pod and only then wakes readers. A computed pod is recalculated when someone reads it, and by then every source already holds its new value.

### Equal results wake nobody

If a recalculation gives a value equal to the cached one (`Object.is` by default), the computed pod's readers are not told, and computed pods built on it are not recalculated:

```ts
const count$ = pod(3);
const isEven$ = pod(() => count$.get() % 2 === 0);

satellite(() => console.log('even?', isEven$.get())); // logs "even? false"
count$.set(5); // isEven$ recalculates to false again: the satellite does not run
count$.set(6); // logs "even? true"
```

To change what counts as equal, pass a comparator as the second argument, as for a plain pod: `true` accepts the new result and tells readers, `false` keeps the cached one. [Decide what counts as a change](/learn/state/should-update#shouldupdate) has an example for a computed pod.

### Nobody watching, nothing kept alive

A computed pod subscribes to its inputs only while something subscribes to it: a satellite, a `usePodValue()` call, a `<Satellite>`, an `.onChange()` listener, or another computed pod that is itself being watched. When the last one goes away, it unsubscribes. A computed pod you stop using is therefore not kept alive by the pods it read, and can be garbage collected.

While unwatched it still returns correct values: each read checks whether an input changed and recalculates only if one did.

### Read-only

A computed pod has no way to be written. `.set()`, `.restore()`, `.reset()` and `.hydrate()` are not on it: TypeScript rejects them, and in plain JavaScript they are `undefined`. `.push()` and `.remove()` are no methods of it either: TypeScript rejects them, and on a computed pod the two names are ordinary keys, so calling one in plain JavaScript throws a `TypeError`. Assigning to one of its fields throws:

```js
summary$.total = 0; // Error: Rocket State: this pod is read-only
```

### A pod for every field {#fields}

When the function returns an object or an array, each key is a pod of its own, exactly as on a pod you created with a value:

```ts
const order$ = pod({ price: 10, quantity: 2, note: 'gift' });

const summary$ = pod(() => ({
  total: order$.price.get() * order$.quantity.get(),
  note: order$.note.get(),
}));

summary$.total.get(); // 20
summary$.get().total; // 20, read from the whole value
```

Whatever reads `summary$.total` (a component, a satellite, another computed pod) runs again only when `total` comes out different. Changing the note recalculates `summary$`, and nobody who reads `total` hears of it:

```ts
const doubled$ = pod(() => summary$.total.get() * 2);

order$.note.set('for Ada'); // summary$ recalculates; doubled$ does not
order$.price.set(11);       // both recalculate
```

A field is a computed pod too: lazy, read-only, and listening to nothing while nobody reads it. In a component, read one with `usePodValue(summary$.total)` or `<Satellite>{summary$.total}</Satellite>`.

### A computed list, row by row {#lists}

A filtered, sorted or mapped list goes into [`<Satellite.Each>`](/learn/react/lists#satellite-each) like any other list. A row renders again only when its own item is another object, so filtering a thousand todos re-renders the rows that came or went, and no others. That is also so when the list comes out as long as it was, with one item gone and another in its place:

```tsx
import { pod } from 'rocket-state';
import { Satellite } from 'rocket-state/react';

const todos$ = pod([
  { id: 1, text: 'Fuel', done: false },
  { id: 2, text: 'Board', done: true },
]);
const open$ = pod(() => todos$.get().filter((todo) => !todo.done));

function OpenTodos() {
  return (
    <ul>
      <Satellite.Each pod={open$} keyExtractor={(todo) => todo.id}>
        {(todo$) => (
          <li>
            <Satellite>{todo$.text}</Satellite>
          </li>
        )}
      </Satellite.Each>
    </ul>
  );
}
```

Rows receive read-only item pods: to change a todo, write to `todos$`.

### When the function throws

The error reaches whoever read the pod, at the read. So a `try` / `catch` around `.get()` catches it, in a satellite and in another computed pod:

```ts
const parsed$ = pod(() => JSON.parse(text$.get()));

const safe$ = pod(() => {
  try {
    return parsed$.get();
  } catch {
    return null; // while the text is not JSON
  }
});
```

A reader that does not catch it lets it through: a satellite's error is thrown from the `.set()` whose change made it read the pod. The next read runs the function again. A computed pod never serves the value from before the failure, and it recovers as soon as the failing input is fixed: every reader runs again then, also one that caught the error.

## Good to know

- **`list$[0]` of a computed list is a position.** It reads whatever is first after each recalculation. (The item pods of a list you write to follow their items instead; so do the pods `<Satellite.Each>` hands its rows, for a computed list too.)
- **A compute function is synchronous.** It returns its value, not a promise of one. For a value that arrives later (a request, a timer), use [`asyncPod()`](/learn/async/fetch-data#asyncpod) and derive from its `data`.
- **Read inputs with `.get()`.** A `.peek()` inside the function is not tracked, so the computed pod will not recalculate when that pod changes.
- **`pod(someFunction)` always makes a computed pod.** A function cannot be the starting value of a writable pod; keep it inside an object instead.
- **`restorePods()` never touches computed pods.** They follow their inputs, so there is nothing to reset. Listing one in `only` or `except` is allowed and changes nothing.
- **Keep expensive work out of render.** A computed pod read with `usePodValue(sorted$)` runs once per change, however many components read it; an inline selector runs on every render.
- **In a component**, `usePod(() => ...)` makes a computed pod that belongs to that component. See [State owned by one component](/learn/react/local-state#usepod).

<p class="next">Next <a href="/learn/state/react-to-changes">Run code when state changes</a></p>
