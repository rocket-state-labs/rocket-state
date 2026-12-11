import { isSessionOn, reportState, type WhenLabelIsLive } from '../reportedState';
import { createReportedAtomReader } from './heldAtoms';
import type { JotaiAtom, JotaiStore } from './jotaiTypes';

/**
 * Reports one atom under its label, and adds the function that ends it to `stops`
 * before it mounts the atom, so that one whose `onMount` throws is ended too. Returns
 * the function that reports the atom if it no longer holds what was last reported of it.
 * (`reportJotaiAtoms` reports each atom it is given with it, and `reportJotaiFamily` each
 * member of the family, numbered when its label is live: `whenLabelIsLive`)
 */
export function reportJotaiAtom(
  store: JotaiStore,
  atom: JotaiAtom<unknown>,
  identify: string,
  describeWrite: () => unknown,
  stops: Array<() => void>,
  whenLabelIsLive?: WhenLabelIsLive,
): () => void {
  // The listener, which the store may call with nothing changed for the atom (or for a
  // change that an earlier call already reported): only a change is reported, with the
  // write that made it. (Reading the atom only while a session is on costs no app
  // anything. With none on, `reportChange` only takes the label back from the atom of
  // another store, if another took it: this one is in use)
  const reportIfChanged = () => {
    if (!isSessionOn() || reader.hasChanged()) {
      stateReport.reportChange(describeWrite());
    }
  };
  // (A promise the atom holds settles after this function has returned, when
  // `stateReport` is there; and an atom its value holds is only subscribed to by a read
  // of it, which wakes no listener)
  const reader = createReportedAtomReader(
    store,
    atom,
    () => stateReport.reportChange(),
    reportIfChanged,
  );
  // (Reported before it is subscribed to: a value its `onMount` sets is then a change)
  const stateReport = reportState('jotai', identify, reader.readValue, whenLabelIsLive);
  // An `onMount` that throws, throws out of `store.sub`, which hands back no function to
  // undo what it did: it had mounted the atom (and what it reads) before calling
  // `onMount`, and from Jotai 2.10.3 on had added the listener. Subscribing the same
  // listener again hands one: the atom is mounted, so no `onMount` runs again, and that
  // function removes the listener and unmounts all of it
  let unsubscribe = () => store.sub(atom, reportIfChanged)();
  stops.push(() => {
    stateReport.stopReporting();
    reader.stopWatchingHeldAtoms();
    // Once only: Jotai 2.7.2 to 2.8.4 run the atom's `onUnmount` again for every call of
    // the same unsubscribe (`tryUnmountAtom` of the `mounted` it closed over, in
    // `vanilla.js`), and the app may call the function that ends the report twice
    const unsubscribeOnce = unsubscribe;
    unsubscribe = () => {};
    unsubscribeOnce();
  });
  unsubscribe = store.sub(atom, reportIfChanged);
  // What mounting wrote (an `onMount` that sets its atom, or one of an atom it reads) is
  // announced to the listener being added by Jotai 2.10.3 and later, and not by the
  // versions before: so it is looked for here as well
  reportIfChanged();
  return reportIfChanged;
}

/**
 * Ends every atom, whatever an `onUnmount` of the app throws as one is unmounted: the
 * atoms after it are ended all the same. Returns what was thrown, first to last. (What
 * Jotai left mounted of an atom that threw is what a component would leave.)
 */
export function stopEvery(stops: ReadonlyArray<() => void>): unknown[] {
  const thrown: unknown[] = [];
  for (const stop of stops) {
    try {
      stop();
    } catch (error) {
      thrown.push(error);
    }
  }
  return thrown;
}
