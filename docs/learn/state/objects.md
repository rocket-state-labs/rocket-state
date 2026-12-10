---
title: Reach into objects
description: Read and write any key of an object pod as a pod of its own, hand out read-only views, and see exactly what an update touches.
---

# Reach into objects

<p class="lede">Every key of an object is a pod of its own. Write one key and only the code that read that key, or an object that contains it, hears about it.</p>

```ts
import { pod, satellite } from 'rocket-state';

const state$ = pod({ user: { name: 'Ada', age: 36 }, theme: 'dark' });

satellite(() => console.log('name:', state$.user.name.get()));
satellite(() => console.log('theme:', state$.theme.get()));
// logs "name: Ada", "theme: dark"

state$.user.name.set('Grace'); // logs "name: Grace" only
state$.theme.set('light'); // logs "theme: light" only
```

## Child pods {#child-pods}

`state$.user` and `state$.user.name` are **child pods**. They have the same methods as the root (`.get()`, `.peek()`, `.set()`, `.onChange()` and the rest) and are typed from your value, so `state$.user.name` is a `Pod<string>`.

```ts
state$.user.get(); // { name: 'Grace', age: 36 }
state$.user.age.set((age) => age + 1);
state$.user.set({ name: 'Linus', age: 54 }); // replace a whole branch
```

A child pod is created the first time you reach it and cached on its parent. `state$.user === state$.user` is `true`, and reaching it again allocates nothing. Keep one in a variable or pass it to a component as a prop; it stays the same pod, also while its key is missing.

### Parents that may be empty

When a parent may be `null` or `undefined`, reading a child gives `undefined` instead of throwing, and the child's type gains `| undefined`. Setting a child creates the parent object:

```ts
const session$ = pod<{ user: { name: string } | null }>({ user: null });

session$.user.name.get(); // undefined (typed string | undefined)
session$.user.name.set('Ada'); // session$.user.get() is now { name: 'Ada' }
```

### Names that are methods

Pod methods and child pods share one namespace: that is what lets you write `state$.user.name.set('Ada')` with no `.child()` or `.prop()` in between. So these names always mean the method:

| Name | Reserved on |
| :-- | :-- |
| `get`, `peek`, `set`, `onChange`, `snapshot`, `restore`, `reset`, `hydrate`, `readonly` | Every pod |
| `push`, `remove` | Array pods, and `null` / `undefined` slots that may become arrays |
| `isHydrated` | Root pods created with `persist` |

A key with one of these names is still in the value; you cannot reach it as a child pod. Read it through `.get()` and write it through the parent:

```ts
const form$ = pod({ reset: false, values: { name: '' } });

form$.reset; // the reset() method, not a pod for the reset key
form$.get().reset; // false
form$.set((previous) => ({ ...previous, reset: true }));
```

On a plain object, `push` and `remove` are ordinary keys. Prefer names that do not collide, such as `shouldReset`.

## `.readonly()` {#readonly}

```ts
const cart$ = pod({ items: [] as string[], total: 0 });

export const cart = cart$.readonly(); // ReadonlyPod<{ items: string[]; total: number }>

export function addItem(item: string, price: number): void {
  cart$.items.push(item);
  cart$.total.set((total) => total + price);
}
```

`.readonly()` returns a view of the same pod: the same value, the same child pods, and the same reactive `.get()`, `.peek()`, `.onChange()` and `.snapshot()`. Readers of the view are told about every change to the pod. The mutation methods are not there at all, at runtime as well as in the types, so other modules can read and watch the state but change it only through the functions you export.

Calling `.readonly()` again returns the same view, and the child pods of a view are views too. It works on any writable pod, including a child pod or a pod holding a number. See [Share state across modules](/learn/practice/modules) for the pattern in a real app.

## How an update travels {#how-an-update-travels}

`state$.user.name.set('Grace')` updates three pods and tells exactly their readers:

1. `state$.user.name` stores `'Grace'`.
2. `state$.user` gets a new object with `name` replaced.
3. `state$` gets a new root object with `user` replaced.

`state$.user.age` and `state$.theme` are not touched, so their readers are not told. The other direction works too: when you replace a parent with `.set()`, each existing child pod whose value really changed (by `Object.is`) is updated and told; the others are left alone.

A pod never changes an object it has handed out. The new objects on the path share every branch the write did not touch. The picture shows which objects are new after the write and which are shared with the old value.

<CopyOnWrite />

```ts
const state$ = pod({ user: { name: 'Ada' }, settings: { theme: 'dark' } });
const before = state$.get();

state$.user.name.set('Grace');
const after = state$.get();

after === before; // false: the root changed
after.user === before.user; // false: user changed
after.settings === before.settings; // true: settings was not touched
before.user.name; // 'Ada': the old value is intact
```

This is copy-on-write. It is why `React.memo`, dependency arrays and `usePodValue(state$.user)` work with no extra code: a changed value always has a new reference, and an unchanged one keeps its old reference. It is also why the old value you kept, for an undo stack or a comparison, never changes under you.

## Good to know

- **Never mutate a value from a pod.** `.get()` returns the stored object itself, for speed. Mutating it changes the stored value without telling anyone and corrupts the old value that other code may still hold.
- **Assigning to a pod throws.** `state$.theme = 'light'` throws `Rocket State: use .set() to change a pod`, and the value is unchanged. (TypeScript rejects the assignment before it runs.)
- **Class instances look like objects to TypeScript** but are stored whole, so their child pods read `undefined`. See [Values a pod stores whole](/learn/state/hold-a-value#atomic-values).
- **A child pod that held a primitive gains child pods** when it receives an object: reach it again through its parent, `state$.slot.field`. A pod you kept in a variable from when the slot held a string, a number or a boolean goes on reading and writing the slot, but has no child pods of its own. Only a root pod created with a primitive stays a leaf.
- **A key the object does not have reads `undefined`**, whatever its name: `counts$.constructor.get()` and `counts$.toString.get()` are `undefined` until you set them, so a word count keyed by any word works.
- **A write copies the object it changes, once until a value is read.** Writes that follow one another with nothing read in between change that one copy. A listener, a component or a persisted pod reads after every launch and makes the next write copy again, so for many writes to one large object or list, use [`launchPods()`](/learn/state/launch-pods#launchpods): the copy is then made once, whoever listens. See [the trade-off](/why/trade-offs#copies).
- **The `.onChange()` of a parent fires for changes beneath it**, with the new and the previous parent object. See [`.onChange()`](/learn/state/react-to-changes#onchange).

<p class="next">Next <a href="/learn/state/lists">Work with lists</a></p>
