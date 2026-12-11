import { DefaultValue, type RecoilValue, type Snapshot } from 'recoil';
import type { RecoilNodeReports } from './recoilNodeReports';

/**
 * Reports the atoms among `nodes`, as `snapshot` has them: every atom that has been read,
 * as the reporter mounts, and then the atoms each transaction modified. Selectors among
 * them are left to `recoilSelectorReports.ts`.
 */
export function reportAtoms(
  nodeReports: RecoilNodeReports,
  snapshot: Snapshot,
  nodes: Iterable<RecoilValue<unknown>>,
): void {
  for (const node of nodes) {
    // `getInfo_UNSTABLE` peeks: it evaluates nothing, so no selector runs and no request
    // starts because of the reporter
    const nodeInfo = snapshot.getInfo_UNSTABLE(node);
    const loadable = nodeInfo.loadable;
    // An atom whose default is a selector holds Recoil's `DefaultValue` until it is set:
    // its value is then the selector's, which is not known here without running it
    if (
      nodeInfo.type !== 'atom' ||
      loadable === undefined ||
      loadable.contents instanceof DefaultValue
    ) {
      continue;
    }
    // (An atom that is loading holds the promise it waits for, and one that failed holds
    // its error: the wire writes each as one. Recoil makes a transaction of the atom as
    // its promise settles, and it is reported again then)
    nodeReports.reportContents(node.key, 'atom', loadable.contents);
  }
}
