---
title: Recipes
description: Complete patterns for everyday problems - forms with validation and a submit that waits, logging out, search as you type, feature flags, undo, optimistic updates, and asking why a value changed.
---

# Recipes

<p class="lede">Complete, working answers to problems most apps meet. Each one is short enough to copy, and each says why it works.</p>

| Problem | Recipe |
| :-- | :-- |
| A form that renders one input per keystroke | [Forms](#forms), and [with validation and a submit that waits](#form-submit) |
| Start over on log out, keeping what should survive | [Log out and reset](#log-out) |
| Results for the newest query only | [Search as you type](#search) |
| Flags that arrive later, read everywhere | [Feature flags](#feature-flags) |
| Step back through changes | [Undo](#undo) |
| Show a change before the server agrees | [Optimistic updates](#optimistic-updates) |
| Find out what changed a value | [Ask why it changed](#why) |

## Forms {#forms}

A form where a keystroke re-renders one `<input>` and nothing else: not its label, not the field
around it, not the other fields, not the form.

```tsx
import React from 'react';
import type { Pod } from 'rocket-state';
import { Satellite, usePod } from 'rocket-state/react';

interface SignupValues {
  name: string;
  email: string;
  agreed: boolean;
}

function TextField({ label, value$ }: { label: string; value$: Pod<string> }) {
  return (
    <label>
      {label}
      <Satellite>
        {() => <input value={value$.get()} onChange={(event) => value$.set(event.target.value)} />}
      </Satellite>
    </label>
  );
}

function AgreeField({ agreed$ }: { agreed$: Pod<boolean> }) {
  return (
    <label>
      <Satellite>
        {() => (
          <input
            type="checkbox"
            checked={agreed$.get()}
            onChange={(event) => agreed$.set(event.target.checked)}
          />
        )}
      </Satellite>
      I agree to the terms
    </label>
  );
}

export function SignupForm({ onSubmit }: { onSubmit: (values: SignupValues) => void }) {
  const form$ = usePod<SignupValues>({ name: '', email: '', agreed: false });
  const canSubmit$ = usePod(
    () => form$.name.get().trim() !== '' && form$.email.get().includes('@') && form$.agreed.get(),
  );

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(form$.peek());
        form$.reset();
      }}
    >
      <TextField label="Name" value$={form$.name} />
      <TextField label="Email" value$={form$.email} />
      <AgreeField agreed$={form$.agreed} />
      <Satellite>{() => <button disabled={!canSubmit$.get()}>Sign up</button>}</Satellite>
    </form>
  );
}
```

- `usePod()` creates the form's state once per mounted form. Two forms on one page have two
  independent states, and `restorePods()` never resets a form that is on screen.
- No component here reads a pod in its own body, so typing never re-renders `SignupForm`,
  `TextField` or `AgreeField`. Each `<input>` sits in a `<Satellite>` that follows its own child
  pod, and the button in one that re-renders only when `canSubmit$` changes.
- `const value = usePodValue(value$)` in `TextField` would work too, and re-render the label with
  the input. Reach for `<Satellite>` when one element is all that changes.
- `canSubmit$` is a computed pod: it recalculates when a field it read changes, and the button
  re-renders only when the answer flips.

### With validation and a submit that waits {#form-submit}

Each message is a computed pod over its field, and the submit is an async pod the form owns: its
`isLoading` disables the button, and its `error` is the message under it.

```tsx
import React from 'react';
import type { Pod, ReadonlyPod } from 'rocket-state';
import { Satellite, useAsyncPod, usePod } from 'rocket-state/react';

interface AccountValues {
  email: string;
  password: string;
}

declare function createAccount(values: AccountValues): Promise<{ id: string }>;

function Field({ label, value$, problem$ }: { label: string; value$: Pod<string>; problem$: ReadonlyPod<string> }) {
  return (
    <label>
      {label}
      <Satellite>
        {() => <input value={value$.get()} onChange={(event) => value$.set(event.target.value)} />}
      </Satellite>
      <Satellite>{() => (problem$.get() === '' ? null : <small role="alert">{problem$.get()}</small>)}</Satellite>
    </label>
  );
}

export function AccountForm() {
  const form$ = usePod<AccountValues>({ email: '', password: '' });
  // '' while a field is untouched or right; a message otherwise
  const emailProblem$ = usePod(() => {
    const email = form$.email.get();
    return email === '' || email.includes('@') ? '' : 'Enter an email address';
  });
  const passwordProblem$ = usePod(() => {
    const password = form$.password.get();
    return password === '' || password.length >= 8 ? '' : 'Use at least 8 characters';
  });
  const isComplete$ = usePod(
    () => form$.email.get().includes('@') && form$.password.get().length >= 8,
  );
  const account$ = useAsyncPod(createAccount);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void account$.fetch(form$.peek());
      }}
    >
      <Field label="Email" value$={form$.email} problem$={emailProblem$} />
      <Field label="Password" value$={form$.password} problem$={passwordProblem$} />
      <Satellite>
        {() => (
          <button disabled={!isComplete$.get() || account$.isLoading.get()}>
            {account$.isLoading.get() ? 'Creating…' : 'Create account'}
          </button>
        )}
      </Satellite>
      <Satellite>
        {() => (account$.error.get() === undefined ? null : <p role="alert">Could not create the account.</p>)}
      </Satellite>
    </form>
  );
}
```

- A message appears and disappears in its own leaf: typing in one field never renders the other.
- Submitting twice cannot create two accounts' worth of state: an async pod lets only its newest
  request write, and the button is disabled while one is in flight.
- The promise of `.fetch()` never rejects, so there is no `try` around it. A failure is in
  `account$.error`, and the next success clears it.

## Log out and reset {#log-out}

On log out, put the app back to how it started, except for what should survive.

```ts
import { persist, pod, restorePods } from 'rocket-state';

export const session$ = pod<{ token: string | null; userName: string | null }>({
  token: null,
  userName: null,
});
export const cart$ = pod({ items: [] as string[] });
export const app$ = pod({ preferences: { sidebarOpen: true }, lastSearch: '' });
export const settings$ = pod({ theme: 'dark', language: 'en' }, { persist: persist('settings') });

export function logOut(): void {
  // Resets the session, the cart, lastSearch and every other changed pod;
  // keeps the saved settings and the sidebar preference
  restorePods({ except: [settings$, app$.preferences] });
}
```

- `restorePods()` resets every pod that changed since it was created, in one launch: each reader
  reacts once.
- `except` keeps the listed pods. A listed **child** pod (`app$.preferences`) keeps its value while
  its siblings in the same pod reset.
- Async pods reset too, and a request in flight is told `reason.reset` and discarded, so a late
  response for the old user never lands. Reducer pods go back to their initial state.
- Pods owned by mounted components (`usePod()`, `useReducerPod()`, `useAsyncPod()`) are never reset.
- A persisted pod that is not excluded writes its initial value back to storage. That is right for
  session data and wrong for settings, which is why `settings$` is listed.

## Search as you type {#search}

Search while the user types, wait for a pause, and abort the request the next keystroke makes
obsolete.

```tsx
import React from 'react';
import { pod, restorePods } from 'rocket-state';
import { asyncPod, onCancel } from 'rocket-state/async';
import { Satellite, useSatellite } from 'rocket-state/react';

interface SearchResult {
  id: string;
  title: string;
}

const query$ = pod('');

const results$ = asyncPod(
  (text: string) => {
    const controller = new AbortController();
    onCancel(() => controller.abort()); // before the first await
    return fetch(`/api/search?q=${encodeURIComponent(text)}`, { signal: controller.signal }).then(
      (response) => response.json() as Promise<SearchResult[]>,
    );
  },
  { initialData: [] },
);

export function Search() {
  // Debounce: every keystroke clears the timer of the one before
  useSatellite(() => {
    const text = query$.get().trim();
    if (text === '') {
      // Nothing to search for: stop the request under way and empty the list
      restorePods({ only: [results$.state] });
      return;
    }
    const timer = setTimeout(() => void results$.fetch(text), 250);
    return () => clearTimeout(timer);
  });

  return (
    <div>
      <Satellite>
        {() => (
          <input
            value={query$.get()}
            onChange={(event) => query$.set(event.target.value)}
            placeholder="Search"
          />
        )}
      </Satellite>
      <Satellite>{() => (results$.isLoading.get() ? <p>Searching…</p> : null)}</Satellite>
      <ul>
        <Satellite.Each pod={results$.data} keyExtractor={(result) => result.id}>
          {(result$) => <li>{result$.title.get()}</li>}
        </Satellite.Each>
      </ul>
    </div>
  );
}
```

- The satellite (a function that re-runs when the pods it read change) re-runs on each keystroke.
  Its cleanup runs first and clears the pending timer, so only a pause of 250 ms starts a request.
- A new `.fetch()` replaces the request in flight: its cancel function runs and the `fetch` is
  aborted. Only the newest request can write `data`, so results never arrive out of order.
- The `AbortError` an aborted request rejects with never reaches `error`.
- `.fetch(text)` remembers `text`, so a "Try again" button can call `results$.refetch()`.
- A keystroke renders the `<input>` and nothing around it. New results render the rows that are
  new, since `<Satellite.Each>` keeps the row of a result that is still in the list.

## Feature flags {#feature-flags}

Feature-flag SDKs hand you their values through a React hook. `useSyncedPod()` turns that value into
a pod in the same render, so pods, computed pods and `<Satellite>` can use it with no extra render.

```tsx
import React from 'react';
import { pod } from 'rocket-state';
import { Satellite, usePod, useSyncedPod } from 'rocket-state/react';
import { useFlag } from './flags'; // your feature-flag SDK's hook: (key: string) => boolean

const cart$ = pod({ items: [] as string[] });

function NewCheckout() {
  return <button>Check out (new)</button>;
}

function OldCheckout() {
  return <button>Check out</button>;
}

/** A flag as a pod: read the SDK's hook, mirror its value into a pod, return the pod. */
function useFlagPod(key: string) {
  const isOn = useFlag(key);
  return useSyncedPod(isOn, { identify: `Flag: ${key}` });
}

export function CheckoutButton() {
  const newCheckout$ = useFlagPod('new-checkout');
  const showNewFlow$ = usePod(() => newCheckout$.get() && cart$.items.get().length > 0);

  return <Satellite>{() => (showNewFlow$.get() ? <NewCheckout /> : <OldCheckout />)}</Satellite>;
}
```

- The pod is updated during the render that received the new flag value, so `newCheckout$.get()`
  already agrees with `useFlag()` in that render. Syncing in an effect would show the old value for
  one render first.
- The pod is read-only: the flag SDK owns the value.
- `showNewFlow$` combines the flag with app state. It recalculates when either changes.
- Pass `newCheckout$` to child components to let them read the flag without calling the SDK hook.
- `useFlagPod` is a hook of your own with the two lines in it, so a component calls one hook.
  (Writing `useSyncedPod(useFlag(key))` in the component breaks no rule of React either: both
  hooks run on every render, in the same order. The wrapper is there to be read.)

## Undo {#undo}

Keep a history of savepoints and step back through it.

```ts
import { launchPods, pod } from 'rocket-state';

interface Drawing {
  shapes: Array<{ id: string; x: number; y: number }>;
}

export const drawing$ = pod<Drawing>({ shapes: [] });
const history$ = pod<Drawing[]>([]);
export const canUndo$ = pod(() => history$.length.get() > 0);

const HISTORY_LIMIT = 100;

/** Records a savepoint, then makes the change. */
export function edit(change: () => void): void {
  // A pod never changes a value it has handed out, so the savepoint is the value
  // itself: nothing is copied, however large the drawing
  const savepoint = drawing$.peek();
  history$.set((history) => [...history.slice(1 - HISTORY_LIMIT), savepoint]); // the oldest falls off
  change();
}

export function undo(): void {
  const history = history$.peek();
  const savepoint = history[history.length - 1];
  if (savepoint === undefined) {
    return;
  }
  launchPods(() => {
    drawing$.restore(savepoint);
    history$.set(history.slice(0, -1));
  });
}

edit(() => drawing$.shapes.push({ id: 'a', x: 10, y: 20 }));
undo(); // shapes is [] again
```

<UndoDiagram />

- A savepoint is `drawing$.peek()`: a reference. Every write gives the changed objects new
  references and leaves the old ones as they were, so a hundred savepoints share everything that
  did not change between them. `.restore(savepoint)` puts one back as one change, skipping the
  pod's `shouldUpdate` comparator.
- Use `.snapshot()` (a deep copy) only for a value you are going to change by hand, or one that
  holds class instances you mutate.
- `launchPods()` runs both writes as one launch (a batch: many updates, one reaction), so readers of
  `drawing$` and `canUndo$` react once per undo.
- Bind a button to `canUndo$` with `<Satellite>{() => <button disabled={!canUndo$.get()}>Undo</button>}</Satellite>`.

## Optimistic updates {#optimistic-updates}

Show a change at once, save it, and roll back if the server refuses.

```ts
import { pod } from 'rocket-state';
import { saveTodo } from './api'; // (todo: Todo) => Promise<void>

export interface Todo {
  id: string;
  title: string;
  done: boolean;
}

export const todos$ = pod<Todo[]>([]);

export async function toggleTodo(id: string): Promise<void> {
  const index = todos$.peek().findIndex((todo) => todo.id === id);
  if (index === -1) {
    return;
  }
  const todo$ = todos$[index];
  const savepoint = todo$.peek(); // the todo as it is now: a reference, not a copy

  todo$.done.set((done) => !done); // the UI shows the change now
  try {
    await saveTodo(todo$.peek());
  } catch (error) {
    todo$.restore(savepoint); // the server refused: put this todo back
    throw error;
  }
}
```

- Snapshot the smallest pod the change touches, here one todo. Restoring the whole list would also
  undo every other change made while the request was in flight.
- `todo$` keeps pointing at the same todo while the list changes around it: when items are added or
  removed, each item's pod follows its item to its new index. (A replacement of the same length,
  such as a re-sort, keeps pods at their positions; see [Work with lists](/learn/state/lists#remove).)
- If the todo was removed while the request was in flight, its pod is detached, and the rollback
  writes nothing into the list.

## Ask why it changed {#why}

A value is wrong on screen and nobody knows which code wrote it. Name the state once, name the
places that write it, and the answer is one question to your coding agent, or one click in Redux
DevTools.

```ts
import { origin, pod, satellite } from 'rocket-state';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ mcp: {} }); // reports to `npx rocket-state mcp`
}

const cart$ = pod({ items: [] as string[], coupon: '' }, { identify: 'Cart' });
const total$ = pod(() => cart$.items.get().length * 10, { identify: 'Cart total' });

satellite(() => console.log('Total is', total$.get()), { identify: 'Log total' });

export function applyCoupon(code: string): void {
  cart$.coupon.set(code, origin('CouponField'));
}

export function addItem(sku: string): void {
  cart$.items.push(sku, origin('AddToCartButton'));
}
```

- Every report now says **what** changed (`Cart`, and the path inside it), **who** changed it
  (`AddToCartButton`) and **what it woke** (`Log total`, triggered by `Cart.items`).
- An agent that drives the app reads the same reports: "add an item and tell me what changed"
  comes back as events, not as a guess from a screenshot. See
  [Let a coding agent see your state](/learn/practice/mcp#first-two-minutes).
- A reaction that writes names itself: no `origin()` is needed inside a labelled satellite. See
  [Name where a change came from](/learn/practice/origin#reactions).
- Behind `process.env.NODE_ENV`, a production bundle carries none of it.

## Good to know

- These recipes combine freely: a form can use an async pod to submit, a log out can follow an
  optimistic update.
- `usePod(() => ...)` creates a computed pod owned by the component, like `pod(() => ...)` at
  module level.
- A savepoint taken with `.peek()` or `.snapshot()` holds class instances by reference. Mutating
  one later also changes the savepoint; replace class instances with `.set()` instead.

**Bigger recipes** live in the repository, each tested against the library: [whole apps and single patterns](/recipes/).

<p class="next">Next <a href="/learn/practice/errors">Errors and what they mean</a></p>
