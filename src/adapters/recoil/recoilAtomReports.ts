import { DefaultValue, type RecoilValue, type Snapshot } from 'recoil';
import { reportState, type StateReport } from '../reportedState';

/** The label an atom is reported under, from its key; `undefined` leaves the atom out. */
export type IdentifyRecoilAtom = (key: string) => string | undefined;

/**
 * The atoms of one `<RecoilRoot>`, each reported as a piece of state of its own. It is
 * told which atoms to look at in which snapshot: every atom that has been read, as the
 * reporter mounts, and then the atoms each transaction modified.
 */
export interface RecoilAtomReports {
  reportAtoms(snapshot: Snapshot, nodes: Iterable<RecoilValue<unknown>>): void;
  stopReportingAll(): void;
}

export function createRecoilAtomReports(identifyAtom: IdentifyRecoilAtom): RecoilAtomReports {
  // What each atom reported held when it was last seen with a value, kept whether or not
  // a session is on: a session that starts later reads it here (the snapshot it was seen
  // in is Recoil's to release), and an atom first set while none was on is in it too
  const latestValues = new Map<string, unknown>();
  // (`undefined` for an atom `identify` left out, so that it is asked once per key)
  const atomReports = new Map<string, StateReport | undefined>();

  function reportAtom(snapshot: Snapshot, node: RecoilValue<unknown>): void {
    const key = node.key;
    const atomReport = atomReports.get(key);
    if (atomReport === undefined && atomReports.has(key)) {
      return;
    }
    // `getInfo_UNSTABLE` peeks: it evaluates nothing, so no selector runs and no request
    // starts because of the reporter. Selectors are derived state, and left out: Recoil
    // tells no transaction observer which of them changed
    const nodeInfo = snapshot.getInfo_UNSTABLE(node);
    const loadable = nodeInfo.loadable;
    if (nodeInfo.type !== 'atom' || loadable === undefined || loadable.state === 'loading') {
      return;
    }
    // An atom whose default is a selector holds Recoil's `DefaultValue` until it is set:
    // its value is then the selector's, which is not known here without running it
    if (loadable.contents instanceof DefaultValue) {
      return;
    }
    if (atomReport !== undefined) {
      // (An atom that failed holds its error, which the wire writes as one)
      latestValues.set(key, loadable.contents);
      atomReport.reportChange();
      return;
    }
    const label = identifyAtom(key);
    if (label === undefined) {
      // (Left out from now on, and its value is not kept)
      atomReports.set(key, undefined);
      return;
    }
    latestValues.set(key, loadable.contents);
    atomReports.set(
      key,
      reportState('recoil', label, () => latestValues.get(key)),
    );
  }

  return {
    reportAtoms(snapshot, nodes) {
      for (const node of nodes) {
        reportAtom(snapshot, node);
      }
    },
    stopReportingAll() {
      for (const atomReport of atomReports.values()) {
        atomReport?.stopReporting();
      }
      atomReports.clear();
      latestValues.clear();
    },
  };
}
