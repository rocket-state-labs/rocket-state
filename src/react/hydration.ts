import { React } from './reactNamespace';
import { startStateRecord } from '../stateRecord';
import { readAsOf, releaseStateRecord, runUntracked, stateRecord } from '../tracking';
import type { PodSource } from '../types';

/**
 * What a component shows while React hydrates it.
 *
 * Server HTML shows what the pods held when the server rendered. React hydrates a
 * page in pieces (a `<Suspense>` boundary may be hydrated seconds after the rest),
 * and a pod can change in between: the part that is already live wrote to it. A
 * piece that is hydrated after that must still render what its HTML shows, or React
 * throws the HTML away and renders the piece again, with everything the user typed
 * into it. React asks a store for that value separately (`getServerSnapshot`), and
 * renders the current one right after the piece is hydrated.
 *
 * So a record of the state is started when hydration starts (`startStateRecord` in
 * `src/stateRecord.ts`: nothing is copied, the engine notes what a pod held before the
 * first write that follows), and a selector or a render function that is hydrated
 * after a write is run against that record (`readAsOf`): whichever pod it reads,
 * also one that nothing has read before, and however it reads it (`.peek()`, a pod of
 * a row that has moved since).
 *
 * Hydration starts where the app says so, with `startHydration()` right before
 * `hydrateRoot()`, and otherwise at the first render in which React hydrates a
 * component that reads a pod, committed or not.
 *
 * The record holds on to what every pod held then (a document that has been closed
 * since, with everything in it), so it is held strongly only while a component that
 * was hydrated is on screen (`countHydratedReaders`; a hydrated `<Satellite.Each>` is
 * one, though its rows show the values of now), and until the first one is. When
 * the last has left, it is held weakly: React never says that a page is hydrated to
 * its last part, and a part that is still to come gets the record for as long as the
 * garbage collector leaves it (and takes hold of it again). After that, such a part
 * renders the values of now, and React renders it anew.
 *
 * The record is the one the engine keeps (`stateRecord` in `src/tracking.ts`): it
 * goes on noting writes while it is held weakly, and nothing else holds it.
 */

/** How many stores of hydrated components React is subscribed to. */
let hydratedReaderCount = 0;

/**
 * What each store answered while hydrating. Kept, because React asks twice and expects
 * one answer. (Made at the first answer: most pages never hydrate.)
 */
let valuesWhenHydrating: WeakMap<object, unknown> | undefined;

/**
 * Called when React asks `store` what the server rendered. `source` is the store's
 * pod or function, and `readCurrentValue` gives what the store holds for the values
 * of now (and throws what the source throws now).
 */
export function readValueWhenHydrating<T>(
  store: object,
  source: PodSource<T>,
  readCurrentValue: () => T,
): T {
  if (typeof window === 'undefined') {
    // On a server: what the pods hold is what is rendered
    return readCurrentValue();
  }
  if (valuesWhenHydrating?.has(store)) {
    return valuesWhenHydrating.get(store) as T;
  }
  const record = stateRecord?.deref();
  let value: T;
  try {
    // Run against the record only when something was written since it was started:
    // until then the state is as it was, and the source need not run a second time.
    // What the source throws for the values of now is then never met: the server
    // could work the value out, and so can this render.
    value = record?.hasRecordedChange
      ? readAsOf(record, () =>
          runUntracked(typeof source === 'function' ? source : () => source.get()),
        )
      : readCurrentValue();
  } catch {
    value = readCurrentValue();
  }
  (valuesWhenHydrating ??= new WeakMap()).set(store, value);
  return value;
}

/**
 * A hook: `true` when the render in progress makes a string (`renderToString` and
 * its kin), `false` when React is hydrating server HTML. React asks a store the same
 * question in both, and they need opposite answers: a string is made from what the
 * pods hold now, also in a browser and in a test that has a `window`, however long
 * ago the page was hydrated.
 *
 * Nothing in React says which of the two is rendering, but one thing differs. A
 * component gets a function of its own from every `useTransition()` on the client,
 * tied to that component, and the same function from every call while a string is
 * made, where a transition cannot be started. So this asks twice and compares.
 *
 * It is called only by a component whose first render was asked what the server
 * rendered, which is settled in that render: a component of an app that never
 * hydrates calls no hook for this.
 */
export function useIsRenderedToString(): boolean {
  // (Read as a property, not imported by name: React 16.8 and 17 have no such
  // export. They never ask what the server rendered either, so this is never called.)
  const useTransition = (React as unknown as { useTransition: () => [boolean, unknown] })
    .useTransition;
  return useTransition()[1] === useTransition()[1];
}

/**
 * Called by the store of a component that was hydrated, with 1 when React subscribes
 * to it and -1 when React lets go of it. When the last one is let go of, the page
 * that was hydrated is gone, and the record of its state is held only weakly. (Looked
 * at a moment later: React lets go of a store and subscribes to its successor in one
 * commit, and mounts every effect twice in `<StrictMode>`.)
 */
export function countHydratedReaders(change: 1 | -1): void {
  hydratedReaderCount += change;
  if (hydratedReaderCount === 0) {
    void Promise.resolve().then(() => {
      if (hydratedReaderCount === 0) {
        releaseStateRecord();
        // (What the stores answered holds what the pods held then, as the record does)
        valuesWhenHydrating = undefined;
      }
    });
  }
}

/**
 * Says that server HTML is about to be hydrated which shows what the pods hold
 * **now**. Call it right before `hydrateRoot()`.
 *
 * From then on, a part of that HTML that React hydrates late (a `<Suspense>`
 * boundary of a streamed page) renders what the pods held at this call, whatever was
 * written since, so React keeps its DOM and what the user typed into it.
 *
 * Without the call, Rocket State takes the first time React hydrates a component
 * that reads a pod for the start. That is early enough unless a pod is written
 * before any such component is reached.
 *
 * A second root needs the call when its HTML is newer than the page: fetched later,
 * or shown by pods that were made or filled after the page started to hydrate (an
 * island whose code arrives later). Without it, that root is hydrated from what the
 * pods held when the page started to hydrate, for as long as that record is kept.
 * A root whose HTML came with the page (an island hydrated later) must not have it:
 * its HTML shows what the page's HTML shows, and no write made since. Nothing in the
 * browser says which of the two a root is (the calls the library sees are the same),
 * and nothing says which root a part that is hydrated belongs to, so each call
 * starts over for every part still to be hydrated, in every root.
 */
export function startHydration(): void {
  startStateRecord();
  valuesWhenHydrating = undefined;
}
