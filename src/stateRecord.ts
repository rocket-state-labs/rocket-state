/**
 * A record of the state as it was at one moment (see `StateRecord` in `tracking.ts`).
 *
 * Everything the engine does with a record is here, as the record's own methods: the
 * engine reaches it only through a record (`earlierState`, `stateRecord?.deref()`), and
 * a record is made only here. So a bundle that can never start one (an app with no
 * React bindings) carries none of this code, and the engine pays one comparison for it
 * where it pays one already. Only the React bindings start a record (hydration).
 */
import type { ComputedPodNode } from './computed';
import { acceptsUpdate, PodNode } from './node';
import { forgetCopies, keepStateRecord, stateRecord, type StateRecord } from './tracking';
import { readChildValue, toItemIndex } from './values';

/**
 * Starts a record of the state as it is now, in place of the one being kept, and returns it.
 *
 * What a record does is made with it, in here: a function declared at the top of a
 * module is created as the page loads, at about 180 bytes of heap each, whether or not
 * a record is ever started, and one inside a function that has not run costs about 15.
 * Most pages never hydrate, and one that does starts a record or two.
 */
export function startStateRecord(): StateRecord {
  /** Stands for the value of a computed pod that has not been worked out yet. */
  const NOT_COMPUTED: unknown = {};

  /** What a computed pod holds, whether or not it is up to date: `NOT_COMPUTED` before its first value. */
  function heldValue(node: ComputedPodNode<unknown>): unknown {
    return node.version === 0 ? NOT_COMPUTED : node.currentValue;
  }

  // A copy the engine still owns (made by an earlier write, of this launch or of one
  // before it, and handed to nobody since) is the value of this moment, and must not
  // take a later write
  forgetCopies();
  const record: StateRecord = {
    rootValuesBefore: new WeakMap(),
    itemNodesBefore: new WeakMap(),
    parentsBefore: new WeakMap(),
    hasRecordedChange: false,
    /** A record held strongly gives itself, as a `WeakRef` to it would. */
    deref: () => record,

    /**
     * The value `node` had at the moment of this record: found from the value its root
     * held then, by the keys that led to the node then.
     */
    readValueThen(this: StateRecord, node: PodNode<unknown>): unknown {
      // (The pod of an item that has left its list since still knows which list that was)
      const parent = node.parent ?? (this.parentsBefore.get(node) as PodNode<unknown> | undefined);
      if (parent === undefined) {
        const rootValues = this.rootValuesBefore;
        return rootValues.has(node) ? rootValues.get(node) : node.currentValue;
      }
      // An item's pod follows its item, so its position of now is not the one it had: that
      // is where its list had it before the first of them moved. (A pod made since then
      // was at no position, and reads the one it is at.)
      const positionBefore = this.itemNodesBefore.get(parent)?.indexOf(node) ?? -1;
      return readChildValue(
        this.readValueThen(parent),
        positionBefore < 0 ? node.keyInParent : positionBefore,
      );
    },

    /**
     * While a read answers from this record, a position of a list is the position it was
     * then: `rows$[0]` is the pod that was first then, not the pod of a row that has moved
     * up to the front since. Where no pod was at that position, one is made for the
     * occasion and kept nowhere: it reads the position. Gives `undefined` for a name, and
     * for a list whose pods have not moved since.
     */
    findItemNodeThen(
      this: StateRecord,
      listNode: PodNode<unknown>,
      key: string | number,
    ): PodNode<unknown> | undefined {
      const nodesBefore = this.itemNodesBefore.get(listNode);
      const index = toItemIndex(key);
      if (nodesBefore === undefined || index < 0) {
        return undefined;
      }
      return (
        (nodesBefore[index] as PodNode<unknown> | undefined) ??
        new PodNode<unknown>(undefined, listNode, index, undefined)
      );
    },

    /** A computed pod as of then: worked out from its sources as they were, and not kept. */
    readComputedThen(this: StateRecord, node: ComputedPodNode<unknown>): unknown {
      const valueThen = node.compute();
      if (node.podOptions?.shouldUpdate === undefined) {
        return valueThen;
      }
      // With a comparator, what the pod gives is also a matter of what it held: the
      // comparator may have refused this very value then, as it would now
      const valuesBefore = this.rootValuesBefore;
      const heldThen = valuesBefore.has(node) ? valuesBefore.get(node) : heldValue(node);
      return heldThen === NOT_COMPUTED || acceptsUpdate(node, valueThen, heldThen)
        ? valueThen
        : heldThen;
    },

    noteRootValue(this: StateRecord, node: PodNode<unknown>, valueBefore: unknown): void {
      if (!this.rootValuesBefore.has(node)) {
        // The first write since the record was started: what the root held until now is
        // what it held then. (A copy an earlier write made and nobody was handed would be
        // the value of now, changed in place: starting a record puts an end to every
        // such copy.)
        this.rootValuesBefore.set(node, valueBefore);
        this.hasRecordedChange = true;
      }
    },

    noteItemNodes(
      this: StateRecord,
      listNode: PodNode<unknown>,
      itemNodes: ReadonlyArray<unknown>,
    ): void {
      if (!this.itemNodesBefore.has(listNode)) {
        // The first time since the record was started that this list's nodes move. (That
        // something changed is noted by the root, which every write reaches)
        this.itemNodesBefore.set(listNode, itemNodes.slice());
      }
    },

    noteHeldValue(this: StateRecord, node: ComputedPodNode<unknown>): void {
      if (node.podOptions?.shouldUpdate !== undefined && !this.rootValuesBefore.has(node)) {
        // This pod has a comparator: what it held until now is what the comparator was
        // asked about then (see `readComputedThen`)
        this.rootValuesBefore.set(node, heldValue(node));
      }
    },
  };
  return keepStateRecord(record);
}

/**
 * The record being kept, held strongly from now on, or a new one when there is none
 * (or the garbage collector took it).
 */
export function holdStateRecord(): void {
  keepStateRecord(stateRecord?.deref() ?? startStateRecord());
}
