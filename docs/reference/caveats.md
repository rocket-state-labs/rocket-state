---
title: Caveats
description: The details of Rocket State that are easy to trip over, grouped, each with its reason and what to write instead.
---

# Caveats

The details that are easy to trip over, each with its reason and what to write instead. Every one was checked against the source. They are in five groups, and the first is not limits at all: it is behaviour that surprises once and is there to protect you.

| Group | What is in it |
| :-- | :-- |
| [Guarantees that look like limits](#guarantees) | Item pods that follow their items, the loop guard, versions, one request, values you may not mutate |
| [Names and values a pod treats specially](#names-and-values) | Reserved names, methods, functions, class instances, a `Map` and a `Set`, a pod created with a number, values that contain themselves |
| [Comparators, reset and persistence](#reset-and-persistence) | What a comparator sees, what `restorePods()` resets and keeps, when storage is written |
| [Requests](#requests) | Cancel functions, resets, servers and `<StrictMode>` |
| [React, servers and tools](#react-and-tools) | Renders React does not commit, transitions, hooks in render functions, what the tools show, the state a page was hydrated with |

## Guarantees that look like limits {#guarantees}

### List item pods follow their items {#list-item-pods-follow-their-items}

When a list changes length, the pod of each object item that stays moves with its item to its new
index. That is why removing one row of a thousand renders no other row, and why a pod you kept in a
variable still points at the same item after the list around it changed. The pod of an object that
left the list is detached: it reads `undefined`, and writing to it never touches the list. A
same-length replacement (a swap, a sort, a new page) keeps pods at their positions, and primitive
and `null` items are always positional.

A list that is replaced by `null` or `undefined` (while the next account's rows load, say) has lost
every item, as one replaced by `[]` has: the pods of its object items are detached. A request that
still holds a row of the old list therefore cannot write into a row of the list that comes next.

- The same object twice in one list: only the first pod follows it; the other is detached.
- In a list mixing objects and primitives, a primitive's pod is detached if an object's pod moves
  onto its index.
- `.reset()` on an item pod restores what the list initially held at the pod's **current** index.
- `list$[0].get()` inside a satellite, computed pod or selector is a positional read: it also depends
  on the length, so it re-runs on every resize (including `push()`) and sees the item now at index 0.
  A pod kept in a variable (`const first$ = list$[0]`) follows its item instead.
- A bare `restorePods()` leaves a detached item pod alone, even after a value is set on it.
- A list holds items. A named property put on the array object itself
  (`Object.assign(rows, { nextPage })`) is not state: a copy of the array leaves it out, as JSON and
  `structuredClone` do. Keep it next to the list: `{ rows, nextPage }`.

<ItemPodsDiagram />

See [Work with lists](/learn/state/lists#remove).

### A loop is stopped, with its cause named {#loop-guard}

A satellite that writes a pod it reads with `.get()` wakes itself. Left alone that freezes the
page; Rocket State stops a satellite that has run a hundred times for one write and throws
`Rocket State: a satellite keeps updating a pod it reads` from the write that started it. Read with
`.peek()` when the value is only an input to the write, or derive the value with a computed pod.
A long chain is no loop: a hundred and fifty listeners that each write the next pod all run, once.
Only the satellite that loops is stopped: every other reaction to that write still runs.
<LoopGuardDiagram />

See [the loop guard](/learn/state/react-to-changes#loop-guard).

### Reactions follow versions, not values {#versions}

Satellites, `.onChange()` listeners and `<Satellite>` ask whether a pod they read was written, not
whether its value differs from the one they last saw: that is one integer to compare, however large
the value. So if a pod is changed and changed back inside one launch, they still run (or render)
once, and a listener is called with the same value twice. `usePodValue()` compares the selector's
**result**, so it does not re-render in that case. A write of the value a pod already holds is no
change at all (unless the pod's `shouldUpdate` accepts it: that is how a pod is made to pulse), and
a computed pod recalculated to an equal value wakes none of them.

### An async pod holds one request, the newest {#one-request}

An async pod remembers one set of arguments and one result, and only its newest request may write.
That is what makes it impossible for two answers to land in the wrong order, and leaves no cache
key to design or invalidate. Two components calling `.fetch()` with different arguments on the same
async pod therefore replace each other's request: give each resource its own async pod, or use
`useAsyncPod()` for a request owned by one component. See
[One request, on purpose](/learn/async/fetch-data#one-request).

### In `.fetch()`, `undefined` means "keep what you have" {#fetch-undefined}

`.fetch(...args)` replaces remembered arguments by position, and `undefined` (or an argument left
off the end) keeps the remembered one: that is what lets `posts$.fetch(undefined, 2)` turn the page
without repeating the user. Once a position holds a value, `.fetch(undefined)` therefore keeps it.
Use `null` for "no value" in an argument you may need to clear.

### `restorePods()` resets values and leaves the wiring running {#wiring}

Satellites, `.onChange()` listeners and `liftoff()` waits keep running after `restorePods()`: a
log out resets the state and the app goes on reacting to it. In a test, stop what the test started,
for example in `afterEach`. See [Test your state](/learn/practice/testing).

### A value from a pod is yours to read, not to change {#never-mutate}

`.get()` and `.peek()` return the stored value itself, not a copy. Mutating it changes the stored
value without telling anyone, and breaks the copy-on-write guarantee other code relies on (an
unchanged value keeps its reference, a changed one gets a new one). Always write through a pod
method. This holds for values from read-only views, reducer pods and async pods too, and for the
`previousState` and `nextState` a reducer pod hands its middleware: they are the pod's own values.

A write copies the object it changes with its own enumerable keys, as `{ ...value }` does: a
property defined as non-enumerable is not on the copy. The copy has the prototype the object had,
so a dictionary made with `Object.create(null)` stays one. A key the object does not have reads
`undefined`, also one named like something every object inherits (`constructor`, `toString`).

## Names and values a pod treats specially {#names-and-values}

### Reserved property names {#reserved-names}

Pod methods and child pods share one namespace: `state$.user` is a child pod, `state$.get` is a
method. These names are always methods, so a key with the same name cannot be reached as a child
pod:

| Name | Reserved on |
| :-- | :-- |
| `get`, `peek`, `set`, `onChange`, `snapshot`, `restore`, `reset`, `hydrate`, `readonly` | Every pod (`get` also on a ref pod, which has no such method: it reads `undefined`) |
| `push`, `remove` | Array pods you can write to, and `null` / `undefined` slots that may become arrays |
| `isHydrated` | Persisted root pods |
| `dispatch` | Reducer pods |

The types agree: a field with one of these names has no child pod, so `form$.reset.get()` does
not compile, and a field named by a symbol has none either. A value with a field called
`isHydrated` given to `pod()` with `persist` gets a `StrictPersistedPod`, and a state with a field
called `dispatch` gets a `StrictReducerPod`: `isHydrated` is the read-only flag and `dispatch` the
method, and the field is read with `.get()`. The one place the types stay less exact is generic
code, where TypeScript cannot know whether `T` has such a field: there the pod is typed as an
ordinary `PersistedPod<T>` or `ReducerPod`, so that a helper can still hand it on as a `Pod<T>` or
`ReadonlyPod<State>`.

```ts
const form$ = pod({ reset: false, values: { name: '' } });

form$.reset; // the reset() method, not a child pod for the `reset` key
form$.get().reset; // false: the value itself is always readable
form$.set((previous) => ({ ...previous, reset: true })); // write it through the parent
```

On a plain object, and in the value of a computed pod, `push` and `remove` are ordinary keys.
Prefer key names that do not collide, such as `shouldReset`.

### Call methods on the pod {#call-methods-on-the-pod}

A detached method (`const { get } = state$; get()`, or `onClick={count$.reset}`) throws a
`TypeError`. Pod methods are shared functions that find their pod through `this`, which is what keeps
a pod from allocating a function per method. Wrap the call instead: `onClick={() => count$.reset()}`.

A reducer pod's `.dispatch` and an async pod's `.fetch`, `.refetch` and `.cancel` are plain functions
and work detached. `onClick={posts$.fetch}` still passes the click event as the first argument, so
wrap that one too. See [Errors](/learn/practice/errors).

### Functions cannot be stored directly {#functions}

A function passed to `pod()` creates a computed pod, and a function passed to `.set()` is treated as
an updater. To store a callback, return it from an updater, or keep it inside an object:

```ts
type Handler = (event: string) => void;

const handlers$ = pod<{ onSave: Handler | null }>({ onSave: null });
handlers$.onSave.set(() => (event: string) => console.log('saved', event)); // the updater returns the function
```

`useSyncedPod(callback)` stores a function as a value, and the state of a reducer pod may be a
function or hold functions; neither calls them.

A [ref pod](/learn/react/ref-pod#callback) holds the function it is created with:
`refPod(onSave)` and `useRefPod(onSave)` keep `onSave` as their value. Its `.set()` still takes a
function for an updater, as every pod's does, so a new callback is stored by returning it from
one:

```ts
import { refPod } from 'rocket-state';

const saveDraft = (text: string) => console.log('saved', text);
const saveAndClose = (text: string) => console.log('saved and closed', text);

const onSave$ = refPod(saveDraft);

onSave$.set(() => saveAndClose); // stores saveAndClose
onSave$.peek()('hello'); // logs "saved and closed hello"
```

`onSave$.set(saveAndClose)` compiles too, and calls `saveAndClose` with the function held before
as its argument. The rule is kept the same on every pod, so that `.set()` means one thing
everywhere.

### Class instances are atomic {#class-instances}

Only plain objects (prototype `Object.prototype` or `null`) and arrays have child pods; a plain
object that comes from an iframe or another JavaScript realm counts as one. Instances of your own
classes are stored whole, like `Date` or `Map`. The types cannot tell a class instance from a plain
object, so they still offer child pods:

```ts
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}

const shape$ = pod({ origin: new Point(0, 0) });

shape$.origin.x.get(); // compiles; undefined: a Point is stored whole
shape$.origin.set(new Point(9, 0)); // the way to change it
```

Reading a child of a class instance compiles and yields `undefined`; writing one compiles and throws
`Rocket State: atomic values have no child pods`. The worked example is under
[Values a pod stores whole](/learn/state/hold-a-value#atomic-values).

The same rule applies to every atomic value: writing a key inside a `Date`, or inside a `Map` or a
`Set` before [the switch](#maps-and-sets), throws and leaves the stored value untouched. Writing a key into an empty slot (`null` or `undefined`) is
different: it creates a plain object. An instance of a class that extends `Map`, `Set` or `Date` is
a class instance too: `.snapshot()` keeps class instances by reference, and so does a reducer pod.
Persistence stores them as plain JSON, which has no classes: such a `Map` is stored as its entries
and comes back as a plain `Map`. Store plain data (`{ x: 0, y: 0 }`) when you want a pod per
field.

### A `Map` and a `Set` {#maps-and-sets}

A pod that holds a `Map` or a `Set` is a pod of its entries once the app calls
[`enableMapsAndSets()`](/learn/state/maps-and-sets#enablemapsandsets), and one value until then.
What to know:

- **Call the switch before the first read.** It is one call at startup, from
  `rocket-state/collections`, or from `rocket-state/collections/react` when `<Satellite.Each>` lists
  a `Map` or a `Set`. Read before it, `map$.get(key)` and `map$.set(key, value)` throw an error
  that names the switch. TypeScript offers the members either way: it cannot know whether the
  call was made.
- **`get()` is the whole `Map`, `get(key)` one entry.** Any argument counts, `undefined` included:
  `users$.get(undefined)` is the pod of the key `undefined`, which a `Map` may hold. Generic code
  that forwards an optional argument to `get` should test for it first.
- **An entry pod is typed as the entry**, `Pod<User>`, as a list's item is. For a key that is not
  there it reads `undefined`: ask `has(key)` first.
- **A key is reached by `get(key)` only.** `users$.u1` is no pod, and the keys `size`, `get` and
  `has` are entries like any other, which a plain object keyed by id could not hold as child
  pods.
- **A `Map` that may be `null`** has `get(key)` and `set(key, value)` only, in the types: `size`
  and `has` stay what they are on any object that may be missing (`product$.size` of
  `{ size: number } | null` is a field). Writing an entry makes the `Map`. A `Set` that may be
  `null` has no members in the types. Start from an empty `Map` or `Set` to have them all.
- **A subclass, a `WeakMap` and a `WeakSet` are one value.** An instance of a class that extends
  `Map` or `Set` may hold private fields, and a weak collection cannot be listed: neither can be
  copied, so neither can be written copy-on-write. The types cannot tell a subclass from a `Map`,
  so they offer its members, and each throws
  `Rocket State: an instance of a subclass of Map or Set is one value`.
- **Never change a `Map` you were handed.** `users$.get().set(id, user)` is the `Map`'s own
  method: it changes the stored `Map` and tells nobody. Write through the pod.

### A pod created with a string, number or boolean has no child pods {#primitive-root}

A pod created with a string, number, boolean, bigint or symbol is the fastest kind there is: a read
is one method call. The object `pod()` returned does not change later, so if such a pod is later
set to an object, the variable you hold still has no child pods.

```ts
const wrong$ = pod<number | { value: number }>(0); // no child pods, ever
const right$ = pod<{ value: number } | null>(null); // children work once it holds an object
```

Type a root pod as an object, or a nullable object, from the start if it will ever hold one. Child
pods do not have this limit: a child that held a primitive gains child pods when it receives an
object. Reach it through its parent again for those (`state$.slot.field`): a pod kept in a
variable from when the slot held a primitive still reads and writes the slot, and has none.

### `length` is read-only {#length}

`list$.length` is a `ReadonlyPod<number>` that follows the array, in the types and when the
program runs: it has no write method, and an assignment to it throws. Change the array with
`.set()`, `.push()` or `.remove()`. `restorePods({ only: [list$.length] })` cuts the list back to
the length it was created with, and detaches the pods of the rows that go. It needs a list on both
sides: while the list is `null`, or when it was created as `null`, there is no length to put back,
and nothing is written.

### A list that may be `null` {#nullable-list}

For `pod<Row[] | null>(null)`, `rows$.length` is a `ReadonlyPod<number | undefined>` and `rows$[0]`
a `Pod<Row | undefined>`: while there is no list, both read `undefined`, and the types say so. A
row of `<Satellite.Each>` is only rendered for an item that exists, so the pod it is given is a
`Pod<Row>`.

### The fields of a computed pod {#computed-fields}

Each key of a computed pod's value is a computed pod of its own (`summary$.total`), and wakes its
readers only when that key's value changes. Three things differ from the child pods of a pod you
write to:

- They are read-only, like the pod they belong to, and have no write methods. The names of the
  write methods every pod has are reserved all the same: a field called `set` is read with
  `summary$.get().set`.
- `list$[0]` of a computed list is a position: after each recalculation it reads whatever is first.
  The item pods of a list you write to follow their items when the list resizes.
- A field read in the middle of a `launchPods()` that then changes back to the value it had may
  wake its readers once, as a pod written twice does.

`<Satellite.Each>` takes a computed list. Its rows receive read-only item pods that follow their
items: a row renders again only when its item is another object.

### Values that contain themselves {#values-that-contain-themselves}

A pod can hold an object that contains itself (`node.parent.child === node`, or
`loop.self === loop`). Reading and writing through it work at any depth, in lists too. Three
things to know:

- A write through the loop changes a copy of the path it touches, as every write does. The stored
  value then no longer contains itself: below the written level it points at the object you gave.
- `.snapshot()` copies it as it is: the copy contains itself in the same places. An object that is
  in a value more than once (a record that is also a key of a `Map`) is one object in the copy too.
- A persisted pod keeps the value in memory and does not write it to storage, because JSON cannot
  hold it. Storage keeps what it held before. Nothing is thrown, as with any failed write.

A reducer may return a state that contains itself; it is stored as it is from the point where it
repeats.

## Comparators, reset and persistence {#reset-and-persistence}

### Two comparators, two questions {#comparators}

Each answers the question its name asks. `shouldUpdate` on `pod()` and `useSyncedPod()` returns
`true` to **apply** an update. `isEqual` on `usePodValue()` returns `true` to **skip** a re-render.
See [`shouldUpdate`](/learn/state/should-update#shouldupdate) and
[`isEqual`](/learn/react/use-pod-value#isequal).

### The comparator applies to `.set()` on its own pod {#comparator-scope}

`shouldUpdate` runs for `.set()` on the pod it was given to. It does not run for writes through a
child pod (children compare with `Object.is`), nor for `.push()`, `.remove()`, `.restore()`,
`.reset()`, `.hydrate()` or `restorePods()`.

### `restorePods({ only })` and computed pods {#restore-computed}

`only` and `except` accept every kind of pod, computed pods included. A computed pod listed there
is left as it is, and is not worked out for the occasion: it follows its sources, so reset those.
Anything that is not a pod is refused with `Rocket State: restorePods() takes pods`, before any pod
is reset. That includes an object of your own with a pod's read methods, which TypeScript cannot
tell from a pod.

### `restorePods({ except })` and a pod inside a list {#restore-in-list}

A pod listed in `except` keeps its value, at its place in the state, and stays attached; the root
around it is reset in one write. A key that holds `undefined` is kept as a key, and a key the app
took away stays away: the field is not given back the value it was created with. A row of a list has
no place of its own in the list's initial value: rows are told apart by position, and the two lists
need not hold the same rows. So listing a row, or a field of one, keeps the **whole list** as it is.

The same goes for a pod below anything that is not a plain object, now or when the pod was created:
a list that is `null` while it loads, an object that is `null`. That place is kept whole, as it is.
And `.reset()` of a pod whose parent holds no object now writes nothing: there is no place to put
the value back into, and building one would leave half an object, or an object where a list belongs.

### `.reset()` takes a key away that the pod was created without {#reset-missing-key}

`order$.shipping.instruction.reset()` puts the field back to what `order$` was created with. If
that was an object without the key, the key is removed (`'instruction' in shipping` is `false`
again), not left behind holding `undefined`.

### Persisted pods and `restorePods()` {#restore-persisted}

Resetting a persisted pod is a normal change, so `restorePods()` writes the initial value back to
storage. List settings you want to keep in `except`. `.reset()` returns to the creation-time value,
not to the value loaded from storage or with `.hydrate()`.

### Saving starts once the stored value has loaded {#persistence-timing}

With asynchronous storage (React Native `AsyncStorage`) the stored value arrives a moment after the
pod is created. A stored field then wins over one written meanwhile, and saving starts from there,
so wait for `isHydrated` before writing: `await liftoff(settings$.isHydrated)`. A write made by
whoever waited for `isHydrated` is stored. See [`.isHydrated`](/learn/state/persist#ishydrated).

A stored list is laid over the pod's list by position. A pod you hold for a row is the pod of
the stored row at that position afterwards, whatever the two lengths; [in every other
write](#list-item-pods-follow-their-items) a row's pod follows its item.

A **reset** is the exception: a pod that `restorePods()` or `.reset()` resets while its stored
value is still loading does not load it, and stores what it holds instead. A log out that comes
before the stored session has arrived stays a log out. A field reset by itself
(`session$.account.reset()`) stays as it is too, while the other fields are loaded. A row is found
by its position in the stored list, which may be longer; a row the stored list does not have is
not added. A pod the reset left out (`restorePods({ except: [workspace$.preferences] })`) loads
what was stored for it, and everything around it stays reset.

Resets add up while the stored value loads. A pod loads what was stored only if **every** reset
so far left it out: after `session$.reset()`, a later `restorePods({ except: [session$.account] })`
keeps the account as it is, which is signed out. And what a reset did is stored also when a
listener of the pod throws as the stored value comes in.

### One write to storage at a time {#storage-order}

With a storage whose `setItem` returns a promise, the next write waits for the one before it, and
the changes made meanwhile are written as one, the latest. Two writes under way at once could land
in either order, and the older value could be the one a reload finds.

### `isHydrated` cannot be written or reset {#ishydrated-readonly}

`state$.isHydrated` follows the loading and nothing else. It has no write method, and
`restorePods({ only: [state$.isHydrated] })` leaves it as it is.

### An error nobody called for is reported, not thrown {#reported-errors}

A listener that throws is rethrown to whoever made the write. Two writes have no caller: the one
that loads a stored value later, and the ones an async pod makes as its request starts and settles.
An error thrown by a listener of those is reported the way the platform reports an uncaught error
(`reportError()` in a browser, which error trackers hear; `console.error` elsewhere), and the pod
finishes loading, or the request settles, all the same.

### Reset an async pod through its `state` {#reset-async}

`restorePods({ only: [user$.state] })` resets the async pod, its remembered arguments and its request.
Listing only a field (`user$.data`) in `only` resets that field and leaves the request in flight
alone. Leaving a field out with `except: [user$.data]` keeps the field and resets the rest: the
request in flight is cancelled.

The reset takes effect at once: a `.refetch()` made right after it, in the same `launchPods()`,
already repeats the initial arguments. A cancel function that calls `.fetch()` while it is told
of a reset (`reason.reset`) starts nothing and changes nothing: a reset is final, and the next
request repeats the initial arguments, not the ones that call gave.

The same holds the other way round. A cancel function that resets the pod while its request is
being replaced (`reason.replaced`: a log out it learns of as the old request is closed) ends the
call that replaced it as well: the new request is never sent, `isLoading` is `false`, and the
promise that call returned resolves.

A reset also takes back the restart a hidden screen was owed. A `useAsyncPod()` component that is
reset while `<Activity>` hides it comes back idle, with or without `initialArgs`, exactly as one
that is reset while it is on screen starts nothing.

## Requests {#requests}

### A cancel function that throws {#cancel-throws}

A function registered with `onCancel()` that throws is rethrown from what caused the cancellation
(`.fetch()`, `.refetch()`, `.cancel()` or `restorePods()`), after the other cancel functions ran and
any newer request started. The pod is left as that cancellation leaves it: after `.cancel()`,
`isLoading` is `false`.

A cancel function runs untracked: a pod it reads is not a dependency of the satellite that
replaced the request. One registered with a request that was already replaced (the fetcher called
something that fetched again before it reached `onCancel()`) is called at once.

### `useAsyncPod()` on a server and in `<StrictMode>` {#useasyncpod-server}

No effect runs on a server, so a `useAsyncPod()` with `initialArgs` renders as loading and
fetches nothing there. In `<StrictMode>` development builds React mounts, unmounts and mounts again:
the first request is told `reason.unmounted` and a second one starts. That is React checking your
cleanup; production builds fetch once.

A component that has unmounted fetches nothing more: `.fetch()` on its pod, from a cancel function
or from code that still holds the pod, starts no request, remembers no argument and resolves at
once. If the component comes back (`<StrictMode>`, React 19's `<Activity>`), the request its
leaving cut short starts again with the arguments it had.

## React, servers and tools {#react-and-tools}

### A render React does not commit changes nothing on screen {#uncommitted-renders}

React may render a component and never commit that render: a transition that is waiting for data,
one that a newer update replaces, a component that suspends. `usePodValue()`, `<Satellite>` and the
rows of `<Satellite.Each>` stay subscribed to what the screen was rendered from until React commits
another render, and `useReducerPod()`, `useAsyncPod()` and `useSatellite()` call the function of
the last render that was committed. A click on the screen the user sees runs that screen's code.
A labelled `<Satellite>` reports to DevTools from its commit, under the label on screen.

### `useSyncedPod()` and transitions {#transitions}

`useSyncedPod()` updates its pod during render. If the mirrored value changes inside a transition
(`startTransition`, `useDeferredValue`) that React pauses, the pod already holds the in-progress
value until that render commits or the component renders again. A component that re-renders for
another reason in between can read it early. Notifications are only ever sent at a commit, and a
value whose render is never committed is never sent, to a listener or to DevTools: the next render
that is committed, or the component leaving the screen, puts the pod back to what React last
committed, and whoever last saw that value is not woken. A list is put back row by row: the pod
you hold for a row that the uncommitted render removed is the pod of that row again, with its
listeners. See [`useSyncedPod()`](/learn/react/synced-pod#usesyncedpod).

### `flushSync()` after a write in a transition {#flushsync-after-transition}

A pod written inside `startTransition` and followed at once by `flushSync()` shows its
`usePodValue` readers when `flushSync` returns and a changed row of a long `<Satellite.Each>` a
microtask later, before the browser paints; code that reads the DOM right after `flushSync` sees
the row's old text. On React 19 a changed row is told to render as its item is written, and a row
whose request React keeps for the transition is told again a microtask later: the bindings cannot
render a row synchronously without `react-dom`, which React Native does not have.

### A component inside a row on React 16.8 and 17 {#row-component-old-react}

On React 16.8 and 17, a component inside a row that reads pods itself can render once with the
item gone when one launch, outside an event handler, writes another pod it reads and then removes
the item; the row function itself never does. Those versions render and commit an update made
outside an event at once, one store after another, so such a component's own store renders before
the list has removed its row; batching React's updates would need `react-dom`, which React Native
does not have. React 18 and later batch them. A component that is given what it shows as props
by the row function, and reads no pod itself, renders only with its row, and so never sees its
item missing.

### A hook that creates a pod reads its arguments once {#first-arguments}

`usePod()`, `useRefPod()`, `useReducerPod()` and `useAsyncPod()` read their initial value and
options on the first render only, as `useState` does: `usePod(props.initialText)` captures the first value.
[When the first value changes later](/learn/react/local-state#new-first-value) has the three ways
to follow one.

### No hooks inside `<Satellite>` render functions {#no-hooks}

A `<Satellite>` render function and a `<Satellite.Each>` row function run inside the `Satellite`
component's render, so a hook called there belongs to it and React's lint rule cannot check it. Read
pods with `.get()` there, and render a component for a row that needs hooks.

### What the tools show {#tools}

- Two state-carrying things (pods, computed pods, reducer and async pods) with the same label share
  one entry in the state tree and overwrite each other. Give each its own label.
- A pod appears in the state tree after its first change following `enable()`.
- A reducer pod reset by `restorePods()` sends no action, so its tree entry shows the last
  dispatched state until the next dispatch.
- The tools read your state and never write it: time travel in the extension shows a past state
  and leaves the pods as they are. See [why](/why/trade-offs#read-only-tools).
- A reducer pod or an async pod is named by its own label where it woke a reaction
  (`Counter.count`, `User.data`); with `devtools: false` it is `(unlabelled pod)`.
- An entry of a `Map` is named as code reads it, `Users.get("u1").name`, `Scores.get(42)`, and so
  are `Users.size` and `Users.has("u1")`. A key that has no spelling in JSON (an object, a symbol,
  `undefined`, `null`, `NaN`, a `bigint`) is named by the `Map`'s own path, never by a wrong one.
- A `broadcast()` reports each call. Made in a component's render, it is reported once per render,
  twice under `<StrictMode>` in development and also for a render React never commits: call it in
  the handler or effect where the thing happens. See [`broadcast()`](/reference/devtools#broadcast).

See [Debug with Redux DevTools](/learn/practice/devtools#identify).

### A row pod of a computed list, held where no list shows it {#computed-row-pod}

A row pod that `<Satellite.Each>` handed out for a computed list goes on following its item for as
long as something is subscribed to it, also after the list has left the screen: an editor that was
opened from a row keeps updating. A row pod that is only subscribed to after the last list has left
(a component that mounts later with a pod it kept) is not fed any more: read the computed pod
there.

### How long the state a page was hydrated with is kept {#hydration-state}

A `<Suspense>` part that React hydrates after a pod changed renders what its HTML shows (see
[A part of the page that is hydrated later](/learn/react/server-rendering#late-hydration)). For
that, the values the pods held when hydration started are kept while a hydrated component is on
screen; a `<Satellite.Each>` list counts as one. Once the last one has left, they are held only
weakly, and the browser reclaims them when it wants the memory:

| A part hydrated | Renders |
| :-- | :-- |
| Before the browser reclaims them | What its HTML shows: React keeps that HTML and what the user typed into it |
| After that | The values of now, and React renders the part anew |

On an engine without `WeakRef` the values are let go of as soon as the last hydrated component
leaves. See [why](/why/trade-offs#hydration-state).

### A page with more than one root {#several-roots}

Every root is hydrated from one record of the state: the one the latest `startHydration()`
started, or else the first hydrating render. That is right for roots whose HTML came with the
page, also when one of them is hydrated after another wrote a pod they share. A root whose HTML is
newer (fetched later, or shown by pods made or filled after the page started to hydrate) needs
`startHydration()` right before its `hydrateRoot()`, or React renders it anew. The call starts
over for parts of other roots still waiting, so call it only for newer HTML. Nothing in React
tells the two kinds of root apart. See
[Say where hydration starts](/learn/react/server-rendering#starthydration).

### Module-level pods on the server {#server}

During server rendering, a module-level pod is shared by every request the process handles. Keep
request-specific data in `usePod()` or props, and move server data into client pods with
[`.hydrate()`](/learn/react/server-rendering#hydrate).

### One copy of the library per program {#one-copy}

In Node, `import` and `require` of `rocket-state` load the same copy: an app that imports it next
to a dependency that requires it has one engine, one `restorePods()` and one registry. A bundler
takes the ES modules for both (the `module` condition of the `exports` map), so a bundle holds one
copy too. Two copies can still meet where a tool is told to resolve the package its own way (an
alias to another build, two installed versions): pods of one are not pods of the other, and
`restorePods()` refuses them.

<p class="next">That is the whole site. Start building: <a href="/learn/quickstart">Build something in 5 minutes</a></p>
