---
name: rocket-state
description: Write, review, debug or migrate code that uses Rocket State's own reactive state engine for TypeScript and React (pod, satellite, launchPods, usePodValue, Satellite.Each, asyncPod, reducerPod). Use whenever a file imports from 'rocket-state' or its engine entries, or the user asks for state management in a project that has it installed. Rocket State is first an MCP server that shows a coding agent the state of any library, so a project whose only imports are 'rocket-state/adapters...' keeps its state in Redux, Zustand, MobX or another library and needs only the rocket-state-mcp skill.
---

# Rocket State

Rocket State is two things in one package. First, an MCP server (`npx rocket-state mcp`) that
shows a coding agent the state of a running app, whatever library holds it: Redux, Zustand, MobX,
Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query and React's own hooks each report to it
through an adapter of one call. Second, its own state engine, built around that server, which this
file is about.

In the engine, state lives in **pods**. Code that reads a pod with `.get()` is re-run when that pod
changes, and only then. There are no selectors to memoize, no dependency arrays, no providers and
no store. Every labelled write says what it woke up, and who made it once it is given an `origin`, to Redux
DevTools and to the server.

**No pods in the project?** If its only imports are `rocket-state/adapters` and
`rocket-state/adapters/<library>`, its state lives in that library and Rocket State only shows it
to the MCP server. Keep the state there and write it as that library expects: do not move it into
pods unless the user asks. Connecting a store and reading it are in the `rocket-state-mcp` skill,
and each library's own pages are under <https://rocket-state.com/libraries/>; the rest of this file
is about pods. An app may have both: a store of another library and pods, reporting to one session.

Every sample below type-checks against the library. When this file and the installed version
disagree, the installed types win: `node_modules/rocket-state/dist/*.d.ts`.

## Import paths

| Import | Gives you | Needs React |
| :-- | :-- | :-- |
| `rocket-state` | `pod`, `refPod`, `satellite`, `liftoff`, `launchPods`, `restorePods`, `origin`, `persist`, every type | no |
| `rocket-state/react` | `usePodValue`, `usePod`, `useRefPod`, `useReducerPod`, `useAsyncPod`, `useSyncedPod`, `useSatellite`, `Satellite` (with `Satellite.Each`), `startHydration` | yes, 16.8 to 19 |
| `rocket-state/async` | `asyncPod`, `onCancel` | no |
| `rocket-state/reducer` | `reducerPod` | no |
| `rocket-state/devtools` | `rocketStateReduxDevTools`, `broadcast` | no |
| `rocket-state/collections` | `enableMapsAndSets`: the pod of a `Map` or a `Set` becomes a pod of its entries | no |
| `rocket-state/collections/react` | `enableMapsAndSets`, which also lets `<Satellite.Each>` list a `Map` or a `Set` | yes |
| `rocket-state/adapters`, and `/redux`, `/zustand`, `/mobx`, `/valtio`, `/jotai`, `/recoil`, `/legend-state`, `/xstate`, `/tanstack-query`, `/react` under it | `rocketStateMcp`, `reportStore`, `reportErrors` and one adapter per library: state kept in another library, shown to the MCP server (see the `rocket-state-mcp` skill) | `/recoil` and `/react` only |

There is no default export and no provider component. Name pod variables with a trailing `$`.

## The rules that everything follows from

1. **A pod holds a value.** `pod(value)` creates one, at module level (shared) or with `usePod` (one
   per component).
2. **Every key is a pod.** For an object or array, `state$.user.name` and `state$.items[0]` are pods
   too, created on first access and always the same object afterwards.
3. **`.get()` reads and subscribes; `.peek()` only reads.** Inside a satellite, a computed pod, a
   `usePodValue` selector or a `<Satellite>`, a `.get()` makes that code depend on that pod.
4. **Writes are method calls on the pod.** `state$.user.name.set('Ada')`. Never assign
   (`state$.user.name = 'Ada'` throws) and never mutate a value you read: values are immutable
   snapshots, and a write gives every changed object a new reference.
5. **Subscribe as deep as you read.** `state$.user.name.get()` re-runs for the name only.
   `state$.get().user.name` re-runs for any change anywhere in `state$`.
6. **Methods are called on the pod.** `const { get } = state$` and then `get()` throws.
7. **A function passed to `pod()` makes a computed pod**: lazy, cached, read-only, recalculated
   when what it read changed.
8. **A launch groups writes.** Reactions run once, after the outermost `launchPods()` returns.

## Core: `rocket-state`

```ts
import { pod, satellite, launchPods, liftoff, restorePods } from 'rocket-state';

const cart$ = pod({ items: [{ id: 1, name: 'Fuel', quantity: 2, price: 10 }], coupon: '' });

// Read
cart$.items[0].quantity.get(); // 2, and subscribes when called inside a reaction
cart$.coupon.peek(); // '', never subscribes
cart$.items.length.get(); // 1

// Write: a value, or a function of the previous value
cart$.coupon.set('SPRING');
cart$.items[0].quantity.set((quantity) => quantity + 1);
cart$.items.push({ id: 2, name: 'Oxygen', quantity: 1, price: 30 });
cart$.items.remove((item) => item.quantity === 0); // returns the removed items

// Derive: a computed pod. Each of its fields is a pod too.
const summary$ = pod(() => {
  const items = cart$.items.get();
  return {
    total: items.reduce((sum, item) => sum + item.quantity * item.price, 0),
    count: items.length,
  };
});
summary$.total.get(); // 60. Readers of `total` are not woken when only `count` changes

// React: runs now, and again when a pod it read with .get() changes.
// Returns a pair: stop it, and start it again (each does nothing when called twice in a row)
const [stop, start] = satellite(() => {
  console.log('total is', summary$.total.get());
  return () => {
    /* optional cleanup, before the next run and on disconnect */
  };
});

// Group writes: the satellite above runs once for both
launchPods(() => {
  cart$.coupon.set('');
  cart$.items[0].quantity.set(5);
});

// Listen without tracking a whole function. Also a pair: stop listening, listen again
const [unsubscribe, subscribe] = cart$.coupon.onChange((coupon, previousCoupon) => {
  console.log(previousCoupon, '->', coupon);
});

// Wait until something is truthy, once: a promise...
void liftoff(() => summary$.count.get() > 0).then(() => console.log('cart has items'));
// ...or a callback, which returns a pair: cancel the wait, and `land` to wait once more
const [cancel, land] = liftoff(
  () => summary$.count.get() > 10,
  () => console.log('a large cart'),
);

// Undo and reset
const saved = cart$.snapshot(); // a deep copy
cart$.restore(saved); // back to that copy
cart$.reset(); // back to the value it was created with
restorePods(); // every changed pod in the app, in one launch
restorePods({ except: [cart$] });

stop();
unsubscribe();
```

Pod methods: `get`, `peek`, `set`, `onChange`, `snapshot`, `restore`, `reset`, `hydrate`,
`readonly`; lists add `push`, `remove` and `length`. Those names are reserved: a key called `get`
is read with `state$.get().get`.

- `pod(value, shouldUpdate)` or `pod(value, { shouldUpdate, identify, persist, restorable })`, where
  `persist` is what `persist('key')` returns.
  `shouldUpdate(next, previous)` returns `true` to **apply** an update.
- `state$.readonly()` is the same pod without write methods. Export that when other modules must
  not write. A read-only pod's write methods are `undefined` (test `view$.set === undefined`, not
  `'set' in view$`, which is `true`).
- `Date`, `Map`, `Set`, `RegExp`, `Promise` and class instances are stored whole: they have no child
  pods. Replace them: `tags$.set((previous) => new Set(previous).add('new'))`.
- A computed pod has no write methods, and neither has anything derived from it.

## A value read without subscribing, for good: `refPod` / `useRefPod`

```tsx
import React, { useEffect } from 'react';
import { pod, refPod, satellite } from 'rocket-state';
import { useRefPod } from 'rocket-state/react';

// A module value no reader may follow: a satellite reads it and is never re-run by it
const query$ = pod('');
const accessToken$ = refPod('');
satellite(() => {
  const query = query$.get(); // re-runs for a new query
  void fetch(`/search?q=${query}`, { headers: { authorization: accessToken$.peek() } }); // not for a token
});

// In a component: the useRef of pods. Writing it renders nothing
export function Ticker({ onTick }: { onTick: () => void }) {
  const onTick$ = useRefPod(onTick); // a function given to refPod/useRefPod is the value it holds
  useEffect(() => {
    onTick$.set(() => onTick); // .set(fn) is an UPDATER: return the callback from one
  });
  useEffect(() => {
    const timer = setInterval(() => onTick$.peek()(), 1000);
    return () => clearInterval(timer);
  }, [onTick$]);
  return null;
}
```

- A ref pod has every method and child pod of a pod but `.get()` (not in the types, `undefined` at
  run time, at every depth). Read it with `.peek()`. `.onChange()`, `persist`, `identify`,
  `restorePods()` and `.reset()` all work.
- **The callback rule**: `.set(fn)` calls `fn` as an updater, on a ref pod as on every pod.
  `onSave$.set(onSave)` compiles and calls `onSave`; write `onSave$.set(() => onSave)`.
- `usePodValue()`, `<Satellite>`, `<Satellite.Each>` and `liftoff()` do not take a ref pod. If
  anything should show or follow the value, use a plain pod and `.peek()` where needed.
- `useRefPod()` is owned by its component like `usePod()`: made once, left out of a bare
  `restorePods()`. Write it in an effect or a handler, not during render.

## Records by id and sets of ids: `Map` and `Set` pods

```tsx
import React from 'react';
import { pod } from 'rocket-state';
import { enableMapsAndSets } from 'rocket-state/collections/react'; // 'rocket-state/collections' without React
import { Satellite } from 'rocket-state/react';

enableMapsAndSets(); // ONCE, at startup, before any Map or Set pod is read

interface User {
  name: string;
  online: boolean;
}

const users$ = pod(new Map<string, User>([['u1', { name: 'Ada', online: true }]]));
const selected$ = pod(new Set<string>());

users$.get('u1').name.set('Ada Lovelace'); // get(key) is the entry's pod; get() is the whole Map
users$.set('u2', { name: 'Grace', online: false }); // write one entry
users$.delete('u2');
selected$.add('u1');

// One row per entry; only the row whose entry changed renders
export function UserList() {
  return (
    <ul>
      <Satellite.Each pod={users$}>
        {(user$, id) => (
          <li>
            <Satellite>{() => (selected$.has(id) ? '* ' : '')}</Satellite>
            <Satellite>{user$.name}</Satellite>
          </li>
        )}
      </Satellite.Each>
    </ul>
  );
}
```

- `has(key)` and `size` are tracked: a reader of `has(id)` re-runs only when `id` arrives or
  leaves, a reader of `size` only when the count changes. `keys()`, `values()`, `entries()`,
  `forEach()` and `for...of` are tracked reads of the whole value. `size` is a number, not a pod.
- A `Set` has `add`, `delete`, `clear`, `has`, `size` and the iterators, and no pod per member.
  `<Satellite.Each>` over a `Set` gives `(item$, item)`, with a read-only `item$`.
- Writes are copy-on-write: the `Map` given to the pod and every `Map` handed out never change.
- Read-only views, reducer pods, async pods and computed pods have the reads and `get(key)`, no
  writes. A ref pod has the writes and untracked reads, and no `get`.
- Still one value: a subclass of `Map` or `Set`, a `WeakMap`, a `WeakSet`. A `Map | null` offers
  only `get(key)` and `set(key, value)`; start from an empty `Map` instead.
- Prefer a plain object for a fixed set of named fields, and a list for things shown in an order
  the user sorts and pages.

## React: `rocket-state/react`

```tsx
import React from 'react';
import { pod, type Pod } from 'rocket-state';
import { Satellite, usePod, usePodValue, useSatellite } from 'rocket-state/react';

interface Todo {
  id: number;
  text: string;
  done: boolean;
}
const todos$ = pod<Todo[]>([{ id: 1, text: 'Fuel', done: false }]);
const filter$ = pod<'all' | 'open'>('all');
// A computed list goes into <Satellite.Each> like any other
const shown$ = pod(() => todos$.get().filter((todo) => filter$.get() === 'all' || !todo.done));

// 1. Read a pod: this component re-renders when the count changes, and for nothing else
function Count() {
  const count = usePodValue(todos$.length);
  return <p>{count} todos</p>;
}

// 2. Read a derived value: re-renders only when the RESULT changes
function OpenCount() {
  const open = usePodValue(() => todos$.get().filter((todo) => !todo.done).length);
  return <p>{open} open</p>;
}

// 3. A list: a row renders again only when its own item (or another pod it read) changes.
//    The row function receives the item's POD. `.get()` calls inside it are tracked.
function TodoList() {
  return (
    <ul>
      <Satellite.Each pod={shown$} keyExtractor={(todo) => todo.id}>
        {(todo$) => (
          <li>
            {todo$.text.get()} {todo$.done.get() ? '(done)' : ''}
          </li>
        )}
      </Satellite.Each>
    </ul>
  );
}

// 4. One piece of a component: only the <Satellite> re-renders
function Header() {
  return (
    <h1>
      Todos: <Satellite>{todos$.length}</Satellite>
      <Satellite>{() => (filter$.get() === 'open' ? ' (open only)' : '')}</Satellite>
    </h1>
  );
}

// 5. State owned by one component, and an effect that follows pods
function NewTodo({ list$ }: { list$: Pod<Todo[]> }) {
  const draft$ = usePod({ text: '' });
  useSatellite(() => {
    document.title = draft$.text.get() || 'Todos';
  });
  const text = usePodValue(draft$.text);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        list$.push({ id: Date.now(), text: draft$.text.peek(), done: false });
        draft$.text.set('');
      }}
    >
      <input value={text} onChange={(event) => draft$.text.set(event.target.value)} />
    </form>
  );
}

export function App() {
  return (
    <>
      <Header />
      <Count />
      <OpenCount />
      <TodoList />
      <NewTodo list$={todos$} />
    </>
  );
}
```

- **A `.get()` in a plain component body subscribes to nothing.** In a component, read through
  `usePodValue(...)`, or inside `<Satellite>{() => ...}</Satellite>`, or inside a `<Satellite.Each>`
  row function. In event handlers and effects use `.peek()`.
- `usePodValue(source, isEqual)` or `usePodValue(source, { isEqual, identify })`: give `isEqual` when
  a selector returns a new object or array every time.
- `usePod(value)` is `pod(value)` owned by the component; `usePod(() => ...)` is a computed pod.
  `useSyncedPod(value)` mirrors a prop or another hook's value into a read-only pod.
- `<Satellite.Each pod keyExtractor>`: declare the row function as `(item$)` only. Declaring
  `(item$, index)` re-renders rows when their position shifts. Rows of a read-only or computed list
  receive read-only pods.
- **A row that depends on a pod outside its item** (the selected id, say) re-renders for every
  change of that pod when it reads it directly. To re-render only the rows it affects, give the
  row a component that reads a selector: `usePodValue(() => selectedId$.get() === item$.id.get())`
  re-renders when that boolean flips, and for nothing else.
- No provider and no context. Pass pods as props (`Pod<T>` to write, `ReadonlyPod<T>` to read) or
  import them from a module.
- Tests without Testing Library: render with `createRoot` inside `act` from `react`, and set
  `globalThis.IS_REACT_ACT_ENVIRONMENT = true`.

## Async: `rocket-state/async`

```ts
import { asyncPod, onCancel } from 'rocket-state/async';

interface User {
  id: string;
  name: string;
}

const user$ = asyncPod(
  async (id: string): Promise<User> => {
    const controller = new AbortController();
    // Before the first await: how to stop this request when it is replaced or cancelled
    onCancel(() => controller.abort());
    const response = await fetch(`/api/users/${id}`, { signal: controller.signal });
    return (await response.json()) as User;
  },
  { initialArgs: ['user-1'] }, // fetches at once; leave it out to stay idle until .fetch()
);

user$.isLoading.get(); // true while a request is in flight
user$.data.get(); // User | undefined: the latest successful result
user$.data.name.get(); // child pods work on the result
user$.error.get(); // the latest rejection (never undefined after a failure), cleared on success
user$.isReady.get(); // true once a request has succeeded

void user$.fetch('user-2'); // new arguments, remembered
void user$.refetch(); // same arguments again
user$.cancel();
```

- One async pod is one request slot: only the newest request writes. `.fetch()` and `.refetch()`
  return promises that never reject; read `user$.error`.
- There is no cache by key, no retry and no polling built in: build them from `asyncPod`,
  `satellite` and timers, or keep a server-state library next to it.
- In a component: `useAsyncPod(fetcher, options)` fetches on mount and cancels on unmount.
- Loading is state you read (`isLoading`), not Suspense.

## Reducers: `rocket-state/reducer`

```ts
import { reducerPod } from 'rocket-state/reducer';

type CounterAction = { type: 'INCREMENT' } | { type: 'SET'; value: number };

const counter$ = reducerPod(
  (state: { count: number }, action: CounterAction) => {
    switch (action.type) {
      case 'INCREMENT':
        return { count: state.count + 1 };
      case 'SET':
        return { count: action.value };
    }
  },
  { count: 0 },
);

// dispatch takes a FUNCTION that returns the action; `type.NAME` is the string 'NAME'
counter$.dispatch((type) => ({ type: type.INCREMENT }));
counter$.dispatch((type) => ({ type: type.SET, value: 10 }));

counter$.count.get(); // 10: the state is a read-only pod with child pods
```

- `dispatch({ type: 'INCREMENT' })` throws: it takes a function. An existing action creator works:
  `app$.dispatch(() => todoAdded(todo))`, also with a Redux Toolkit slice reducer.
- The action is checked as you write it: a missing field, a field of the wrong type, and a field
  the action does not have are all compile errors. A reducer may not dispatch (it throws).
- A reducer pod has no `.set()`. Middleware: `{ middleware: [(action, previous, next) => ...] }`
  runs after each dispatch and only observes.
- A reducer pod has no `persist` option. To keep its state: start it from a persisted pod's value
  and write each new state back in middleware
  (`recipes/patterns/persisted-reducer.ts` in the repository).
- In a component: `useReducerPod(reducer, initialState, options)`.

## Persistence

```ts
import { liftoff, persist, pod } from 'rocket-state';

const settings$ = pod({ theme: 'light', fontSize: 14 }, { persist: persist('settings') });
// or: { persist: persist({ key: 'settings', storage: AsyncStorage }) }  (getItem / setItem, sync or async)

settings$.isHydrated.get(); // false until an async storage has answered
void liftoff(settings$.isHydrated).then(() => console.log('loaded'));
```

`persist` is imported and called: the option takes nothing else, so `persist: 'settings'` is a
compile error and throws when the code runs. An app that never calls `persist()` ships no
persistence code. Stored values are laid over the pod's value at the top level, so a field added
in a later release keeps its default. `Map`, `Set` and `Date` survive the round trip.

## Name things, so people and agents can see them

```ts
import { origin, pod, satellite } from 'rocket-state';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

// Behind a build-time check, so a production build carries none of it
if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ mcp: {} }); // Redux DevTools, and the MCP server for agents
}

const cart$ = pod({ items: 0 }, { identify: 'Cart' });
satellite(() => void cart$.items.get(), { identify: 'Save cart' });

// The last argument of any write says where it came from
cart$.items.set(1, origin('AddToCartButton'));
```

The type of what `origin()` returns is `Origin` (`import type { Origin } from 'rocket-state'`),
for a function that takes one and passes it on.

Only things created with `identify` are reported. Give every pod that matters a label and every
write that matters an `origin`: it costs nothing when the bridge is off, and it is what lets
`npx rocket-state mcp` show an agent what changed, who changed it and what that woke up (see the
`rocket-state-mcp` skill).

Something that happened and changed no state (a checkout started, a payment was refused, a socket
closed) is reported with `broadcast(name, payload?, origin?)`:

```ts
import { origin } from 'rocket-state';
import { broadcast } from 'rocket-state/devtools';

export function startCheckout(cartId: string) {
  broadcast('checkout started', { cartId }, origin('CheckoutButton'));
}
```

It needs no `identify` (the name is the label), does nothing until `enable()`, changes no state,
reads no pod and never throws. Without an `origin()` it is named as a write made in the same place
would be (`satellite/<label>` inside a labelled satellite). Pass a value, not a pod
(`cart$.peek()`): a pod arrives at the MCP server as `{ "__type": "Unserializable" }`.

## Mistakes to check for before you finish

- A `.get()` in a component body, outside `usePodValue`, `<Satellite>` and a row function: nothing
  re-renders. Wrap it.
- `usePodValue(state$).user.name` or `state$.get().user.name` where `state$.user.name` would do:
  it subscribes to everything.
- `.get()` in an event handler or after an `await` inside a satellite: use `.peek()` there, and read
  what a satellite depends on before its first `await`.
- Assigning to a pod, mutating a value from `.get()` (`list.push(x)` on the array), or calling a
  write method on a computed pod, a reducer pod or a `.readonly()` view: write the source instead.
- `dispatch({ type })` with an object; `refetch(args)` with arguments (use `fetch(args)`).
- Passing a key or an object to `persist` instead of `persist(...)`: `{ persist: 'cart' }` and
  `{ persist: { key, storage } }` are what older code wrote. Write `{ persist: persist('cart') }`.
- `Rocket State: persist() and pod() come from two copies of rocket-state`: the program loads two
  copies of the package. Install one version everywhere and drop any alias to one of its builds.
- `onCancel()` called after an `await`: it must run before the fetcher's first `await`.
- A satellite that writes a pod it reads with `.get()`: it loops and is stopped with
  `Rocket State: a satellite keeps updating a pod it reads`. Read that pod with `.peek()`.
- A selector that builds a new object every time without `isEqual`: it re-renders every time.
- Storing a function as a pod's value with `pod(fn)`: that creates a computed pod. Keep the function
  inside an object, or use `refPod(fn)` / `useRefPod(fn)`.
- `ref$.set(callback)` on a ref pod that holds a callback: it calls `callback`. Write
  `ref$.set(() => callback)`.
- `useRef` for a value that should also be heard, persisted or reset: a ref pod does all three.
- Several writes that belong together made outside `launchPods()`: every reaction runs per write.
- In tests, not resetting: call `restorePods()` in `afterEach`.
- `broadcast()` in a component's render: it is reported once per render, twice under `<StrictMode>`,
  and for renders React throws away. Call it in the handler or effect where the thing happens.
- `map$.get(key)` or `map$.set(key, value)` without `enableMapsAndSets()` called at startup: it
  throws `Rocket State: call enableMapsAndSets() to use a Map or a Set as a pod`. Add the call to
  the app's entry file, before any pod of a `Map` or a `Set` is read.
- The switch imported from `rocket-state/collections` in an app that lists a `Map` or a `Set` with
  `<Satellite.Each>`: it throws `import enableMapsAndSets from 'rocket-state/collections/react'`.
  Import it from there; it does everything the other one does.
- Mutating the `Map` or `Set` from `.get()` (`users$.get().set(id, user)`, `tags$.get().add(tag)`):
  that is the collection's own method, which changes the stored value and tells nobody. Call the
  pod's: `users$.set(id, user)`, `tags$.add(tag)`.
- `users$.u1` to reach an entry: entries are reached by `users$.get('u1')` only.

## Where to read more

Fetch the page for the area you are working in. Start at the index: <https://rocket-state.com/llms.txt>.

| You are about to | Read |
| :-- | :-- |
| Learn the model in one page | <https://rocket-state.com/learn/how-it-works> |
| See every export on one page | <https://rocket-state.com/reference/cheat-sheet> |
| Hold values, objects, lists | <https://rocket-state.com/learn/state/hold-a-value>, <https://rocket-state.com/learn/state/objects>, <https://rocket-state.com/learn/state/lists> |
| Keep records by id in a `Map`, selected ids in a `Set` | <https://rocket-state.com/learn/state/maps-and-sets>, <https://rocket-state.com/reference/collections> |
| Derive values | <https://rocket-state.com/learn/state/derive> |
| React to changes, group writes, wait | <https://rocket-state.com/learn/state/react-to-changes>, <https://rocket-state.com/learn/state/launch-pods>, <https://rocket-state.com/learn/state/liftoff> |
| Persist, undo, reset | <https://rocket-state.com/learn/state/persist>, <https://rocket-state.com/learn/state/restore> |
| Read state in components | <https://rocket-state.com/learn/react/use-pod-value>, <https://rocket-state.com/learn/react/satellite> |
| Render lists | <https://rocket-state.com/learn/react/lists> |
| Component-owned state, props into pods | <https://rocket-state.com/learn/react/local-state>, <https://rocket-state.com/learn/react/synced-pod> |
| Keep a value nothing re-renders for (`refPod`, `useRefPod`) | <https://rocket-state.com/learn/react/ref-pod> |
| Server rendering, Next.js, React Native | <https://rocket-state.com/learn/react/server-rendering>, <https://rocket-state.com/learn/react/react-native> |
| Fetch data | <https://rocket-state.com/learn/async/fetch-data> |
| Use reducers | <https://rocket-state.com/learn/actions/reducers> |
| Keep a store in another library, and have the agent read it | <https://rocket-state.com/libraries/>, <https://rocket-state.com/agent/session#alongside-pods> |
| Debug: DevTools, the MCP server, errors | <https://rocket-state.com/learn/practice/devtools>, <https://rocket-state.com/agent/>, <https://rocket-state.com/learn/practice/errors> |
| Test | <https://rocket-state.com/learn/practice/testing> |
| Type things | <https://rocket-state.com/learn/practice/typescript>, <https://rocket-state.com/reference/types> |
| Look up exact signatures | <https://rocket-state.com/reference/core>, <https://rocket-state.com/reference/react>, <https://rocket-state.com/reference/async>, <https://rocket-state.com/reference/reducer>, <https://rocket-state.com/reference/collections>, <https://rocket-state.com/reference/devtools> |
| Check a sharp edge | <https://rocket-state.com/reference/caveats>, <https://rocket-state.com/why/trade-offs> |
| Copy a working app or pattern | <https://rocket-state.com/recipes/> |
| Migrate from Redux Toolkit, Zustand, Jotai, MobX, Valtio, Recoil, Context, Legend-State | <https://rocket-state.com/from/redux-toolkit>, <https://rocket-state.com/from/zustand>, <https://rocket-state.com/from/jotai>, <https://rocket-state.com/from/mobx>, <https://rocket-state.com/from/valtio>, <https://rocket-state.com/from/recoil>, <https://rocket-state.com/from/context>, <https://rocket-state.com/from/legend-state> |
