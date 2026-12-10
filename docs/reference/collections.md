---
title: rocket-state/collections
description: Reference for enableMapsAndSets and the members of a pod that holds a Map or a Set, in every kind of pod and in Satellite.Each.
---

# `rocket-state/collections`

```ts
import { enableMapsAndSets } from 'rocket-state/collections';
```

In a React app that lists a `Map` or a `Set` with `<Satellite.Each>`, the same switch comes from
the React entry instead:

```ts
import { enableMapsAndSets } from 'rocket-state/collections/react';
```

The types of the members below are exported from `rocket-state`, and those of
`<Satellite.Each>` over a `Map` or a `Set` from `rocket-state/react`: see
[Types](/reference/types#collection-pods).

## `enableMapsAndSets()` {#enablemapsandsets}

```ts
function enableMapsAndSets(): void;
```

Makes the pod of a `Map` or a `Set` a pod of its entries, with the members listed below. Call it
once, before any code reads such a pod; calling it again changes nothing. There is no way to switch
it off.

| Entry | `enableMapsAndSets()` there | Imports React |
| :-- | :-- | :-- |
| `rocket-state/collections` | Gives every kind of pod the members of a `Map` and a `Set` | No |
| `rocket-state/collections/react` | The same, and the rows of [`<Satellite.Each>`](/reference/react#satellite-each-collections) over a `Map` or a `Set` | Yes |

- **Until it is called**, a `Map` and a `Set` are atomic values, as a `Date` is: `get()` and
  `set(value)` read and replace the whole value. `map$.get(key)` and `map$.set(key, value)` throw
  `Rocket State: call enableMapsAndSets() to use a Map or a Set as a pod`, and `has`, `add`,
  `delete`, `clear` and the iterators are no functions. The types offer the members either way:
  they cannot know whether the switch was called.
- **Only an app that imports one of the two entries ships the code.** `rocket-state` does not
  export the switch. See [Bundle size](/why/bundle-size#entry-points).

Learn: [Look things up by key](/learn/state/maps-and-sets#enablemapsandsets).

## Map pods {#map-pods}

`MapPodMembers<Key, Value>`, on a `Pod<Map<Key, Value>>`, with every method of a pod
([`get()`, `peek()`, `onChange()`, `snapshot()`, `restore()`, `reset()`, `hydrate()`,
`readonly()`](/reference/core#methods-of-every-pod)).

| Member | Returns | Description |
| :-- | :-- | :-- |
| `get()` | `Map<Key, Value>` | The whole `Map`. Tracked: its reader runs again at any change |
| `get(key)` | `Pod<Value>` | The pod of the entry `key`: the same pod every time, with child pods to any depth. One of a key that is not there reads `undefined`, and writing it adds the key |
| `peek()` | `Map<Key, Value>` | The whole `Map`, untracked |
| `size` | `number` | The number of entries. Tracked: its reader runs again only when it changes |
| `has(key)` | `boolean` | Whether `key` is there. Tracked: its reader runs again only when the key arrives or leaves |
| `keys()`, `values()`, `entries()`, `[Symbol.iterator]()` | `IterableIterator` | Plain values. Tracked reads of the whole `Map` |
| `forEach(visit, thisArgument?)` | `void` | Calls `visit(value, key, map)` for each entry. A tracked read of the whole `Map` |
| `set(key, value, origin?)` | `this` | Writes one entry, and returns the pod. A function is stored as the entry's value |
| `set(nextValueOrUpdater, origin?)` | `void` | Replaces the whole `Map`, as on every pod; `shouldUpdate` is asked |
| `delete(key, origin?)` | `boolean` | Takes the entry out; `false` when it was not there |
| `clear(origin?)` | `void` | Takes every entry out |

- **Keys are told apart as a `Map` tells them**: `1` is not `'1'`, an object is a key by its
  reference, and `NaN` is a key. An entry is reached by `get(key)` only: `map$.someName` is no
  pod, and the keys `'size'`, `'get'` and `'has'` are entries like any other.
- **`get()` and `get(undefined)` are two calls.** No argument is the whole `Map`; `get(undefined)`
  is the entry of the key `undefined`. Likewise `set(key, value)` with two arguments writes an
  entry, and `set(value)` or `set(value, origin)` the whole value.
- **Copy-on-write.** A write never changes the `Map` the pod was given, nor one it handed out:
  it makes a new `Map` that shares every entry it did not change. The engine's own copy is changed
  in place until a value is handed out, so writes with no read between them copy the `Map` once.
- **An entry pod is typed `Pod<Value>`**, not `Pod<Value | undefined>`, as a list's item is. Its
  value is `undefined` while the key is not there.

### Who a write wakes {#wakes}

| Write | Wakes |
| :-- | :-- |
| One field of one entry, or one entry | The readers of that entry (and of that field), of the whole `Map`, and of the iterators |
| A key that arrives or leaves | Also `size`, and `has(key)` of that key |
| A value equal by `Object.is`, an `add()` of a member that is there, a `delete()` of a key that is not | Nobody |
| A whole new `Map` | The readers of the whole `Map`, of the entries whose value differs, and of the `size` and `has(key)` that changed |
| Many writes in one [launch](/reference/core#launchpods) | Each reader once |

`shouldUpdate` applies to `set(map | updater)` only: not to `set(key, value)`, an entry pod,
`delete`, `add` or `clear`, as it applies to a pod and not to its child pods.
`onChange(listener)` on the `Map` pod is given the `Map` before as the previous value.

## Set pods {#set-pods}

`SetPodMembers<Item>`, on a `Pod<Set<Item>>`, with every method of a pod.

| Member | Returns | Description |
| :-- | :-- | :-- |
| `get()`, `peek()` | `Set<Item>` | The whole `Set`, tracked and untracked |
| `size` | `number` | The number of members. Tracked: its reader runs again only when it changes |
| `has(item)` | `boolean` | Tracked: its reader runs again only when `item` arrives or leaves |
| `keys()`, `values()`, `entries()`, `forEach()`, `[Symbol.iterator]()` | as a `Set`'s | Plain values. Tracked reads of the whole `Set` |
| `add(item, origin?)` | `this` | Adds `item`, and returns the pod |
| `delete(item, origin?)` | `boolean` | Takes `item` out; `false` when it was not there |
| `clear(origin?)` | `void` | Takes every member out |
| `set(nextValueOrUpdater, origin?)` | `void` | Replaces the whole `Set`, as on every pod |

A member has no pod of its own: ask `has(item)`. Items are told apart as a `Set` tells them.

## In every kind of pod {#kinds}

| Pod | What it has of a `Map` or a `Set` |
| :-- | :-- |
| `pod()`, `usePod()`, a child pod of either | Everything above |
| `.readonly()`, a reducer pod, the pods of an async pod | The reads and `get(key)`, which gives read-only entry pods. No `set(key, value)`, `add`, `delete` or `clear`, in the types or at run time |
| A computed pod, `pod(() => ...)` | The same. `get(key)` is a computed pod of the entry, which wakes its readers only when that entry changes |
| A ref pod, `refPod()` or `useRefPod()` | The writes, `peek()`, and `has`, `size` and the iterators as untracked reads. No `get`, so no pod per entry |
| A `Map` that may be `null` or `undefined` | `get(key)` and `set(key, value)` only; writing an entry makes the `Map` |
| A `Set` that may be `null` or `undefined` | Nothing in the types: one value |
| An instance of a class that extends `Map` or `Set` | One value, read with `get()` and replaced with `set(value)`: its private fields could not be copied. The types cannot tell it from a `Map` and offer the members; each throws `Rocket State: an instance of a subclass of Map or Set is one value: read it with get() and replace it with set(value)` |
| A `WeakMap`, a `WeakSet` | One value, as before: neither can be copied, so neither can be written copy-on-write |
| A `Map` typed together with another kind of value (`Map<K, V> \| 'loading'`) | No members in the types. Keep the other kind in a field of its own |

A `Map` or a `Set` inside a plain object or a list is reached as any field is:
`store$.users.get('u1').name.set('Ada')`. A `Map` and a `Set` of another realm (an iframe) are
pods of their entries too, and are copied into this realm's.

## Reset, storage and tools {#more}

- **`entry$.reset()`** puts the entry back as the `Map` the pod was created with has it, or takes
  the key out when that `Map` had none. It writes nothing while the pod holds no `Map`.
- **[`restorePods()`](/reference/core#restorepods)** resets a `Map` pod that was written.
  `{ only: [entry$] }` resets that entry; `{ except: [entry$] }` keeps the whole `Map`, as a pod
  inside a list keeps its whole list.
- **`snapshot()`** is a deep copy, the `Map` and the `Set` included; `restore()` writes it back,
  and entry pods follow their keys.
- **[`persist()`](/reference/core#persist)** stores a `Map` and a `Set` in the form it always
  had (`{ "__type": "Map", "value": [...] }`). An entry pod a component holds stays that key's
  pod when the stored value loads, and an entry reset while it loads keeps what it holds.
- **DevTools and the MCP server** name an entry as code reads it: `Users.get("u1").name`,
  `Scores.get(42)`, `Flags.get(true)`, `Users.size`, `Users.has("u1")`, the key in JSON's
  spelling. A key no text can name (an object, a symbol, `undefined`, `null`, `NaN`, a `bigint`)
  is named by the `Map`'s own path. See [What the tools show](/reference/caveats#tools).

## `<Satellite.Each>` over a `Map` or a `Set`

Needs the switch from `rocket-state/collections/react`. One row per entry in the collection's
order, given `(value$, key)` for a `Map` and `(item$, item)` for a `Set`. See
[`Satellite.Each`](/reference/react#satellite-each-collections).

## Errors {#errors}

| Message | Cause |
| :-- | :-- |
| `Rocket State: call enableMapsAndSets() to use a Map or a Set as a pod` | `map$.get(key)` or `map$.set(key, value)` before the switch; or `<Satellite.Each>` over a `Map` or a `Set` before it |
| `Rocket State: import enableMapsAndSets from 'rocket-state/collections/react' to list a Map or a Set` | `<Satellite.Each>` over a `Map` or a `Set` when the switch came from `rocket-state/collections` |
| `Rocket State: a Set has no entries: use add(item) and delete(item)` | `set$.set(item, value)` on a pod of a `Set` |
| `Rocket State: an instance of a subclass of Map or Set is one value: read it with get() and replace it with set(value)` | `get(key)`, `set(key, value)` or a member of a `Map` used on an instance of a class that extends `Map` or `Set` |

See [Errors and what they mean](/learn/practice/errors#maps-and-sets-switch).

<p class="next">Next <a href="/reference/devtools">rocket-state/devtools</a></p>
