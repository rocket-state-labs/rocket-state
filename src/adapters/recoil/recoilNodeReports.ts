import { reportState, type StateReport } from '../reportedState';
import { describeRecoilNode, type RecoilNodeDescription } from './recoilNodeDescription';

/** The label a node is reported under; `undefined` leaves the node out. */
export type IdentifyRecoilNode = (
  key: string,
  description: RecoilNodeDescription,
) => string | undefined;

/**
 * The nodes Recoil makes for itself, left out: an atom's fallback to its default
 * (`__withFallback`, and a family's `__atomFamily/Default` before 0.3.0), the helpers
 * `waitForAll()` and the others, `noWait()`, `constSelector()` and `errorSelector()`, and
 * recoil-relay's wrappers.
 */
const RECOIL_OWN_NODE = /__withFallback$|\/Default|^__(waitFor|noWait|constant|error)|__Wrapper/;

/**
 * The atoms and selectors of one `<RecoilRoot>`, each reported as a piece of state of its
 * own, under the label `identify` gives its key (with a number, `count#2`, while another
 * root reports a node under that label).
 */
export interface RecoilNodeReports {
  /**
   * Reports what a node holds now (its value, its error, or the promise it waits for
   * while it loads, which the wire writes as one), if it is not what was reported last.
   */
  reportContents(key: string, type: 'atom' | 'selector', contents: unknown): void;
  /**
   * For a selector that holds nothing Recoil knows now (nothing computes it): if it was
   * reported, its label ends, and it is reported afresh once it holds something again.
   */
  forget(key: string): void;
  /** Whether the node is reported now, or was left out. */
  hasSeen(key: string): boolean;
  stopReportingAll(): void;
}

export function createRecoilNodeReports(identify: IdentifyRecoilNode): RecoilNodeReports {
  // What each node reported held when it was last seen, kept whether or not a session is
  // on: a session that starts later reads it here (the snapshot it was seen in is
  // Recoil's to release), and a node first seen while none was on is in it too
  const latestContents = new Map<string, unknown>();
  const nodeReports = new Map<string, StateReport>();
  // The label of every node `identify` was asked of (`undefined`: left out), so that it
  // is asked once per key
  const labels = new Map<string, string | undefined>();

  function labelOf(key: string, type: 'atom' | 'selector'): string | undefined {
    if (!labels.has(key)) {
      let label: string | undefined;
      try {
        label = RECOIL_OWN_NODE.test(key)
          ? undefined
          : identify(key, describeRecoilNode(key, type));
      } catch {
        // `identify` runs inside Recoil's transaction: a key it cannot name is left
        // out, rather than its error thrown into the app
      }
      labels.set(key, label);
    }
    return labels.get(key);
  }

  return {
    reportContents(key, type, contents) {
      const nodeReport = nodeReports.get(key);
      if (nodeReport !== undefined) {
        if (!Object.is(latestContents.get(key), contents)) {
          latestContents.set(key, contents);
          nodeReport.reportChange();
        }
        return;
      }
      const label = labelOf(key, type);
      if (label === undefined) {
        // (Left out, and its value is not kept)
        return;
      }
      latestContents.set(key, contents);
      // (Numbered: two roots are two stores of the same keys, each with a reporter)
      nodeReports.set(
        key,
        reportState('recoil', label, () => latestContents.get(key), 'number'),
      );
    },
    forget(key) {
      const nodeReport = nodeReports.get(key);
      if (nodeReport === undefined) {
        return;
      }
      latestContents.delete(key);
      nodeReport.stopReporting();
      nodeReports.delete(key);
    },
    hasSeen(key) {
      return nodeReports.has(key) || (labels.has(key) && labels.get(key) === undefined);
    },
    stopReportingAll() {
      for (const nodeReport of nodeReports.values()) {
        nodeReport.stopReporting();
      }
      nodeReports.clear();
      latestContents.clear();
      labels.clear();
    },
  };
}
