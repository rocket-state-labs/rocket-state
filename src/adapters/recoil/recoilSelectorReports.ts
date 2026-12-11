import type { RecoilValue, Snapshot } from 'recoil';
import type { RecoilNodeReports } from './recoilNodeReports';

/** What Recoil tells of one node: `Snapshot.getInfo_UNSTABLE`, or the hook's function. */
type ReadNodeInfo = Snapshot['getInfo_UNSTABLE'];

/**
 * Where a look at the selectors reads them: `snapshot` lists the nodes Recoil knows, and
 * `readInfo` tells of each. From 0.5.0 `readInfo` is Recoil's
 * `useGetRecoilValueInfo_UNSTABLE()`, which tells of the root's current state and names
 * the components subscribed to each node (`namesComponents`); before, it is the
 * snapshot's `getInfo_UNSTABLE`, which names none.
 */
export interface SelectorLook {
  snapshot: Snapshot;
  readInfo: ReadNodeInfo;
  namesComponents: boolean;
}

/**
 * The selectors of one `<RecoilRoot>`, by the value Recoil already has for each: a
 * selector is never run here. Recoil computes a selector when it is read, so its value
 * for a new state exists only once React has rendered the components that read it: each
 * transaction is noted as it happens, and looked at after the render that follows it.
 */
export interface RecoilSelectorReports {
  /**
   * Notes the nodes a transaction modified, and asks for the render after which they are
   * looked at (`renderAfterTransaction` is handed the transaction's number).
   */
  noteTransaction(modifiedNodes: Iterable<RecoilValue<unknown>>): void;
  /**
   * Looks at the selectors downstream of every node noted, and at every selector not
   * reported yet (each one Recoil knows, at the first look), unless a transaction later
   * than `transactionRendered` has been noted: that one is looked at after the render
   * that follows it.
   */
  lookAfterRender(transactionRendered: number, look: SelectorLook): void;
}

function hasAny(items: Iterable<unknown>): boolean {
  return !items[Symbol.iterator]().next().done;
}

export function createRecoilSelectorReports(
  nodeReports: RecoilNodeReports,
  renderAfterTransaction: (transaction: number) => void,
): RecoilSelectorReports {
  let lastTransaction = 0;
  // What a selector that is loading is reported as: one promise, so that a look that
  // finds it still loading reports nothing new
  const stillLoading = new Promise<never>(() => {});
  const nodesModified = new Map<string, RecoilValue<unknown>>();

  /** Whether a mounted component reads the node, or a node downstream of it. */
  function isRead(readInfo: ReadNodeInfo, node: RecoilValue<unknown>): boolean {
    // (In brackets: the build's list of names it shortens has `subscribers` on it)
    const subscribers = readInfo(node)['subscribers'];
    if (hasAny(subscribers.components)) {
      return true;
    }
    for (const downstreamNode of subscribers.nodes) {
      if (hasAny(readInfo(downstreamNode)['subscribers'].components)) {
        return true;
      }
    }
    return false;
  }

  function lookAtSelector(look: SelectorLook, node: RecoilValue<unknown>): void {
    const nodeInfo = look.readInfo(node);
    if (nodeInfo.type !== 'selector') {
      return;
    }
    // `loadable` peeks: Recoil looks its cache up by the current values of what the
    // selector read, so a value found is the one for this state, and none found means
    // it was not computed for this state
    const loadable = nodeInfo.loadable;
    if (loadable !== undefined) {
      // (Before 0.2.0 Recoil keeps a selector that is loading, with its promise)
      nodeReports.reportContents(node.key, 'selector', loadable.contents);
      return;
    }
    // From 0.2.0 Recoil keeps nothing of a selector that is loading. One that a mounted
    // component reads was computed as that component rendered: not found, it is loading
    // (known from 0.5.0: `useReportRecoilState.ts`)
    if (look.namesComponents && isRead(look.readInfo, node)) {
      nodeReports.reportContents(node.key, 'selector', stillLoading);
      return;
    }
    // Not computed for this state, and nothing reads it: what was reported would be stale
    nodeReports.forget(node.key);
  }

  return {
    noteTransaction(modifiedNodes) {
      for (const node of modifiedNodes) {
        nodesModified.set(node.key, node);
      }
      lastTransaction += 1;
      renderAfterTransaction(lastTransaction);
    },
    lookAfterRender(transactionRendered, look) {
      // A later transaction may be in Recoil's state already and not rendered yet (one an
      // effect of this same render made): a selector it changed would be found with no
      // value, and taken for one nothing reads
      if (transactionRendered !== lastTransaction) {
        return;
      }
      const nodesToLookAt = new Map<string, RecoilValue<unknown>>();
      for (const node of nodesModified.values()) {
        nodesToLookAt.set(node.key, node);
        for (const downstreamNode of look.readInfo(node)['subscribers'].nodes) {
          nodesToLookAt.set(downstreamNode.key, downstreamNode);
        }
      }
      nodesModified.clear();
      // A selector first read since the last look (by a component that mounted) caused
      // no transaction: it is found here
      for (const node of look.snapshot.getNodes_UNSTABLE({ isInitialized: true })) {
        if (!nodeReports.hasSeen(node.key)) {
          nodesToLookAt.set(node.key, node);
        }
      }
      for (const node of nodesToLookAt.values()) {
        lookAtSelector(look, node);
      }
    },
  };
}
