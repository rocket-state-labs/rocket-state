import { readKeysVersion } from '../collectionKeys';
import { ComputedPodNode } from '../../computed';
import type { PodNode } from '../../node';
import { queueSubscriber, type TrackableSource } from '../../tracking';
import type { ListRow, RowElement } from '../../react/listRow';
import { ReactStore } from '../../react/readerStore';
import { lookAtComputedRows } from './computedEntryRows';
import {
  commitEntries,
  refreshNode,
  renderListAgain,
  wakeIfChanged,
  watchRow,
} from './entryRowsCommit';
import { NOTHING_RENDERED, type RenderedEntries } from './renderedEntries';

/**
 * The rows of `<Satellite.Each>` over a pod that holds a `Map` or a `Set` (2026-12-04):
 * one row per entry, in the collection's order, keyed by the entry's node. Reached only
 * through the switch of `rocket-state/collections/react`. A row is the list's own
 * (`ListRow` and `SatelliteRow`, with `<RowSubscription>` for what it reads outside its
 * entry); what is new is the store below, which finds a row by its entry's node where
 * `RowList` finds it by its position.
 */

/**
 * The store of one `<Satellite.Each>` over a `Map` or a `Set`, and its only subscriber,
 * as `RowList` is for a list: attached to the collection's node and to the node of
 * every entry on screen. Its snapshot is a counter that moves when the keys changed (the
 * list's component renders the rows again) or when rows read what changed (they are told
 * to render from `<EntryRowWaker>`, in a commit, as a list's rows are before React 19).
 *
 * All fields are assigned in the constructor, in the same order.
 */
export class EntryRows extends ReactStore {
  /** What React has on screen, and the latest render (committed or not). */
  committed: RenderedEntries;
  latest: RenderedEntries;
  /** The node of the pod that holds the collection. */
  readonly listNode: PodNode<unknown>;
  /** `listNode` is a computed pod's: its rows are looked at as `lookAtComputedRows` says. */
  readonly isOfComputedPod: boolean;
  /** The keys when the list's component last rendered (`readKeysVersion`). */
  shapeSeen: number;
  /** The keys changed and the render that follows has not happened yet. */
  needsRender: boolean;
  updateCount: number;
  /** `true` from the first change of a launch until the launch closes. */
  isQueued: boolean;
  /** Entry nodes that reported a change during the launch in progress. */
  changedNodes: PodNode<unknown>[];
  /** Rows that are told to render at the next commit of `<EntryRowWaker>`. */
  rowsToRender: ListRow[];
  readonly getSnapshot: () => number;
  readonly commitEffect: () => void;

  /**
   * (Made by `storeFor`, as a `RowList` is. The store of the render before may be a
   * `RowList`: the same pod held `null`, or a list, then)
   */
  constructor(
    listNode: PodNode<unknown>,
    unusedSecond: undefined,
    unusedThird: undefined,
    latestStore: ReactStore | undefined,
  ) {
    super(latestStore);
    // What is on screen is what React last committed, whatever the subscription (see
    // `RowList`): a hidden `<Activity>` keeps its rows and drops its subscriptions
    const storeOnScreen = latestStore?.storeOnScreen ?? latestStore;
    this.storeOnScreen = storeOnScreen;
    this.isFromServerHtml = storeOnScreen !== undefined && storeOnScreen.isFromServerHtml;
    this.committed = NOTHING_RENDERED;
    this.latest = NOTHING_RENDERED;
    this.listNode = listNode;
    this.isOfComputedPod = listNode instanceof ComputedPodNode;
    this.shapeSeen = 0;
    this.needsRender = false;
    this.updateCount = 0;
    this.isQueued = false;
    this.changedNodes = [];
    this.rowsToRender = [];
    // Below zero, where a `RowList`'s counter never is: when the pod changes hands
    // between the two (it held `null`, then a list), the snapshot React compares with
    // the one it rendered last is another, and React does not throw the render away as
    // one in which nothing changed
    this.getSnapshot = () => ~readUpdateCount(this);
    this.commitEffect = () => {
      this.storeOnScreen = undefined;
      commitEntries(this, this.latest);
    };
  }

  /**
   * `true` for a render of the rows of `listNode`. The second argument is `undefined`
   * here and a boolean for a `RowList`, so neither store is taken for the other.
   */
  isFor(listNode: PodNode<unknown>, isList: unknown): boolean {
    return this.listNode === listNode && isList === undefined;
  }

  onDependencyChanged(source: TrackableSource): void {
    const node = source as PodNode<unknown>;
    if (node === this.listNode) {
      // Looked at at every change: a launch can take a key out and put it back last
      readUpdateCount(this);
    } else if (this.needsRender) {
      // The list is about to render again, and looks at every row itself
      return;
    } else {
      this.changedNodes.push(node);
    }
    if (!this.isQueued) {
      this.isQueued = true;
      queueSubscriber(this);
    }
  }

  override connectStore(onStoreChange: () => void): () => void {
    const disconnect = super.connectStore(onStoreChange);
    // A computed pod expects to be up to date as a subscriber attaches (see
    // `ReactStore.connectStore`); one that fails now is met by the list's next render
    if (!refreshNode(this.listNode)) {
      renderListAgain(this);
    }
    this.listNode.addSubscriber(this);
    // Rows on screen only after a subscription was dropped and made again (`<StrictMode>`,
    // a hidden `<Activity>` shown again): attached to again, and looked at for a change
    this.committed.rowElements.forEach((element) => watchRow(this, element.props.listRow));
    if (this.needsRender || this.rowsToRender.length > 0) {
      onStoreChange();
    }
    return disconnect;
  }

  override disconnectStore(): void {
    super.disconnectStore();
    // Every entry the rows were attached to is among the collection's named children
    this.listNode.namedChildren?.forEach((childNode) => childNode.removeSubscriber(this));
    this.listNode.removeSubscriber(this);
  }

  /** The launch that changed something at or below the collection has closed. */
  run(): void {
    this.isQueued = false;
    if (this.isOfComputedPod) {
      lookAtComputedRows(this);
    }
    const changedNodes = this.changedNodes;
    if (changedNodes.length > 0) {
      this.changedNodes = [];
      if (!this.needsRender) {
        const { rowElements, entryPositions } = this.committed;
        for (const node of changedNodes) {
          const position = entryPositions.get(node);
          // (No row: the entry was added by a render React has not committed)
          if (position !== undefined) {
            wakeIfChanged(this, (rowElements[position] as RowElement).props.listRow);
          }
        }
      }
    }
    if (this.needsRender || this.rowsToRender.length > 0) {
      this.onStoreChange?.();
    }
  }
}

/** The snapshot. Looking at the keys here as well catches a change made before React subscribed. */
function readUpdateCount(entryRows: EntryRows): number {
  if (!entryRows.needsRender && readKeysVersion(entryRows.listNode) !== entryRows.shapeSeen) {
    entryRows.needsRender = true;
    entryRows.updateCount += 1;
  }
  return entryRows.updateCount;
}
