import { isSessionOn, reportState } from '../reportedState';
import { createAtomValueReader } from './atomValueReader';
import type {
  JotaiAtom,
  JotaiStore,
  ReportedJotaiAtoms,
  ReportJotaiAtomsOptions,
} from './jotaiTypes';
import { watchStoreWrites } from './storeWrites';

/**
 * Reports one atom under its label, and adds the function that ends it to `stops`
 * before it mounts the atom, so that one whose `onMount` throws is ended too. Returns
 * the function that reports the atom if it no longer holds what was last reported of it.
 */
function reportJotaiAtom(
  store: JotaiStore,
  atom: JotaiAtom<unknown>,
  identify: string,
  describeWrite: () => unknown,
  stops: Array<() => void>,
): () => void {
  // (A promise the atom holds settles after this function has returned, when
  // `stateReport` is there)
  const reader = createAtomValueReader(store, atom, () => stateReport.reportChange());
  // The listener, which the store may call with nothing changed for the atom (or for a
  // change that an earlier call already reported): only a change is reported, with the
  // write that made it. (Reading the atom only while a session is on costs no app anything)
  const reportIfChanged = () => {
    if (isSessionOn() && reader.hasChanged()) {
      stateReport.reportChange(describeWrite());
    }
  };
  // (Reported before it is subscribed to: a value its `onMount` sets is then a change)
  const stateReport = reportState('jotai', identify, reader.readValue);
  // An `onMount` that throws, throws out of `store.sub`, which hands back no function to
  // undo what it did: it had mounted the atom (and what it reads) before calling
  // `onMount`, and from Jotai 2.10.3 on had added the listener. Subscribing the same
  // listener again hands one: the atom is mounted, so no `onMount` runs again, and that
  // function removes the listener and unmounts all of it
  let unsubscribe = () => store.sub(atom, reportIfChanged)();
  stops.push(() => {
    stateReport.stopReporting();
    unsubscribe();
  });
  unsubscribe = store.sub(atom, reportIfChanged);
  // What mounting wrote (an `onMount` that sets its atom, or one of an atom it reads) is
  // announced to the listener being added by Jotai 2.10.3 and later, and not by the
  // versions before: so it is looked for here as well
  reportIfChanged();
  return reportIfChanged;
}

/**
 * Reports what Jotai atoms hold, and every change of them, to the MCP session that is
 * on, each under its own label: `reportJotaiAtoms(store, { Cart: cartAtom, User: userAtom })`,
 * with the store the app gives its `<Provider>`, or `getDefaultStore()`. Returns the
 * function that ends all of it. Atoms of two stores are reported by two calls, under
 * labels of their own.
 *
 * Each atom is subscribed to in the store, which mounts it: its `onMount` runs now, not
 * when a component first uses it, and it stays mounted (a derived atom keeps its
 * dependencies mounted too) until the function this returns is called, which unmounts
 * what it mounted. This holds whether or not a session is on, so connect it only where
 * the session is turned on (in development).
 *
 * **It names the action for a write the app makes through the store**: `store.set`, which
 * `useSetAtom` and `useAtom` call too. Each reported atom that write changed (itself, or
 * one derived from it, or one its write function sets) is reported with
 * `{ type, args }`: the name of the atom given to `store.set`, and the arguments it was
 * given. A function among them (an updater) is left out, and so is the one argument of a
 * reported atom that is now its value, which the change shows already: `args` is absent
 * when nothing is left (`{ type: 'Count' }`). The argument of an `atomWithReducer` is
 * kept as it was given. An atom is named by its key in `options.actions`, where a
 * write-only atom is named (`{ actions: { AddToCart: addToCartAtom } }`), else by its
 * label here, else by its `debugLabel`; a write of an atom with none of these has no
 * action. A `store.set` made inside another (from a write function or a listener) is part
 * of the outer one. The action is attached only to a change reported while that call
 * runs: what an `onMount` writes, what a write function writes after it awaits, a
 * promise that settles, and any write that does not go through `store.set` (an effect
 * or an extension that writes inside the store) are reported with no action. A write
 * that throws reports what it changed before it threw, with its action, and the error
 * reaches its caller as before.
 * To do it the store's `set` is replaced by a wrapper while any call reports atoms of the
 * store, and put back when the last ends; with no session on the wrapper only passes the
 * write on (while one is on, a reported atom written with one argument is read once more,
 * from the store, to compare). A store whose
 * `set` cannot be replaced (a frozen store) is reported with no actions.
 *
 * A derived atom is reported like any other: its value is state. A write-only atom
 * (`atom(null, write)`) holds nothing, and the types refuse it among the atoms; given
 * anyway, it is reported as `null`. An async atom is reported as its promise while it is
 * pending (`{ __type: 'Promise' }`), then as the value it resolved to, or as
 * `{ promiseRejectedWith: reason }` when it was rejected (no rejection is left unhandled);
 * an atom whose read throws is reported as what it threw. Reporting does nothing
 * until a session is on (`rocketStateMcp.enable()`, or `rocketStateReduxDevTools.enable({ mcp })`
 * in an app that has pods as well), and never throws into the store. An atom whose
 * `onMount` throws makes this call throw that error, as mounting it in a component
 * would, and ends every atom of the call, that one included: none of them reports
 * anything more, and each is unmounted as it is when a component that uses it unmounts.
 */
export function reportJotaiAtoms<Atoms extends Record<string, JotaiAtom<unknown>>>(
  store: JotaiStore,
  atoms: Atoms & ReportedJotaiAtoms<Atoms>,
  options: ReportJotaiAtomsOptions = {},
): () => void {
  const namedAtoms = new Map<JotaiAtom<unknown>, string>();
  for (const [label, atom] of [
    ...Object.entries(atoms),
    ...Object.entries(options.actions ?? {}),
  ]) {
    namedAtoms.set(atom, label);
  }
  const reportsIfChanged: Array<() => void> = [];
  const [describeWrite, stopWatching] = watchStoreWrites(store, {
    namedAtoms,
    reportedAtoms: new Set(Object.values(atoms)),
    reportChangedAtoms: () => reportsIfChanged.forEach((reportIfChanged) => reportIfChanged()),
  });
  const stops = [stopWatching];
  try {
    for (const label of Object.keys(atoms)) {
      reportsIfChanged.push(reportJotaiAtom(store, atoms[label], label, describeWrite, stops));
    }
  } catch (error) {
    // One atom could not be mounted: it and the ones before it are ended, since no
    // function that could end them is returned, and the error the app hears of is the
    // one that ended the call
    stopEvery(stops);
    throw error;
  }
  return () => {
    const thrown = stopEvery(stops);
    if (thrown.length > 0) {
      throw thrown[0];
    }
  };
}

/**
 * Ends every atom, whatever an `onUnmount` of the app throws as one is unmounted: the
 * atoms after it are ended all the same. Returns what was thrown, first to last. (What
 * Jotai left mounted of an atom that threw is what a component would leave.)
 */
function stopEvery(stops: ReadonlyArray<() => void>): unknown[] {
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
