import type {
  JotaiAtom,
  JotaiStore,
  ReportedJotaiAtoms,
  ReportJotaiAtomsOptions,
} from './jotaiTypes';
import { reportJotaiAtom, stopEvery } from './reportJotaiAtom';
import { watchStoreWrites } from './storeWrites';

/**
 * Reports what Jotai atoms hold, and every change of them, to the MCP session that is
 * on, each under its own label: `reportJotaiAtoms(store, { Cart: cartAtom, User: userAtom })`,
 * with the store the app gives its `<Provider>`, or `getDefaultStore()`. Returns the
 * function that ends all of it: while a session is on, the server is told each label
 * ended. Atoms of two stores are reported by two calls, under labels of their own. Two
 * calls under the same labels (a `<Provider>` per row, each reported) report one value
 * per label: the server shows the atom of the store that changed last, and in
 * development a warning says so, once per label (for the first three labels of a program).
 *
 * Each atom is subscribed to in the store, which mounts it: its `onMount` runs now, not
 * when a component first uses it, and it stays mounted (a derived atom keeps its
 * dependencies mounted too) until the function this returns is called, which unmounts
 * what it mounted. So an atom that fetches when it is mounted (a query atom) starts
 * fetching as reporting starts, and one that starts a machine or a subscription starts
 * it then. This holds whether or not a session is on, so connect it only where the
 * session is turned on (in development). Call it in the browser, from an effect or from
 * code that runs only on the client, not at the top of a module that also runs while a
 * server renders: there the default store is shared by every request, and the atoms
 * would stay mounted on it. With a `<Provider>` that is given no store, the store is
 * reached with Jotai's `useStore()` in a component inside it:
 *
 * ```tsx
 * function ReportAtoms() {
 *   const store = useStore();
 *   useEffect(() => reportJotaiAtoms(store, { Cart: cartAtom }), [store]);
 *   return null;
 * }
 * ```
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
 * pending (`{ __type: 'Promise' }`; Jotai 2.0.0 to 2.8.4 write a `status` on the promise,
 * shown as `value: { status: 'pending' }` beside), then as the value it resolved to, or as
 * `{ promiseRejectedWith: reason }` when it was rejected (no rejection is left unhandled);
 * an atom whose read throws is reported as what it threw. Reporting does nothing
 * until a session is on (`rocketStateMcp.enable()`, or `rocketStateReduxDevTools.enable({ mcp })`
 * in an app that has pods as well), and never throws into the store.
 *
 * **An atom held in the value of a reported atom is read through**, as Jotai's guides
 * teach to hold them ("atoms in atom", `splitAtom`): where the value is an atom
 * (`atom(nameAtom)`), and where an item of a list (`atom([atom(1), atom(2)])`, the value
 * of `splitAtom(todosAtom)`) or a property of a plain object is an atom, that atom is
 * replaced by what the store holds for it now, shown as a reported atom is (its promise,
 * then what it settled to; what its read threw; `null` for a write-only atom). So an
 * agent reads `Todos[1].done` as it is, not Jotai's own object for the atom, whose
 * `init` is the value it started with. Only the value and the first level inside it are
 * looked at: an atom deeper in, or one in the value of a held atom, is shown as Jotai's
 * object. An atom is told apart by a `read` function and a `toString` function of its
 * own, whose text is `atom` and a number (`atom12`): what every atom `atom()` makes has.
 * Writing a held atom does not change the value that holds it, so each held atom a
 * report finds is subscribed to, which mounts it (its `onMount` runs), and its changes are
 * reported under the label of the atom that holds it, with the write that made them as
 * above; it is unsubscribed (and unmounted, unless the app uses it) when a report no
 * longer finds it, and when the function this returns is called. Reports are made only
 * while a session is on: no held atom is mounted before the first, and one that leaves
 * the value while none is on stays mounted until the next. What the `onMount` or
 * `onUnmount` of a held atom throws is handed on to no one, as it runs when a report
 * finds the atom, not when the app chose. While held atoms are found, each change heard
 * of reads every one of them again, from the store, to compare.
 *
 * An atom whose `onMount` throws makes this call throw, as mounting it in a component
 * would: up to Jotai 2.12.1 the error itself (the first, if several threw), and from
 * 2.12.2 an `AggregateError` whose `errors` hold it (in Jotai 3, where the runtime has
 * no `AggregateError`, an `Error` with those `errors`). The call then ends every atom of
 * the call, that one included: none of them reports anything more, and each is unmounted
 * as it is when a component that uses it unmounts. The function this returns hands on,
 * the same way, the first error an `onUnmount` threw, after it has ended every atom.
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
