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

/** Reports one atom under its label, and returns the function that ends it. */
function reportJotaiAtom(store: JotaiStore, atom: JotaiAtom<unknown>, identify: string) {
  // (A promise settles after this function has returned, so `stateReport` is there by then)
  const readValue = createAtomValueReader(store, atom, () => stateReport.reportChange());
  // (Reported before it is subscribed to: a value its `onMount` sets is then a change)
  const stateReport = reportState('jotai', identify, readValue);
  const valueBeforeMount = readStoredValue(store, atom);
  let mounted = false;
  let unsubscribe: () => void;
  try {
    // (What the store announces while it mounts the atom is left to the comparison below)
    unsubscribe = store.sub(atom, () => mounted && stateReport.reportChange());
  } catch (error) {
    // The atom's own `onMount` threw, out of the store: the app hears of it as it would
    // from a component, and this atom is not left connected to a store it is not in
    stateReport.stopReporting();
    throw error;
  }
  // What mounting wrote (an `onMount` that sets its atom, or one of an atom it reads) is
  // announced to the listener being added by Jotai 2.10.3 and later, and not by the
  // versions before: so it is found the same way on all of them, by comparing what the
  // atom holds now with what it held before it was mounted
  mounted = true;
  if (!Object.is(readStoredValue(store, atom), valueBeforeMount)) {
    stateReport.reportChange();
  }
  return () => {
    unsubscribe();
    stateReport.stopReporting();
  };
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
 * would, and leaves no atom of the call connected.
 */
export function reportJotaiAtoms<Atoms extends Record<string, JotaiAtom<unknown>>>(
  store: JotaiStore,
  atoms: Atoms & ReportedJotaiAtoms<Atoms>,
): () => void {
  const stops: Array<() => void> = [];
  try {
    for (const label of Object.keys(atoms)) {
      stops.push(reportJotaiAtom(store, atoms[label], label));
    }
  } catch (error) {
    // One atom could not be mounted: the ones before it are ended, since no function
    // that could end them is returned
    stops.forEach((stop) => stop());
    throw error;
  }
  return () => stops.forEach((stop) => stop());
}
