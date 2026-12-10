---
title: Keep state across reloads
description: Save a pod to localStorage, sessionStorage, AsyncStorage or any storage, load it back on start, and know when loading has finished.
---

# Keep state across reloads

<p class="lede">Add one option and a pod loads its saved value on start and saves every change. It works with <code>localStorage</code>, React Native storage, or anything with <code>getItem</code> and <code>setItem</code>.</p>

```ts
import { pod, persist } from 'rocket-state';

const settings$ = pod(
  { theme: 'dark', notifications: true },
  { identify: 'App settings', persist: persist('app-settings') },
);

settings$.theme.set('light');
// localStorage['app-settings'] is now '{"theme":"light","notifications":true}'
```

`persist` is a function you import, so persistence is in your bundle only once you call it. An app that keeps nothing in storage ships none of the code that loads, saves and revives stored values. See [Bundle size](/why/bundle-size#entry-points).

Across a reload, and across a release that adds a setting:

<PersistDiagram />

## `persist()` {#persist}

```ts
pod(initialValue, { persist: persist('key') })
pod(initialValue, { persist: persist({ key: 'key' }) })
pod(initialValue, { persist: persist({ key: 'key', storage }) })
```

The stored value is loaded when the pod is created, and every later change is written back as JSON. `persist` works on root pods created with `pod()` or [`usePod()`](/learn/react/local-state#usepod). A change to any child pod writes the whole root value.

| Form | Storage used |
| :-- | :-- |
| `persist('key')` | `globalThis.localStorage` |
| `persist({ key: 'key' })` | `globalThis.localStorage` |
| `persist({ key: 'key', storage })` | Any `StorageAdapter` |

`localStorage` is looked up when the pod is created, not when the module is imported or `persist()` is called. If it does not exist (server rendering, React Native, Node) or touching it throws (some sandboxed iframes), the pod works normally without storage and reports itself as loaded.

### Storage adapters

A `StorageAdapter` is any object with these methods:

```ts
interface StorageAdapter {
  getItem(key: string): string | null | undefined | Promise<string | null | undefined>;
  setItem(key: string, value: string): unknown;
  removeItem?(key: string): unknown;
}
```

`localStorage`, `sessionStorage` and React Native's `AsyncStorage` fit as they are:

```ts
import { pod, persist } from 'rocket-state';
import AsyncStorage from '@react-native-async-storage/async-storage';

const draft$ = pod({ text: '' }, { persist: persist({ key: 'draft', storage: sessionStorage }) });
const nativeSettings$ = pod({ theme: 'dark' }, { persist: persist({ key: 'settings', storage: AsyncStorage }) });
```

`react-native-mmkv` uses other method names, so it needs a small adapter. Adjust the calls to the MMKV version you use:

```ts
import { MMKV } from 'react-native-mmkv';
import type { StorageAdapter } from 'rocket-state';

const mmkv = new MMKV();

export const mmkvStorage: StorageAdapter = {
  getItem: (key) => mmkv.getString(key),
  setItem: (key, value) => mmkv.set(key, value),
  removeItem: (key) => mmkv.delete(key),
};
```

### `Map`, `Set`, `Date` and `BigInt`

JSON has no `Map`, `Set`, `Date` or `BigInt`, so they are written as tagged objects and revived on load, also when nested inside plain objects or inside each other:

| Value | Stored as |
| :-- | :-- |
| `new Map([['a', 1]])` | `{ "__type": "Map", "value": [["a", 1]] }` |
| `new Set(['x'])` | `{ "__type": "Set", "value": ["x"] }` |
| `new Date(0)` | `{ "__type": "Date", "value": "1970-01-01T00:00:00.000Z" }` |
| `12n` | `{ "__type": "BigInt", "value": "12" }` |

A pod of a `Map` or a `Set` with [a pod per entry](/learn/state/maps-and-sets) is stored the same way. An entry pod a component holds, `users$.get('u1')`, is still the pod of `u1` once the stored `Map` has loaded, so the component shows the stored entry.

An object of your own that happens to have a `__type` field comes back as the plain object it was: it is stored under a tag of its own, so it is never taken for one of the above. A `Date` that is not a date (`new Date(NaN)`) comes back as one.

Data that another program stored under the same key is read as what it is. Only an object with exactly these two keys, whose `__type` is one of these names and whose `value` is what this table shows for it, is turned back into a `Map`, a `Set`, a `Date` or a `BigInt`; a record such as `{ "__type": "Map", "label": "Pickups" }`, `{ "__type": "Date", "value": "next-billing-period" }`, `{ "__type": ["Map"], "value": [] }` or a `Map` tag whose rows have three columns stays a record, as it was stored.

Everything else goes through `JSON.stringify` with its usual rules: class instances lose their prototype and `undefined` object properties are dropped. So a field you clear with `undefined` is back at its default after a reload (the stored object no longer has it, and [the default fills it in](#new-fields)), a `__type` field among them: clear a persisted field with `null`.

### A field added in a later release {#new-fields}

A stored object is laid over the pod's own, field by field, so a setting you add later keeps its default for everyone who has been here before:

```ts
// Stored by last month's release: {"theme":"dark"}
const preferences$ = pod({ theme: 'light', fontSize: 14 }, { persist: persist('preferences') });

preferences$.get(); // { theme: 'dark', fontSize: 14 }
```

This goes one level deep: a stored field is taken whole. If `notifications` was stored as `{ email: false }` and you add `notifications.push` later, give it its default where you read it (`preferences$.notifications.push.get() ?? true`), or add it as a field of its own. Lists, `Map`, `Set` and anything that is not a plain object are taken whole.

What is stored is trusted to have the shape the pod has now. A field you have since removed stays in the stored object, and a value stored under another shape (a number where there is now an object, say) is loaded as it is. When a release changes the shape of what it stores, give the stored value a version and bring an old one up to date as it loads: the [versioned-storage recipe](/recipes/structure#versioned-storage) does that in a storage adapter.

### When storage fails

Storage problems never break the pod; it keeps working on its in-memory value.

- A missing key (`null` or `undefined`) keeps the initial value.
- Corrupt JSON is ignored, and the initial value is kept.
- A `getItem` that throws, or a Promise that rejects, counts as "nothing stored", and what storage holds is left for the next read. A pod reset while that read was under way stores what it holds when the read ends, and after it the first change or reset is stored, also a reset that leaves the pod as it was (a sign-out on a screen that shows the defaults).
- A `setItem` that throws (quota exceeded, say) or returns a rejected Promise is ignored and causes no unhandled rejection. The next change is written as usual, also a change back to the value that failed.
- What `getItem` and `setItem` return is waited for as `await` waits for it: its `then` is read once, and called once.
- A `storage` given to `persist()` that is a getter and throws when it is read (a sandboxed frame that denies `sessionStorage`) leaves the pod in memory, like a missing `localStorage`.
- A value JSON cannot hold (one that [contains itself](/reference/caveats#values-that-contain-themselves), or `undefined` or a symbol in place of the whole value) is kept in memory and not written. Storage keeps what it held before.

### Writes are batched

Saving is an `.onChange()` listener on the pod, so it is batched like any reader: several changes inside one [`launchPods()`](/learn/state/launch-pods#launchpods) produce one `setItem` call. The value freshly loaded from storage is not written straight back.

One write is under way at a time, from the moment `setItem` is called until it has returned (or, for a storage that answers later, until its promise settles). The next waits for it, and the changes made meanwhile go out as one write, the latest. An older value can therefore never land after a newer one, also when `setItem` itself changes the pod (a "save queued" callback that signs out an expired account): that change is the next write, and so is one made by the `toJSON()` of a value as it is turned into text. A pod that is set back to the value the write under way stores writes nothing more once that write has landed; if it failed, the value is written again.

What is saved is the pod's whole value, which is what makes a stored value always consistent with itself. Keep what changes many times a second (a scroll position, a drag) in a pod of its own, or out of storage.

### Other tabs {#tabs}

A pod loads its stored value once, when it is created. A second tab of the app has its own pods, and the tab that writes last decides what is stored. To follow another tab's writes, listen for the browser's `storage` event and load what is stored at that moment:

```ts
window.addEventListener('storage', (event) => {
  if (event.key !== 'app-settings') {
    return;
  }
  // What storage holds now, not what the event carried: events can arrive late and in a
  // bunch, and loading an old one would store it again, over the other tab's newer write
  const stored = localStorage.getItem('app-settings');
  if (stored !== null) {
    settings$.hydrate(JSON.parse(stored));
  }
});
```

(`JSON.parse` is enough for plain values. A pod that holds a `Map`, `Set`, `Date` or `BigInt` stores them tagged, as above.)

## `.isHydrated` {#ishydrated}

```ts
nativeSettings$.isHydrated // ReadonlyPod<boolean>
```

A persisted pod has one extra read-only child pod: `.isHydrated`, which says whether loading from storage has finished.

| Storage | When the stored value is loaded | `.isHydrated` |
| :-- | :-- | :-- |
| Synchronous (`localStorage`, `sessionStorage`, MMKV) | Before `pod()` returns | `true` straight away |
| Promise-returning (`AsyncStorage`) | When the read completes | `false` until then, then `true`, even if the read failed or found nothing |
| None available | Never | `true` straight away |

Wait for it outside React with [`liftoff()`](/learn/state/liftoff#liftoff):

```ts
import { liftoff } from 'rocket-state';

await liftoff(nativeSettings$.isHydrated);
console.log('Loaded theme:', nativeSettings$.theme.get());
```

In React, render a placeholder until it is `true`:

```tsx
import React from 'react';
import { usePodValue } from 'rocket-state/react';

export function SettingsScreen() {
  const isHydrated = usePodValue(nativeSettings$.isHydrated);
  const theme = usePodValue(nativeSettings$.theme);
  if (!isHydrated) return null;
  return <p>Theme: {theme}</p>;
}
```

## Good to know

- **A stored list is loaded by position.** A pod you already hold for a row (`todos$[0]`, taken before an async storage has answered) is the pod of the stored row at that position afterwards. A position the stored list does not reach reads `undefined`.
- **Saving starts once the stored value has loaded.** With async storage that takes a moment. If storage held a value, it is laid over whatever the pod held at that moment (a stored field wins); if it held nothing, changes made meanwhile stay in memory and are saved with the next change. So wait for `.isHydrated` before writing to an `AsyncStorage`-backed pod. A write made by whoever waited (an `.onChange()` listener of `.isHydrated`, say) is stored, and so is one made by a listener of the pod as the stored value comes in (an expired account signed out on sight).
- **A reset is not undone by a stored value that arrives after it.** A pod that `restorePods()` or `.reset()` resets while its stored value is still loading does not load it, and stores what it holds instead: a log out that comes before the stored session has loaded stays a log out, also one made by the storage's own `getItem` before it returns, and also when the read then fails. The same holds for one field: `session$.account.reset()` keeps `account` as it is when the stored value comes in, and the other fields are loaded. If `session` held nothing at the reset (`null`, or no key yet), `account` stays nothing: it is taken out of the stored session. A row of a list is found by its position, also when the stored list is longer. And a pod that the reset left out, with `restorePods({ except: [workspace$.preferences] })`, still loads what was stored for it, also where its parent held nothing at the reset.
- **`restorePods()` writes the initial value back to storage.** Resetting a persisted pod is a normal change, and a pod that holds what it loaded from storage counts as changed. To keep settings on logout, use `restorePods({ except: [settings$] })`; see [`restorePods()`](/learn/state/restore-pods#restorepods). `.isHydrated` is not affected, also when it is listed in `only`: it follows the loading and nothing else.
- **`.reset()` returns to the value the pod was created with**, not to the value loaded from storage.
- **Two pods with the same key** both write to it, and the last write wins, also when they were given the same `persist()` value. Use one pod per key.
- **`isHydrated` is a reserved name on persisted pods only.** A state key called `isHydrated` cannot be reached as a child pod there.
- **During server rendering** there is no `localStorage`, so the server renders the initial value. See [Server rendering and Next.js](/learn/react/server-rendering#hydrate).

**Recipes:** [stored state across releases](/recipes/structure#versioned-storage) (versions, migrations, session and native storage) and [a reducer pod that persists](/recipes/structure#persisted-reducer).

<p class="next">Next <a href="/learn/state/restore">Undo, reset and restore</a></p>
