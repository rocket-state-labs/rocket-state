import { ComputedPodNode } from '../computed';
import { PodNode, type PodNodeOptions } from '../node';
import { runFirstTime, Satellite } from '../satellite';
import {
  holdSubscribers,
  launchPods,
  notePreviewCache,
  readAsOf,
  runUntracked,
  stateRecord,
  type QueuedSubscriber,
  type ReactiveSubscriber,
} from '../tracking';
import { releaseHeld } from './syncExternalStore';

// The code below is made the first time a computed list is shown (`createListCopies`): a
// function or a method declared at the top of a module is created as the page loads, at
// about 180 bytes of heap each whether it runs or not, and one inside a function that has
// not run costs about 15. A page that shows no computed list never makes these.
type ListCopies = ReturnType<typeof createListCopies>;
let listCopies: ListCopies | undefined;

/** What `<Satellite.Each>` follows when it is given a computed list (see `createListCopies`). */
export type ComputedListCopy = InstanceType<ListCopies['ComputedListCopy']>;

/**
 * The node a `<Satellite.Each>` follows: the list's own, or, for a computed list,
 * the plain copy of it. Called while the list's component renders.
 */
export function copyOfComputedList(computedListNode: ComputedPodNode<unknown>): PodNode<unknown> {
  return (listCopies ??= createListCopies()).copyOfComputedList(computedListNode);
}

function createListCopies() {
  /** The copy exists for the rows alone: it is no app state, and `restorePods()` leaves it be. */
  const LIST_COPY_OPTIONS: PodNodeOptions<unknown> = { restorable: false };

  /**
   * What `<Satellite.Each>` follows when it is given a computed list.
   *
   * The rows of a list are followed through the writes made to it: a write tells the
   * list which item changed, moves each item's pod along with its item, and says so
   * at once. A computed list has no writes. It is worked out anew, and only when it
   * is read. So the rows are given a plain list pod that holds the very array the
   * computed list holds, and follow that one as they follow any list:
   *
   *  - While anything follows the copy (a list of rows, or a component, a listener or
   *    a satellite that reads a row's pod it was given), a satellite writes each new
   *    result into the copy. An item that is the same object as before keeps its pod
   *    and its row; only the rows whose item is another object hear of it.
   *  - While nothing does there is no satellite, so a computed list nobody shows is
   *    not kept listening to its sources.
   *  - The render that is about to read the copy brings it up to date itself
   *    (`copyOfComputedList`): the satellite may be waiting for its turn (a
   *    `useSyncedPod` write wakes it in its commit), and the render reads what the
   *    computed list holds now.
   */
  class ComputedListCopy extends PodNode<unknown> {
    readonly computedListNode: PodNode<unknown>;
    /** Writes every new result into this copy; present only while something follows it. */
    listCopier: Satellite | undefined;
    /** Woken by a write a render made (`copyOfComputedList`), and not told yet. */
    readonly heldCopyReaders: Set<QueuedSubscriber>;

    constructor(computedListNode: PodNode<unknown>) {
      super(undefined, undefined, '', LIST_COPY_OPTIONS);
      this.computedListNode = computedListNode;
      this.listCopier = undefined;
      this.heldCopyReaders = new Set();
    }

    /**
     * The copy is no state of its own: as of an earlier moment (the record a hydrating
     * page keeps, `src/react/hydration.ts`), it holds what the computed list was then,
     * and a row's pod reads what that row was then. So that is what the record notes
     * for it at its first write since the record started, whatever the copy held then
     * (nothing yet, or a result nobody had copied).
     */
    override hydrate(value: unknown): void {
      const record = stateRecord?.deref();
      if (record !== undefined && !record.rootValuesBefore.has(this)) {
        let valueThen = this.currentValue;
        try {
          // (Untracked: the satellite or render that writes the copy does not read its sources)
          valueThen = readAsOf(record, () => runUntracked(() => this.computedListNode.peek()));
        } catch {
          // (It could not be worked out then either: a reader as of then meets what the copy held)
        }
        record.rootValuesBefore.set(this, valueThen);
      }
      if (notePreviewCache !== undefined) {
        // A result worked out from a synced pod's write that React may never commit:
        // the copy and its pods are given back what they were if it does not
        notePreviewCache(this, this.currentValue, undefined);
      }
      super.hydrate(value);
    }

    override addSubscriber(subscriber: ReactiveSubscriber): void {
      super.addSubscriber(subscriber);
      if (this.listCopier === undefined) {
        this.listCopier = new Satellite(() => {
          if (!isFollowed(this)) {
            // The last list left, and since then the last reader of a row's pod
            stopCopying(this);
            return;
          }
          try {
            takeResult(this, this.computedListNode.get());
          } catch {
            // The computed list failed. That is for the component that shows it to
            // meet, in its render, where an error boundary catches it; thrown from
            // here it would reach whoever wrote the pod the list reads, and the rows
            // on screen would stay as they were. The copy is emptied, which makes
            // the list's component render, and that render reads the computed list.
            this.hydrate(undefined);
          }
          // Those a render's write to the copy woke are told now, or at the commit of
          // a list of the copy (`RowList`), whichever comes first
          releaseHeld(this.heldCopyReaders);
        }, undefined);
        runFirstTime(this.listCopier);
      }
    }

    /**
     * Only the copy itself hears of who leaves it. When the last list of rows does, a
     * row's pod it gave out may still be read by a component that holds it: then the
     * copy is fed until its satellite finds nobody following it any more.
     */
    override removeSubscriber(subscriber: ReactiveSubscriber): void {
      super.removeSubscriber(subscriber);
      if (!isFollowed(this)) {
        stopCopying(this);
      }
    }
  }

  function stopCopying(listCopy: ComputedListCopy): void {
    listCopy.listCopier?.disconnectSubscriber();
    listCopy.listCopier = undefined;
    listCopy.heldCopyReaders.clear();
  }

  /** `true` when something is subscribed to `node`, or to a pod anywhere inside it. */
  function isFollowed(node: PodNode<unknown> | undefined): boolean {
    return (
      node !== undefined &&
      (node.subscribers !== undefined ||
        node.itemNodes?.some(isFollowed) === true ||
        Array.from(node.namedChildren?.values() ?? []).some(isFollowed))
    );
  }

  /**
   * Gives the copy the computed list's latest result (`hydrate` ignores the array the
   * copy already holds, and takes any other as it is).
   *
   * A list pod matches a new array of the same length to the old one by position: right
   * for a swap, a sort, a new page, or an item replaced where it was. But a computed
   * list often comes out as long as it was with one item gone and another added (a
   * filter, the newest ten), and by position every row between the two would be
   * another item's. So when an item that stays has moved and others came or went, the
   * copy is first given only the items that stay: that is another length, which makes
   * each item's pod follow its item, and the rows with it.
   */
  function takeResult(listCopy: ComputedListCopy, nextItems: unknown): void {
    const items = listCopy.currentValue;
    if (
      !Array.isArray(items) ||
      !Array.isArray(nextItems) ||
      items === nextItems ||
      items.length !== nextItems.length
    ) {
      listCopy.hydrate(nextItems);
      return;
    }
    const previousItems = new Set<unknown>(items);
    let hasItemThatMoved = false;
    const itemsThatStay = nextItems.filter((item, index) => {
      if (typeof item !== 'object' || !previousItems.has(item)) {
        return false;
      }
      if (items[index] !== item) {
        hasItemThatMoved = true;
      }
      return true;
    });
    if (!hasItemThatMoved || itemsThatStay.length === items.length) {
      // Every item that stays is where it was, or all stay and are in another order
      listCopy.hydrate(nextItems);
      return;
    }
    // One launch, so that the rows hear of both steps as one change
    launchPods(() => {
      listCopy.hydrate(itemsThatStay);
      listCopy.hydrate(nextItems);
    });
  }

  /** One copy per computed list, shared by every `<Satellite.Each>` that shows it. */
  const listCopies = new WeakMap<PodNode<unknown>, ComputedListCopy>();

  /**
   * The node a `<Satellite.Each>` follows: the list's own, or, for a computed list,
   * the plain copy of it. Called while the list's component renders.
   */
  function copyOfComputedList(computedListNode: ComputedPodNode<unknown>): PodNode<unknown> {
    let listCopy = listCopies.get(computedListNode);
    if (listCopy === undefined) {
      listCopy = new ComputedListCopy(computedListNode);
      listCopies.set(computedListNode, listCopy);
    }
    // Whoever this wakes is told at the commit, or when the copy's satellite runs: a
    // render must not tell anyone. (Throws what the computed list throws, in the render)
    holdSubscribers(listCopy.heldCopyReaders, () => takeResult(listCopy, computedListNode.peek()));
    return listCopy;
  }

  return { ComputedListCopy, copyOfComputedList };
}
