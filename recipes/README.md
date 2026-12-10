# Recipes

Working code to copy from: five small apps that use Rocket State the way a real project would,
and twenty patterns that fill the places where another library has something built in and
Rocket State gives you the parts.

Nothing in this folder is part of the `rocket-state` package. It is not published to npm and
adds nothing to your bundle: it is here to be read and copied.

Every recipe is type-checked and tested against the library's source, so none can fall behind
the API: `pnpm recipes:check` from the repository root.

## Apps

Each app has the DevTools bridge and the MCP server wired in, on in development and absent from
a production build, with every pod labelled and every write given an origin.

| App | What it shows |
| :-- | :-- |
| [`apps/react`](apps/react) | Everything in one Vite app: pods, child pods, computed pods and their fields, lists, satellites, `liftoff`, launches, `restorePods`, persistence, an async pod with cancellation, and every hook and component of `rocket-state/react` but `useRefPod` (the `autosave-draft` pattern has that one) |
| [`apps/react-reducers`](apps/react-reducers) | A board driven only by actions: `reducerPod` with a typed action union, action creators, middleware, derived state over the reducer's state, `useReducerPod` for a form |
| [`apps/node`](apps/node) | A service with no browser: process state in pods, kept in a JSON file, derived stats, a reaction, a polled upstream, and the MCP server showing what each request changed |
| [`apps/nextjs`](apps/nextjs) | The App Router: what may run on the server, state of the server process, per-request state through `usePod` and context, server data hydrated into a global pod, a persisted pod without a hydration mismatch, and one MCP server each for the browser and the server |
| [`apps/react-native`](apps/react-native) | Expo: persistence with AsyncStorage and waiting for it, a `FlatList` whose rows render one at a time, the bridge loaded only in development, and the MCP server reached from a simulator or a phone |

Outside this repository an app runs the usual way (`npm install`, then its `dev` or `start`
script). Inside it, the two Vite apps run against the library's source:

```bash
pnpm exec vite --config recipes/vite.config.ts recipes/apps/react
```

## Patterns

Each is one file to copy, with a test beside it that shows how it is used. The header of each
file says what it leaves out.

| Pattern | The gap it fills | Who has it built in |
| :-- | :-- | :-- |
| [`keyed-async-cache.ts`](patterns/keyed-async-cache.ts) | One result per key, shared requests, freshness, invalidation | RTK Query, TanStack Query, `atomFamily` / `selectorFamily` |
| [`polling-and-retry.ts`](patterns/polling-and-retry.ts) | Ask again on a timer; try again before failing | RTK Query, TanStack Query |
| [`load-more.ts`](patterns/load-more.ts) | Pages that add up, safe against a double click | `useInfiniteQuery` |
| [`optimistic-update.ts`](patterns/optimistic-update.ts) | Show a change before the server confirms, roll back if it refuses | RTK Query, TanStack Query |
| [`suspense.tsx`](patterns/suspense.tsx) | An async pod that suspends its reader | Jotai, Recoil |
| [`pod-family.ts`](patterns/pod-family.ts) | A pod, or a computed pod, per id | `atomFamily`, `selectorFamily` |
| [`draft-writes.ts`](patterns/draft-writes.ts) | Change a draft with assignments and any array method | Immer, Valtio, MobX |
| [`autosave-draft.tsx`](patterns/autosave-draft.tsx) | A draft that renders nothing as you type, survives a reload and saves itself after a pause, with the latest callback | react-hook-form, `use-debounce` |
| [`keyed-collections.ts`](patterns/keyed-collections.ts) | Records by id with a selection: a `Map`, a `Set` and the selected records, a pod per record | MobX, Valtio |
| [`class-store.ts`](patterns/class-store.ts) | A store as a class, with private state and methods | MobX |
| [`two-way-computed.ts`](patterns/two-way-computed.ts) | A derived value that can be written | Legend-State, Jotai, Recoil |
| [`time-travel.ts`](patterns/time-travel.ts) | Undo, redo, jump to any earlier state | Zustand devtools, Legend-State, Redux DevTools |
| [`change-log.ts`](patterns/change-log.ts) | One log of every change, with who made it | Redux |
| [`intercepting-middleware.ts`](patterns/intercepting-middleware.ts) | Middleware that can change, delay or stop an action; thunks | Redux |
| [`persisted-reducer.ts`](patterns/persisted-reducer.ts) | A reducer pod whose state survives a reload | `redux-persist` |
| [`versioned-storage.ts`](patterns/versioned-storage.ts) | Migrations for stored state; session, debounced and native storage | Zustand `persist`, Legend-State |
| [`scoped-state.tsx`](patterns/scoped-state.tsx) | State that belongs to one part of the tree | Jotai `Provider`, `RecoilRoot`, Context |
| [`deferred-reads.tsx`](patterns/deferred-reads.tsx) | Keep typing smooth while an expensive reader follows | `startTransition` with `useState` |
| [`reactive-components.tsx`](patterns/reactive-components.tsx) | `<Show>` and `<Switch>` | Legend-State |
| [`observer.tsx`](patterns/observer.tsx) | A component that follows whatever its body reads | MobX `observer`, Valtio `useSnapshot` |

## What cannot be built this way

Three things the patterns do not give you, and why:

- **A pod write that React treats as a transition.** A pod is an external store, and React
  applies a store's update at once. `startTransition(() => pod$.set(x))` defers nothing, and no
  code outside React can change that. `deferred-reads.tsx` gets the effect a transition is
  usually wanted for from the other side: the reader lags, the write does not.
- **A sync engine.** Legend-State syncs state with a back end, offline first, with conflict
  handling. `keyed-async-cache.ts`, `optimistic-update.ts` and `versioned-storage.ts` are the
  parts of one, not the engine.
- **The middleware ecosystem.** `intercepting-middleware.ts` gives a reducer pod the same
  contract Redux middleware has, but sagas, observables and the rest are written against
  Redux's own store.
