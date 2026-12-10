---
title: TypeScript
description: Let the types follow your state, type pods you pass around, and know the few places where the runtime is stricter than the types.
---

# TypeScript

<p class="lede">Write the initial value and let TypeScript work out the rest. This page shows how the types flow, how to type a pod you pass to a component or function, and where to give a type argument yourself.</p>

```ts
import { pod, type Pod, type ReadonlyPod } from 'rocket-state';

interface User {
  id: string;
  name: string;
}

const count$ = pod(0); // Pod<number>
const theme$ = pod<'light' | 'dark'>('light'); // Pod<'light' | 'dark'>
const user$ = pod<User | null>(null); // Pod<User | null>
const tags$ = pod<Set<string>>(new Set()); // Pod<Set<string>>

const userName$ = user$.name; // Pod<string | undefined>: the parent may be null

export function describeUser(source$: ReadonlyPod<User | null>): string {
  return source$.get()?.name ?? 'Nobody';
}

describeUser(user$); // a writable pod is accepted where a read-only one is asked for
```

A pod (a reactive value) is typed from the value you create it with. Every key of an object becomes a
child pod with its own type, all the way down, so `user$.name.set(42)` is a compile error.

<TypeFlowDiagram />

The types are part of what is tested: every sample on this site is compiled against the library, and
the package's types are resolved under `bundler`, `node16` and `node10`, from an ES module and from
CommonJS, on every change.

## `Pod<T>` {#pod-type}

`pod(value)` returns a `Pod<T>`: the read and write methods, plus one child pod per key.

```ts
type Pod<T> = WritablePodMethods<T> & PodChildren<T>;
```

| `T` holds | Children of `Pod<T>` |
| :-- | :-- |
| A plain object | One `Pod` per key: `settings$.theme` is `Pod<string>` |
| An array | `list$[0]` is `Pod<Item>`, `list$.length` is `ReadonlyPod<number>`, plus `.push()` and `.remove()` |
| A tuple | Each position has its own type: for `pod<[number, string]>`, `pair$[0]` is `Pod<number>` and `pair$[1]` is `Pod<string>` |
| A `Map` | `users$.get(id)` is `Pod<User>`, plus `has`, `size`, `set(key, value)`, `delete`, `clear` and the iterators, once the app calls [`enableMapsAndSets()`](/learn/state/maps-and-sets#enablemapsandsets) |
| A `Set` | `has`, `size`, `add`, `delete`, `clear` and the iterators, with the same switch |
| A string, number, boolean, `Date`, function, ... | None. Replace the value with `.set()` |

```ts
const cart$ = pod({ items: [{ name: 'Fuel', quantity: 1 }], coupon: '' });

cart$.items[0].quantity.set(2); // Pod<number>
cart$.items.push({ name: 'Oxidizer', quantity: 1 }); // checked against the item type
const itemCount = cart$.items.length.get(); // number
```

### When to write the type yourself

`pod()` infers `T` from the initial value. Give it a type argument when the initial value says less
than the pod will hold:

| Initial value | Inferred | Write instead |
| :-- | :-- | :-- |
| `null` | `Pod<null>` | `pod<User \| null>(null)` |
| `[]` | `Pod<never[]>` | `pod<string[]>([])` |
| `new Set()` | `Pod<Set<unknown>>` | `pod<Set<string>>(new Set())` |
| `'light'` | `Pod<string>` | `pod<'light' \| 'dark'>('light')` |

A type argument also works on a computed pod: `pod<number>(() => count$.get() * 2)` is a
`ComputedPod<number>`. `usePod()` from `rocket-state/react` has the same overloads as `pod()`.

## `ReadonlyPod<T>` {#readonlypod-type}

`ReadonlyPod<T>` has `.get()`, `.peek()`, `.onChange()` and `.snapshot()`, and read-only child pods.
It is what `.readonly()` returns, what `useSyncedPod()` returns, and the right type for any parameter
or prop that only reads.

```tsx
import React from 'react';
import { pod, type ReadonlyPod } from 'rocket-state';
import { usePodValue } from 'rocket-state/react';

interface Profile {
  name: string;
  avatarUrl: string;
}

const profile$ = pod<Profile>({ name: 'Ada', avatarUrl: '/ada.png' });

function Avatar({ profile$ }: { profile$: ReadonlyPod<Profile> }) {
  const avatarUrl = usePodValue(profile$.avatarUrl);
  return <img src={avatarUrl} alt="" />;
}

export function Header() {
  return <Avatar profile$={profile$} />; // Pod<Profile> is assignable to ReadonlyPod<Profile>
}
```

Accepting `ReadonlyPod<T>` tells the reader of the component that it never writes, and lets callers
pass a writable pod, a `.readonly()` view, or a child of either. Ask for `Pod<T>` only when the
component writes.

## Computed, persisted and ref pods {#computed-and-persisted-pods}

| Created with | Type | What it adds or leaves out |
| :-- | :-- | :-- |
| `pod(() => ...)` | `ComputedPod<T>` | `.get()`, `.peek()`, `.onChange()`, `.snapshot()`, and a computed pod for each key. No write methods |
| `pod(value, { persist: persist(key) })` | `PersistedPod<T>` | Everything `Pod<T>` has, plus `.isHydrated: ReadonlyPod<boolean>` |
| `refPod(value)`, `useRefPod(value)` | `RefPod<T>` | Everything `Pod<T>` has but `.get()`; each key is a `RefPod` too. With `persist`, `PersistedRefPod<T>` |

```ts
import { persist, pod, type ComputedPod } from 'rocket-state';

const price$ = pod(10);
const quantity$ = pod(2);
const total$: ComputedPod<number> = pod(() => price$.get() * quantity$.get());

const settings$ = pod({ theme: 'dark' }, { persist: persist('settings') }); // PersistedPod<{ theme: string }>
const isLoaded = settings$.isHydrated.get(); // boolean
```

A `ComputedPod<T>` is a `ReadonlyPod<T>`: each key of an object or array it holds is a computed
pod (`summary$.total` is a `ComputedPod<number>`), and it can be passed wherever a read-only pod is
expected.

A `RefPod<T>` is not: having no `.get()`, it is neither a `Pod<T>`, a `ReadonlyPod<T>` nor a
`PodSource<T>` (below), so `usePodValue()`, `<Satellite>` and `liftoff()` refuse it. Its
`.readonly()` view is a `ReadonlyRefPod<T>`. See [Remember a value without re-rendering](/learn/react/ref-pod#which).

## `PodSource<T>`

`PodSource<T>` is anything that yields a value reactively: a pod of any kind but a ref pod, or a function that
reads pods. `usePodValue()`, `liftoff()` and `<Satellite>` accept one, and your own helpers can too.

```ts
type PodSource<T> = ReadonlyPodMethods<T> | (() => T);
```

```ts
import { liftoff, pod, type PodSource } from 'rocket-state';

const user$ = pod<{ name: string } | null>(null);

export function waitForName(source: PodSource<string | undefined>): Promise<string> {
  return liftoff(source);
}

waitForName(user$.name); // a pod
waitForName(() => user$.name.get()?.trim()); // a selector
```

`liftoff()` returns `Promise<Awaited<Truthy<T>>>`: `null`, `undefined` and `false` are removed from
the type of the value it resolves with, and a pod that holds a promise resolves with what that
promise resolves with, as a promise does.

## Nullable parents

When a parent value may be `null` or `undefined`, its children gain `undefined`. That is
`ChildValue<Parent, Child>`:

```ts
type ChildValue<Parent, Child> = [Parent] extends [NonNullable<Parent>] ? Child : Child | undefined;
```

```ts
const session$ = pod<{ user: { name: string } | null }>({ user: null });

session$.user.name.get(); // string | undefined, and undefined at runtime while user is null
```

Reading a child of an empty parent is safe at runtime: it yields `undefined`.

## Class instances

Only plain objects and arrays have child pods. A class instance is stored whole, like a `Date` or a
`Map`: TypeScript cannot tell one from a plain object, so the types still offer child pods, and the
runtime is the stricter of the two.

```ts
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}

const shape$ = pod({ origin: new Point(0, 0) });

shape$.origin.x.get(); // compiles, and reads undefined: a Point is stored whole
shape$.origin.set(new Point(9, 0)); // the way to change it
```

`shape$.origin.x.set(9)` compiles too, and throws
[`atomic values have no child pods`](/learn/practice/errors#atomic-values). Store plain data
(`{ x: 0, y: 0 }`) when you want a pod per field; [Values a pod stores whole](/learn/state/hold-a-value#atomic-values)
has the full example.

## Async pods

`asyncPod()` takes its types from the fetcher. Type the fetcher's parameters and return value, and
everything else follows.

```ts
import { asyncPod, type AsyncPod } from 'rocket-state/async';

interface Post {
  id: string;
  title: string;
}

async function fetchPosts(userId: string, page: number): Promise<Post[]> {
  const response = await fetch(`/api/users/${userId}/posts?page=${page}`);
  return response.json();
}

export const posts$: AsyncPod<Post[], [userId: string, page: number]> = asyncPod(fetchPosts, {
  initialArgs: ['ada', 1], // checked against the fetcher's parameters
});

posts$.fetch(undefined, 2); // fetch(...args: Partial<Args>): every argument is optional
posts$.data.get(); // Post[] | undefined
```

- `data` is `ReadonlyPod<Data | undefined>` whether or not you give `initialData`. Handle the
  `undefined` case, or read with `?? fallback`.
- `error` is `ReadonlyPod<unknown>`: a fetcher can reject with anything. Narrow it before use.
- `.fetch()` takes `Partial<Args>`, because a missing or `undefined` argument keeps the value
  remembered for that position.

## Reducer pods

Type the reducer, and `reducerPod()` infers the state and the action. A union of action objects
keeps `dispatch()` honest:

```ts
import { reducerPod, type ReducerPod } from 'rocket-state/reducer';

interface Counter {
  count: number;
}

type CounterAction = { type: 'increment' } | { type: 'set'; value: number };

function counterReducer(state: Counter, action: CounterAction): Counter {
  switch (action.type) {
    case 'increment':
      return { count: state.count + 1 };
    case 'set':
      return { count: action.value };
  }
}

export const counter$: ReducerPod<Counter, CounterAction> = reducerPod(counterReducer, { count: 0 });

counter$.dispatch((type) => ({ type: type.set, value: 10 }));
counter$.dispatch((type) => ({ type: type.set })); // compile error: value is missing
counter$.count.get(); // number: a reducer pod is a ReadonlyPod with dispatch()
```

A payload written as a literal needs nothing extra (`{ type: type.setTheme, theme: 'dark' }` where `theme` is `'light' | 'dark'`), and a field the action does not have is an error that names it. A helper that is generic over the action can pass one on:

```ts
function dispatchLater<State, Action>(pod$: ReducerPod<State, Action>, action: Action): () => void {
  return () => pod$.dispatch(() => action);
}
```

`middleware` functions are typed from the same reducer: `(action: CounterAction, previousState: Counter, nextState: Counter) => void`.

## Generic helpers and strict flags {#generic-helpers}

`Pod<T>` works out its child pods from `T`. Where `T` is still a type parameter, TypeScript cannot do that yet, so a helper that is generic over the whole value has the methods and no child pods:

```ts
// `target$.name` is not there: T is not known yet
function rename<T extends { name: string }>(target$: Pod<T>, name: string): void {
  target$.set({ ...target$.peek(), name });
}

// Ask for the pod you need instead: any pod of a string fits
function renameField(name$: Pod<string>, name: string): void {
  name$.set(name);
}

renameField(user$.name, 'Ada');
```

A generic list component is the same: take `ReadonlyPod<Item[]>` and a function from an item pod to what it shows, or the field's pod itself.

| Your setting or type | What to expect |
| :-- | :-- |
| `noUncheckedIndexedAccess` | `todos$[0]` is typed `Pod<Todo> \| undefined`, as every indexed read is under that flag. At run time a position always gives a pod, so `todos$[0]!.title.get()` is right, and inside `<Satellite.Each>` you are handed the item pod and need no index |
| `exactOptionalPropertyTypes` | Every option takes `undefined`: `pod(0, { identify: maybeLabel })` compiles |
| `Record<string, T>` | `scores$.ada` is typed `Pod<T>` although the key may be missing, as `scores.ada` is typed `T`. Type the record `Record<string, T \| undefined>` when keys come and go |
| A union of object shapes | The pod has a child pod for each key every member has. Read a member's own key from the value: `const shape = shape$.get(); if (shape.kind === 'circle') shape.radius` |
| A key named like a method of every object (`toString`, `constructor`) | It is typed as that method. Reach it with a string that is not a literal, `state$[key as string]`, or keep such keys behind a prefix |

Your editor may show `WritablePodMethods<string>` where this page says `Pod<string>`, and `ReadonlyPodMethods<number>` for `ReadonlyPod<number>`: for a value without child pods they are the same type, and TypeScript prints the shorter one.

## Where the runtime is stricter than the types {#stricter}

TypeScript describes shapes; a few rules are about values, which it cannot see. Each of these
compiles, and the runtime tells you at once:

| This compiles | At run time | Write instead |
| :-- | :-- | :-- |
| `shape$.origin.x.set(9)`, where `origin` is a class instance | Throws [`atomic values have no child pods`](/learn/practice/errors#atomic-values) | `shape$.origin.set(new Point(9, 0))`, or store plain data |
| `const { set } = count$; set(1)` | Throws a `TypeError`: [a method is called on its pod](/learn/practice/errors#detached-method) | `count$.set(1)` |
| `session$.user.name.set('Ada')` while `user` is `null` | `user` becomes `{ name: 'Ada' }`, which may not be a whole `User` | `session$.user.set({ id, name: 'Ada' })` |
| `mixed$.value`, on `pod<number \| { value: number }>(0)` | A pod created with a number, string or boolean is made without child pods, and gains none when it later holds an object | Create it with an object or `null`: `pod<{ value: number } \| null>(null)` |
| `shape$.origin.x.get()`, where `origin` is a class instance | Reads `undefined`: a class instance is stored whole | `shape$.origin.get().x` |

And three that used to compile and now do not, because the types learned what the runtime does:

| This is a type error | Why | Write instead |
| :-- | :-- | :-- |
| `form$.reset.get()`, for a field of your state called `reset` | `form$.reset` is the method: methods and fields share one namespace, and a field named like a [method every pod has](/reference/caveats#reserved-names) has no child pod | `form$.get().reset` |
| `state$[metadata]`, for a field named by a symbol | A pod does not look inside a symbol's name | `state$.get()[metadata]` |
| `const length: number = rows$.length.get()`, on `pod<Row[] \| null>(null)` | While there is no list, `length` and every item read `undefined` | `rows$.length.get() ?? 0` |

Every exported type is listed on [Types](/reference/types).

<p class="next">Next <a href="/learn/practice/testing">Test your state</a></p>
