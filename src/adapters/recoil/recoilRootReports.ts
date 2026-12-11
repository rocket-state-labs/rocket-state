import type { RecoilValue, Snapshot } from 'recoil';
import { reportAtoms } from './recoilAtomReports';
import { createRecoilNodeReports, type IdentifyRecoilNode } from './recoilNodeReports';
import { createRecoilSelectorReports, type SelectorLook } from './recoilSelectorReports';

/** What a reporter does with its root while it is mounted. */
export interface RecoilRootReports {
  /** As the reporter mounts: every atom that has been read. */
  reportEveryAtomRead(snapshot: Snapshot): void;
  /** At every transaction, from Recoil's transaction observer. */
  reportTransaction(snapshot: Snapshot): void;
  /** For the selectors: see `RecoilSelectorReports`. */
  lookAfterRender(transactionRendered: number, look: SelectorLook): void;
  stopReportingAll(): void;
}

/**
 * The reports of one `<RecoilRoot>`. `renderAfterTransaction`, given for the selectors,
 * renders the reporter again after a transaction, with its number.
 */
export function createRecoilRootReports(
  identify: IdentifyRecoilNode,
  renderAfterTransaction: ((transaction: number) => void) | undefined,
): RecoilRootReports {
  const nodeReports = createRecoilNodeReports(identify);
  const selectorReports =
    renderAfterTransaction === undefined
      ? undefined
      : createRecoilSelectorReports(nodeReports, renderAfterTransaction);

  return {
    reportEveryAtomRead(snapshot) {
      reportAtoms(nodeReports, snapshot, snapshot.getNodes_UNSTABLE({ isInitialized: true }));
    },
    reportTransaction(snapshot) {
      // (An array: Recoil hands a list that can be walked once)
      const modifiedNodes = Array.from(snapshot.getNodes_UNSTABLE({ isModified: true }));
      reportAtoms(nodeReports, snapshot, modifiedNodes);
      // An atom first read since the last transaction (a family's member made as the app
      // runs, an atom an effect set up) caused no transaction of its own: it is found here
      const nodesNotSeen: Array<RecoilValue<unknown>> = [];
      for (const node of snapshot.getNodes_UNSTABLE({ isInitialized: true })) {
        if (!nodeReports.hasSeen(node.key)) {
          nodesNotSeen.push(node);
        }
      }
      reportAtoms(nodeReports, snapshot, nodesNotSeen);
      selectorReports?.noteTransaction(modifiedNodes);
    },
    lookAfterRender(transactionRendered, look) {
      selectorReports?.lookAfterRender(transactionRendered, look);
    },
    stopReportingAll() {
      nodeReports.stopReportingAll();
    },
  };
}
