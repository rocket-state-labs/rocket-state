import type {
  JotaiAtom,
  JotaiFamily,
  JotaiFamilyEvent,
  JotaiStore,
  ReportJotaiFamilyOptions,
} from './jotaiTypes';
import { describeParam } from './memberNames';
import { reportJotaiAtom, stopEvery } from './reportJotaiAtom';
import { watchStoreWrites } from './storeWrites';

const CANNOT_LIST =
  'reportJotaiFamily: this family cannot list its atoms. It needs getParams() and ' +
  'unstable_listen(): use atomFamily() of jotai/utils from Jotai 2.9.2, or of jotai-family';

/**
 * Reports every member of a Jotai family of atoms, and every change of them, to the MCP
 * session that is on, as `reportJotaiAtoms` reports an atom: each under the name of the
 * family and its param, `Todo:3`. Returns the function that ends all of it.
 *
 * ```ts
 * const todoFamily = atomFamily((id: number) => atom({ title: '', done: false }));
 * reportJotaiFamily(store, todoFamily, { identify: 'Todo' });
 * ```
 *
 * The family must be able to list its members: `atomFamily()` of `jotai/utils` from Jotai
 * 2.9.2 (deprecated from 2.16.0, gone in Jotai 3), or of the `jotai-family` package. Given
 * one that cannot (the `atomFamily()` of Jotai 2.0.0 to 2.9.1), this throws an error that
 * says so, in development and production alike. It reads the members with the family's
 * `getParams()` and calls the family with each param, as the app does (which runs the
 * family's `areEqual` and `shouldRemove`, if it has them), and it hears of the members made
 * and removed after with `unstable_listen()`, which Jotai marks as able to change without
 * notice: every use of it is guarded, so that what it hands on can never make the app's
 * call of the family throw, and if the method is missing or fails, this throws the same
 * error.
 *
 * A param that is a string or a number names its member as it is (`Todo:3`); any other is
 * named by `options.identifyParam(param)`, else by its JSON, with the properties of every
 * object in the order of their names (`Cell:{"x":1,"y":2}`). A param that JSON cannot hold
 * (a `bigint`, an object that holds itself), or for which `identifyParam` throws, is named
 * by its kind (`Cell:[object Object]`). Two members that would have one name (two objects
 * with the same JSON, in a family with no `areEqual`) are both reported: the later one
 * under the name followed by `#2`, then `#3`, until its name is free. The names of other
 * calls are not looked at.
 *
 * The members that exist at this call are reported now, and mounted now. A member the
 * family makes later is reported once the code that made it has finished (in a microtask,
 * so that it is not mounted while a component renders): what it holds then is its first
 * report. A member the family removes (`remove(param)`, `setShouldRemove()`) is ended at
 * once: it reports nothing more, and is unmounted (the server keeps the last value it
 * was told, as it does for every report that ends). Every member is read and mounted in
 * the store given here, whichever store the app uses it in.
 *
 * Each member is reported exactly as by `reportJotaiAtoms`: subscribed to, so it is
 * mounted while it is reported (its `onMount` runs, a query atom starts fetching), with
 * the atoms its value holds read through, and with the write that made each change
 * (`store.set(todoFamily(3), ...)` is `{ type: 'Todo:3' }`; a write-only atom named in
 * the `actions` of a `reportJotaiAtoms` call of the same store names its writes here too).
 * So it costs what that costs, for every member: a family the app never cleans up grows
 * as the app's own does, and so does what this keeps mounted. A member whose `onMount`
 * throws as this call reports it makes this call throw that error, and ends every member
 * (as `reportJotaiAtoms` does); one made later whose `onMount` throws is reported as it
 * was then and nothing after, and the error is handed on to no one (no code of the app's
 * is calling). The function
 * this returns ends every member, and hands on the first error an `onUnmount` threw.
 */
export function reportJotaiFamily<Param>(
  store: JotaiStore,
  family: JotaiFamily<Param>,
  options: ReportJotaiFamilyOptions<Param>,
): () => void {
  if (typeof family.getParams !== 'function') {
    throw new Error(CANNOT_LIST);
  }
  // Each member reported, under its name, with the functions that end it
  const memberLabels = new Map<JotaiAtom<unknown>, string>();
  const labelsInUse = new Set<string>();
  const memberStops = new Map<JotaiAtom<unknown>, Array<() => void>>();
  const reportsIfChanged = new Map<JotaiAtom<unknown>, () => void>();
  // The members the family made since the last of them was reported
  const createdMembers = new Map<JotaiAtom<unknown>, Param>();
  let isEnded = false;
  const [describeWrite, stopWatching] = watchStoreWrites(store, {
    namedAtoms: memberLabels,
    reportedAtoms: memberLabels,
    reportChangedAtoms: () => reportsIfChanged.forEach((reportIfChanged) => reportIfChanged()),
  });

  const reportMember = (param: Param, member: JotaiAtom<unknown>) => {
    if (isEnded || memberLabels.has(member)) {
      return;
    }
    const name = `${options.identify}:${describeParam(param, options.identifyParam)}`;
    let label = name;
    for (let count = 2; labelsInUse.has(label); count += 1) {
      label = `${name}#${count}`;
    }
    labelsInUse.add(label);
    memberLabels.set(member, label);
    const stops: Array<() => void> = [];
    memberStops.set(member, stops);
    reportsIfChanged.set(member, reportJotaiAtom(store, member, label, describeWrite, stops));
  };
  const endMember = (member: JotaiAtom<unknown>) => {
    createdMembers.delete(member);
    const stops = memberStops.get(member) ?? [];
    labelsInUse.delete(memberLabels.get(member)!);
    memberLabels.delete(member);
    memberStops.delete(member);
    reportsIfChanged.delete(member);
    return stopEvery(stops);
  };
  const reportCreatedMembers = () => {
    for (const [member, param] of createdMembers) {
      createdMembers.delete(member);
      try {
        reportMember(param, member);
      } catch {
        endMember(member);
      }
    }
  };
  // Called inside the app's call of the family, or of its `remove()`: it never throws
  // there, whatever shape a later release gives the event
  const onFamilyEvent = (event: JotaiFamilyEvent<Param>) => {
    try {
      if (isEnded) {
        return;
      }
      if (event.type === 'CREATE') {
        if (createdMembers.size === 0) {
          void Promise.resolve().then(reportCreatedMembers);
        }
        createdMembers.set(event.atom, event.param);
      } else if (event.type === 'REMOVE') {
        endMember(event.atom);
      }
    } catch {
      // (Nothing is reported of that event)
    }
  };

  let stopListening: unknown;
  try {
    stopListening = family.unstable_listen(onFamilyEvent);
  } catch {
    // (Told apart below, as a family that has no such method is)
  }
  const endAll = () => {
    isEnded = true;
    const thrown = [...memberStops.keys()].flatMap(endMember);
    stopEvery([stopListening as () => void, stopWatching]);
    return thrown;
  };
  if (typeof stopListening !== 'function') {
    endAll();
    throw new Error(CANNOT_LIST);
  }
  try {
    for (const param of Array.from(family.getParams())) {
      reportMember(param, family(param));
    }
  } catch (error) {
    endAll();
    throw error;
  }
  return () => {
    const thrown = endAll();
    if (thrown.length > 0) {
      throw thrown[0];
    }
  };
}
