import { reportState } from '../reportedState';
import { createAtomValueReader, readStoredValue } from './atomValueReader';

/**
 * An atom, as far as this adapter needs one: something a store can read. Every atom
 * `atom()` makes has it, and so does every atom of `jotai/utils`.
 */
export interface JotaiAtom<Value> {
  read: (...readArguments: never[]) => Value;
}

/**
 * The part of a Jotai store this adapter uses: what `createStore()` and
 * `getDefaultStore()` return in Jotai 2.0.0 and later.
 */
export interface JotaiStore {
  get(atom: JotaiAtom<unknown>): unknown;
  sub(atom: JotaiAtom<unknown>, listener: () => void): () => void;
}

/** The value an atom holds, from its type. */
type ValueOfAtom<Atom> = Atom extends JotaiAtom<infer Value> ? Value : never;

/**
 * An atom that holds state. One whose value can only be `null` is what
 * `atom(null, write)` makes, a write-only atom, which holds none: it is refused.
 */
type AtomWithState<Atom> = [ValueOfAtom<Atom>] extends [null] ? never : Atom;

/** The atoms to report, under their labels: `{ Cart: cartAtom, User: userAtom }`. */
export type ReportedJotaiAtoms<Atoms> = { [Label in keyof Atoms]: AtomWithState<Atoms[Label]> };

/**
 * Reports one atom under its label, and adds the function that ends it to `stops`
 * before it mounts the atom, so that one whose `onMount` throws is ended too.
 */
function reportJotaiAtom(
  store: JotaiStore,
  atom: JotaiAtom<unknown>,
  identify: string,
  stops: Array<() => void>,
): void {
  let mounted = false;
  // (What the store announces while it mounts the atom is left to the comparison below.
  // A promise the atom holds settles after this function has returned, when the atom is
  // mounted and `stateReport` is there)
  const listener = () => mounted && stateReport.reportChange();
  // (Reported before it is subscribed to: a value its `onMount` sets is then a change)
  const stateReport = reportState('jotai', identify, createAtomValueReader(store, atom, listener));
  const valueBeforeMount = readStoredValue(store, atom);
  // An `onMount` that throws, throws out of `store.sub`, which hands back no function to
  // undo what it did: it had mounted the atom (and what it reads) before calling
  // `onMount`, and from Jotai 2.10.3 on had added the listener. Subscribing the same
  // listener again hands one: the atom is mounted, so no `onMount` runs again, and that
  // function removes the listener and unmounts all of it
  let unsubscribe = () => store.sub(atom, listener)();
  stops.push(() => {
    stateReport.stopReporting();
    unsubscribe();
  });
  unsubscribe = store.sub(atom, listener);
  // What mounting wrote (an `onMount` that sets its atom, or one of an atom it reads) is
  // announced to the listener being added by Jotai 2.10.3 and later, and not by the
  // versions before: so it is found the same way on all of them, by comparing what the
  // atom holds now with what it held before it was mounted
  mounted = true;
  if (!Object.is(readStoredValue(store, atom), valueBeforeMount)) {
    stateReport.reportChange();
  }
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
 * A derived atom is reported like any other: its value is state. A write-only atom
 * (`atom(null, write)`) holds nothing, and the types refuse it; given anyway, it is
 * reported as `null`. An async atom is reported as `undefined` while its promise is
 * pending, then as the value it resolved to, or the reason it was rejected with; an atom
 * whose read throws is reported as what it threw. Jotai names no action for a change,
 * so the server shows what changed and not who asked for it. Reporting does nothing
 * until a session is on (`rocketStateMcp.enable()`, or `rocketStateReduxDevTools.enable({ mcp })`
 * in an app that has pods as well), and never throws into the store. An atom whose
 * `onMount` throws makes this call throw that error, as mounting it in a component
 * would, and ends every atom of the call, that one included: none of them reports
 * anything more, and each is unmounted as it is when a component that uses it unmounts.
 */
export function reportJotaiAtoms<Atoms extends Record<string, JotaiAtom<unknown>>>(
  store: JotaiStore,
  atoms: Atoms & ReportedJotaiAtoms<Atoms>,
): () => void {
  const stops: Array<() => void> = [];
  try {
    for (const label of Object.keys(atoms)) {
      reportJotaiAtom(store, atoms[label], label, stops);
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
