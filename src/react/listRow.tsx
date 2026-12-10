import { React } from './reactNamespace';
import type { ReactElement, ReactNode } from 'react';
import type { PodNode } from '../node';
import { getHandle, getReadonlyHandle } from '../proxy';
import {
  haveDependenciesChanged,
  NO_DEPENDENCIES,
  runWithTracking,
  trackRead,
  type ReadRecorder,
  type TrackableSource,
} from '../tracking';
import { countUp, useCommitEffect } from './syncExternalStore';
import { useTrackedRender } from './usePodValue';

/** The render function given to `<Satellite.Each>`, with its argument types erased. */
export type RowRenderer = (item$: never, index: never) => ReactNode;

/** What every row of a list is built with. A row is reused only while its kind is unchanged. */
export interface RowKind {
  readonly rowRenderer: RowRenderer;
  /** Rows of a read-only list (a `.readonly()` view, a reducer pod) receive read-only item pods. */
  readonly isReadonlyList: boolean;
  /** `false` for a render function declaring exactly `(item$)`: it never sees the index. */
  readonly passesIndex: boolean;
}

/** Placeholder index for rows whose render function does not ask for one. */
const INDEX_NOT_REQUESTED = -1;

/**
 * One `<Satellite.Each>` row: which item it shows, and what its render function read.
 *
 * A row has no subscription of its own, and its component no effect. Its list is
 * attached to the row's item (see `RowList`), is told when anything inside that
 * item changes, and then asks the row whether it read what changed. A thousand rows
 * therefore mount and unmount without a single subscribe or unsubscribe.
 *
 * Only a row that reads a pod from outside its item (another pod, a computed pod, a
 * sibling) needs more, and gets it from `<RowSubscription>`.
 *
 * All fields are assigned in the constructor, in the same order, so every row
 * shares one hidden class.
 */
export class ListRow implements ReadRecorder {
  dependencies: Map<TrackableSource, number>;
  /**
   * Never set: a row only records what it reads, and is never attached to it, and a
   * field that is always `false` would cost every row four bytes (`trackRead` reads
   * `undefined`, which says the same).
   */
  declare readonly isSubscribed: false;
  readonly rowKind: RowKind;
  /** The node behind the row's item pod. It follows the item when the list resizes. */
  readonly rowNode: PodNode<unknown>;
  /** Re-renders the row's component. Set by the component every time it renders. */
  requestRender: (() => void) | undefined;
  /** `rowNode.version` when the row last rendered, or was last found unchanged. */
  nodeVersion: number;
  /** The row was told to render and has not rendered since. */
  needsRender: boolean;

  constructor(rowKind: RowKind, rowNode: PodNode<unknown>) {
    this.dependencies = NO_DEPENDENCIES;
    this.rowKind = rowKind;
    this.rowNode = rowNode;
    this.requestRender = undefined;
    this.nodeVersion = 0;
    this.needsRender = false;
  }
}

interface RowProps {
  listRow: ListRow;
}

/** The element of one row, as its list hands it to React. */
export type RowElement = ReactElement<RowProps>;

/**
 * `true` when something the row read inside its item has changed since it rendered.
 * The version of the item's node moves on every change at or below it, so one
 * comparison rules out nearly every row; only then are the row's own reads compared.
 */
export function hasItemChanged(row: ListRow): boolean {
  const version = row.rowNode.version;
  if (version === row.nodeVersion) {
    return false;
  }
  // A row that read its whole item (`item$.get()`, which most rows do) is settled by
  // one look-up: that read saw every change at or below the item
  const versionRead = row.dependencies.get(row.rowNode);
  if (versionRead === undefined ? haveDependenciesChanged(row) : versionRead !== version) {
    return true;
  }
  // The item changed, but not in anything this row read: remembered, so that the
  // next look is one comparison again. (Never remembered for a row that is out of
  // date: it must be found again until it has rendered.)
  row.nodeVersion = version;
  return false;
}

/** `true` when `source` is the row's item pod, or a pod somewhere inside it. */
function isInsideItem(source: TrackableSource, row: ListRow): boolean {
  let node = source as PodNode<unknown> | undefined;
  while (node !== undefined && node !== row.rowNode) {
    node = node.parent;
  }
  return node !== undefined;
}

/** Calls `visit` with every pod the row's last render read outside the row's own item. */
function forEachOutsideRead(row: ListRow, visit: (source: TrackableSource) => void): void {
  for (const source of row.dependencies.keys()) {
    if (!isInsideItem(source, row)) {
      visit(source);
    }
  }
}

/**
 * One list row. Its list hands React the very same element for a row that has not
 * changed, so the row renders only when its list builds it anew or tells it to.
 * Rendering is running the row's render function while recording what it reads.
 */
export function SatelliteRow({ listRow }: RowProps): ReactElement | null {
  'use no memo'; // Its output depends on the pods it reads, not only on its props (see useTrackedRender)
  listRow.requestRender = React.useReducer(countUp, 0)[1];
  const { rowKind, rowNode } = listRow;
  listRow.needsRender = false;
  // Taken before the render function runs, so a change made while it runs is not missed
  listRow.nodeVersion = rowNode.version;
  const output = runWithTracking(
    listRow,
    rowKind.rowRenderer,
    rowKind.isReadonlyList ? getReadonlyHandle(rowNode) : getHandle(rowNode),
    rowKind.passesIndex ? Number(rowNode.keyInParent) : INDEX_NOT_REQUESTED,
  );
  let readsOutsideItem = false;
  // Most rows read their whole item and nothing else, which one look-up settles. Such a
  // row keeps its map of one entry: dropping it saved 92 bytes a row and cost a keyed
  // swap of 1,000 rows 3% of its script, in React's walk of the fibers it moves, which
  // ran slower in a heap without those maps (2026-12-02, see ARCHITECTURE.md)
  if (listRow.dependencies.size !== 1 || !listRow.dependencies.has(rowNode)) {
    forEachOutsideRead(listRow, () => {
      readsOutsideItem = true;
    });
  }
  const element = output as { type?: unknown; key?: unknown } | null | undefined;
  // Output React would lay out differently next to a `<RowSubscription>` than on its
  // own (a list of children, or a `<>...</>`) is always rendered next to one, possibly
  // empty, slot: the row's children keep their place, and their state, when the row
  // starts or stops reading an outside pod. (Written here, not as a function: every
  // row that renders asks it)
  if (
    !readsOutsideItem &&
    !Array.isArray(output) &&
    !(element != null && element.type === React.Fragment && element.key === null)
  ) {
    // Typed as an element so the component is usable with every @types/react version
    return output as ReactElement | null;
  }
  // An unkeyed fragment returned from a component is not a node of its own: React
  // treats it as the list of its children. The output therefore stays the row's
  // first child, exactly where it is when it is returned alone.
  return React.createElement(
    React.Fragment,
    null,
    output,
    readsOutsideItem ? React.createElement(RowSubscription, { listRow }) : null,
  );
}

/**
 * Rendered next to the output of a row that read pods outside its own item, which
 * the row's list is not told about. It shows nothing. It reads those same pods once
 * more, as a tracked render of its own, so React subscribes *this* component to
 * them; when one changes, this component renders, and its commit tells the row to.
 */
function RowSubscription({ listRow }: RowProps): null {
  'use no memo'; // See useTrackedRender
  useTrackedRender(() => {
    forEachOutsideRead(listRow, trackRead);
  }, undefined);
  useCommitEffect(() => {
    const rowNode = listRow.rowNode;
    const parentValue = rowNode.parent?.currentValue as
      { has?: (key: unknown) => boolean } | null | undefined;
    // Only a row whose item is still in its list, at the row's position (2026-11-30): on
    // React 16.8 and 17 a write made outside an event renders and commits each component
    // it wakes in turn, so a launch that writes an outside pod and then takes the row's
    // item out of the list has this component commit before the list has taken the row
    // away. (Its node is let go of, or, for a list of plain values or a list inside an
    // item that left, is past the end of a list that is shorter or no list at all.) The
    // row of an entry of a `Map` or a member of a `Set` (`rocket-state/collections/react`):
    // only while its key is in the collection, which `has` says (a list has no `has`)
    if (
      !listRow.needsRender &&
      (parentValue?.has?.(rowNode.keyInParent) ?? rowNode.keyInParent in Object(parentValue)) &&
      haveDependenciesChanged(listRow)
    ) {
      listRow.needsRender = true;
      (listRow.requestRender as () => void)();
    }
  });
  return null;
}
