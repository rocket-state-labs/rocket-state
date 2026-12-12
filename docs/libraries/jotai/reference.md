---
title: rocket-state/adapters/jotai reference
description: Every export of rocket-state/adapters/jotai - reportJotaiAtoms(), reportJotaiFamily() and their types - with signatures, every option, and what each reports, exactly.
---

# `rocket-state/adapters/jotai`

```ts
import { reportJotaiAtoms, reportJotaiFamily } from 'rocket-state/adapters/jotai';
import type {
  JotaiAtom,
  JotaiFamily,
  JotaiFamilyEvent,
  JotaiStore,
  JotaiWritableAtom,
  ReportedJotaiAtoms,
  ReportJotaiAtomsOptions,
  ReportJotaiFamilyOptions,
} from 'rocket-state/adapters/jotai';
```

Reports Jotai atoms, and the members of a family of atoms, to [the MCP server](/reference/mcp), where a coding agent reads them. It imports nothing of Jotai and nothing of Rocket State's engine. It reads and sends nothing until a session is on: [`rocketStateMcp.enable()`](/agent/session#rocketstatemcp) of `rocket-state/adapters`, or `rocketStateReduxDevTools.enable({ mcp })` in an app that has pods. Learn: [Connect your atoms](/libraries/jotai/setup).

## `reportJotaiAtoms()` {#reportjotaiatoms}

```ts
import type { JotaiAtom, JotaiStore, ReportedJotaiAtoms, ReportJotaiAtomsOptions } from 'rocket-state/adapters/jotai';

declare function reportJotaiAtoms<Atoms extends Record<string, JotaiAtom<unknown>>>(
  store: JotaiStore,
  atoms: Atoms & ReportedJotaiAtoms<Atoms>,
  options?: ReportJotaiAtomsOptions,
): () => void;
```

Reports what each atom of `atoms` holds as it is connected, and every change of it, under its key, as the event `jotai/<key>`. `store` is the store the app uses: `getDefaultStore()`, the store given to a `<Provider>`, or the one `useStore()` returns inside a `<Provider>` given none. Returns the function that ends all of it.

| Option | Type | Default | What it does |
| :-- | :-- | :-- | :-- |
| `actions` | `Record<string, JotaiWritableAtom>` | none | Atoms whose writes are actions, under the names the actions are given: `{ AddToCart: addToCartAtom }`. A write-only atom is named here; any atom that can be written may be. A name here comes before a label and a `debugLabel` |

**What it reports**

| In the store | Reported |
| :-- | :-- |
| An atom, as it is connected | What it holds, under its label |
| A change of an atom (the store's listener, and a value other than the last reported) | What it holds now, with the write under way as `action`, if any |
| A write through `store.set` of a named atom | On each reported atom it changed: `{ type, args }`. [Naming](/libraries/jotai/actions#names) |
| A write that throws | What it changed before it threw, with its action; the error reaches the caller. No event of its own |
| A write that changes nothing | Nothing |
| An async atom | `{ "__type": "Promise" }` while pending (with `value: { status: "pending" }` on Jotai 2.0.0 to 2.8.4), then the value it resolved to, or `{ promiseRejectedWith: reason }`, with no action |
| An atom whose read throws | What it threw, as an `Error` tag |
| A write-only atom given among the atoms (the types refuse it) | `null` |
| Atoms held in the value, at its first level | What each holds, in its place; their changes under the label of the atom that holds them |
| What `onMount` writes as the atom mounts | A change, after the first value, with no action |

- **Mounting.** Each atom is subscribed to in the store as it is connected, which mounts it (and, for a derived atom, what it reads), whether or not a session is on; the function this returns unmounts what it mounted. Held atoms are subscribed to as a report finds them, only while a session is on.
- **The store's `set`** is replaced by a wrapper while any call reports atoms of the store, and put back when the last ends. With no session on, it only passes writes on. A write made inside another is part of the outer one. A store whose `set` cannot be replaced is reported with no actions.
- **An `onMount` that throws** makes the call throw (the error itself up to Jotai 2.12.1; from 2.12.2 an `AggregateError` whose `errors` hold it; in Jotai 3 an `Error` with those `errors`), after it has ended every atom of the call.
- **The function it returns** ends every atom once, also when called again, and, after ending all, throws the first error an `onUnmount` threw. While a session is on, the server is told each label it holds ended.
- **Labels.** Two calls under the same labels report one value per label: the atom of the store that connected or changed last. In development, while a session is on, a warning says so, once per label, for the first three labels of a program.
- It never throws into the store: the errors of your atoms reach your code as before.

## `reportJotaiFamily()` {#reportjotaifamily}

```ts
import type { JotaiFamily, JotaiStore, ReportJotaiFamilyOptions } from 'rocket-state/adapters/jotai';

declare function reportJotaiFamily<Param>(
  store: JotaiStore,
  family: JotaiFamily<Param>,
  options: ReportJotaiFamilyOptions<Param>,
): () => void;
```

Reports every member of a family, as `reportJotaiAtoms()` reports an atom, each under the name of the family and its param, as the event `jotai/<identify>:<param>`. Returns the function that ends all of it.

| Option | Type | Default | What it does |
| :-- | :-- | :-- | :-- |
| `identify` | `string` | required | The name of the family: its member `3` is `Todo:3` with `identify: 'Todo'` |
| `identifyParam` | `(param: Param) => string` | the JSON of the param | The text that names a member whose param is not a string or a number. The default JSON writes every object's properties in the order of their names |

- **The family** must list its members: `atomFamily()` of `jotai/utils` from Jotai 2.9.2, or of `jotai-family`. Given one that cannot, it throws `reportJotaiFamily: this family cannot list its atoms`, and leaves the store as it was.
- **The members** that exist at the call are reported and mounted now, by calling the family with each param of `getParams()` (which runs its `areEqual` and `shouldRemove`, as your calls do). A member made later is reported in a microtask, after the code that made it, with what it holds then. A member removed is ended at once. Every member is read in the store given here.
- **Names.** A string or a number param names its member as it is; any other by `identifyParam`, else its JSON; one JSON cannot hold, or for which `identifyParam` throws, by its kind (`[object Object]`). A name another report holds is numbered, `Todo:3#2`, the lowest number free; the write of a numbered member is named by its param, without the number.
- **An `onMount` that throws**: for a member that exists at the call, the call throws and every member is ended; for one made later, the member is reported as it was, its label ends, and the error is handed to no one.
- **The function it returns** ends every member and stops listening to the family, then throws the first error an `onUnmount` threw.

## Types {#types}

```ts
/** An atom, as far as the adapter needs one: something a store can read. */
interface JotaiAtom<Value> {
  read: (...readArguments: never[]) => Value;
  debugLabel?: string | undefined;
}

/** An atom that can be written: write-only, primitive, derived with a write, atomWithReducer(). */
interface JotaiWritableAtom extends JotaiAtom<unknown> {
  write: (...writeArguments: never[]) => unknown;
}

/** The part of a Jotai store the adapter uses: createStore() and getDefaultStore() of 2.0.0 and later. */
interface JotaiStore {
  get(atom: JotaiAtom<unknown>): unknown;
  set?(atom: never, ...writeArguments: never[]): unknown;
  sub(atom: JotaiAtom<unknown>, listener: () => void): () => void;
}

/** An atom whose value can only be null holds no state (a write-only atom): it is refused. */
type AtomWithState<Atom> = [Atom extends JotaiAtom<infer Value> ? Value : never] extends [null]
  ? never
  : Atom;

/** The atoms to report, under their labels. */
type ReportedJotaiAtoms<Atoms> = { [Label in keyof Atoms]: AtomWithState<Atoms[Label]> };

interface ReportJotaiAtomsOptions {
  actions?: Record<string, JotaiWritableAtom> | undefined;
}

/** A family that can list its members. */
interface JotaiFamily<Param> {
  (param: Param): JotaiAtom<unknown>;
  getParams(): Iterable<Param>;
  unstable_listen(listener: (event: JotaiFamilyEvent<Param>) => void): () => void;
}

/** What a family tells its listeners: a member it made, or one it removed. */
interface JotaiFamilyEvent<Param> {
  type: 'CREATE' | 'REMOVE';
  param: Param;
  atom: JotaiAtom<unknown>;
}

interface ReportJotaiFamilyOptions<Param> {
  identify: string;
  identifyParam?: ((param: Param) => string) | undefined;
}
```

- **Jotai's own stores and atoms fit without a cast**: `createStore()`, `getDefaultStore()`, `useStore()`, and every atom of `jotai` and `jotai/utils`, on Jotai 2 and 3. The types are the parts of Jotai's the adapter reads, so it needs no Jotai types of its own.
- **`ReportedJotaiAtoms` refuses a write-only atom** (`atom(null, write)`, whose value is `null`) and anything that is not an atom. `actions` refuses an atom that cannot be written.
- **`set` is optional**: a store without it is reported with no actions.
- `AtomWithState` is not exported: it is how `ReportedJotaiAtoms` refuses a write-only atom.

## What the agent reads {#events}

| Field of an event | When |
| :-- | :-- |
| `type` | `jotai/<label>`, or `jotai/<identify>:<param>` for a member of a family |
| `action` | `{ type, args }`: the write through `store.set` that made the change; `args` left out when nothing is left of them; absent for a change no named write made |
| `changes`, `changed` | What the event changed, worked out by the server |
| `ended` | The report was stopped, or the member was removed from its family |

No event of the Jotai adapter has an `origin`, an `error` or `changedInPlace`. How the server shows every field: [What an event says](/agent/events#reading-events). The session's options (`port`, `only`, `except`, `redact`, ...): [the session](/agent/session#mcp-option).

<p class="next">Next <a href="/libraries/jotai/releases">Tested releases</a></p>
