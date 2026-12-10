import { React } from '../../react/reactNamespace';
import type { Key, ReactElement } from 'react';
import { readKeysVersion } from '../collectionKeys';
import { getChildNode } from '../collectionNodes';
import { MAP, SET } from '../collectionValues';
import { getComputedEntry } from '../computedCollections';
import { kindToList } from '../listedCollection';
import type { PodNode } from '../../node';
import { ListRow, SatelliteRow, type RowElement } from '../../react/listRow';
import { storeFor, useStore, type ReactStore } from '../../react/readerStore';
import { EntryRows } from './entryRows';
import { createEntryOutput, hasEntryChanged, NO_ENTRY_ROWS } from './entryRowsCommit';
import { findRowsToRebuild } from './computedEntryRows';
import {
  entryRowKind,
  getEntryRowKey,
  type EntryRenderer,
  type RenderedEntries,
} from './renderedEntries';

/**
 * The render of `<Satellite.Each>` for a pod that holds a `Map` or a `Set`, or `null`
 * or `undefined`, once the switch of `rocket-state/collections/react` is on (it is
 * `collectionHooks.renderEntryRows`, which `SatelliteEach` asks before any hook), a
 * computed pod included (worked out first, `kindToList`: see `computedEntryRows.ts`). For
 * any other pod it answers `undefined` before any hook, and the list's rows take it.
 *
 * It calls the hooks the list's component calls, in the same order (a ref, an effect,
 * `useStore`), and its store takes the same ref: a pod that holds `null` and then a
 * `Map`, or a `Map` and then a list, changes hands between the two without a change of
 * hooks, which React would not allow in one component. (A pod that holds `null` is
 * listed here, not by a `RowList`: a list of rows sees no shape in anything but a list,
 * and would not render for a `Map` that arrives. It hands the pod over when a list
 * arrives, because `readKeysVersion` counts a list as other keys.)
 */
export function useEntryRows(
  podNode: PodNode<unknown>,
  pod: object,
  entryRenderer: EntryRenderer,
): ReactElement | null | undefined {
  'use no memo'; // The rows depend on the collection's current entries, not only on the props
  const kind = kindToList(podNode);
  if (kind !== MAP && kind !== SET && podNode.currentValue != null) {
    return undefined;
  }
  const storeRef = React.useRef<ReactStore | undefined>(undefined);
  const latestStore = storeRef.current;
  // One store per collection's node, for good, as for a list (see `storeFor`)
  const entryRows = storeFor(
    latestStore as EntryRows | undefined,
    EntryRows,
    podNode,
    undefined,
    undefined,
  );
  storeRef.current = entryRows;
  React.useEffect(entryRows.commitEffect);
  // Before the snapshot is read: the render that follows is for these keys
  entryRows.needsRender = false;
  entryRows.shapeSeen = readKeysVersion(podNode);
  useStore(entryRows, latestStore === undefined);
  // A member of a `Set` has a read-only pod, and so has every entry of a read-only `Map`
  // (a `.readonly()` view, a reducer pod: no `set`), and of a computed one (as it is)
  const isReadonly =
    !entryRows.isOfComputedPod && (kind === SET || (pod as { set?: unknown }).set === undefined);
  return renderEntryRows(entryRows, isReadonly, entryRenderer);
}

/** See `ROWS_PER_REBUILT_ROW` and `ROWS_PER_SECOND_PASS` in `src/react/rowList.ts`. */
const ROWS_PER_REBUILT_ROW = 12;
const ROWS_PER_SECOND_PASS = 512;

/**
 * Builds what the list's component returns: one row per key, in the collection's order,
 * in one keyed group. The row of an entry that read nothing that changed is handed to
 * React as the element it already has, wherever it is now: a new order moves rows, with
 * their DOM nodes and their state.
 */
function renderEntryRows(
  entryRows: EntryRows,
  isReadonly: boolean,
  entryRenderer: EntryRenderer,
): ReactElement | null {
  const committed = entryRows.committed;
  let rowKind = committed.rowKind;
  if (
    rowKind === undefined ||
    committed.entryRenderer !== entryRenderer ||
    rowKind.isReadonlyList !== isReadonly
  ) {
    rowKind = entryRowKind(entryRenderer, isReadonly, entryRows.isOfComputedPod);
  }
  const canReuseRows = rowKind === committed.rowKind;
  if (canReuseRows && committed.shapeSeen === entryRows.shapeSeen && committed.rowGroup !== null) {
    // The same keys: React gets back the group it has, and the rows in line (if any) are
    // told to render from the commit; or, when that is more work, they are built anew
    // here (always, for a computed collection: see `findRowsToRebuild`)
    const isComputed = entryRows.isOfComputedPod;
    const rowsInLine = isComputed ? findRowsToRebuild(committed) : entryRows.rowsToRender;
    if (
      rowsInLine.length === 0 ||
      (!isComputed &&
        rowsInLine.length * ROWS_PER_REBUILT_ROW + ROWS_PER_SECOND_PASS <=
          committed.rowElements.length)
    ) {
      entryRows.latest = committed;
      return createEntryOutput(entryRows, committed);
    }
    return rebuildRowsInLine(entryRows, committed, rowsInLine);
  }
  const collection = entryRows.listNode.currentValue as ReadonlySet<unknown> | null | undefined;
  const rows: RowElement[] = [];
  const entryPositions = new Map<PodNode<unknown>, number>();
  const newRows: ListRow[] = [];
  /** Every row is the committed one, at the same place. */
  let isAsCommitted = canReuseRows;
  /** A row of the committed render is in this one (it then stays in its group). */
  let sharesARow = false;
  // (`keys()` of a `Map` gives its keys, of a `Set` its members)
  const entryNodeOf = entryRows.isOfComputedPod ? getComputedEntry : getChildNode;
  for (const key of collection?.keys() ?? NO_ENTRY_ROWS) {
    const entryNode = entryNodeOf(entryRows.listNode as never, key);
    const position = committed.entryPositions.get(entryNode);
    let element = position === undefined ? undefined : committed.rowElements[position];
    if (element !== undefined) {
      sharesARow = true;
      const row = element.props.listRow;
      if (!canReuseRows || row.needsRender || hasEntryChanged(row)) {
        element = undefined;
      }
    }
    if (element === undefined) {
      const row = new ListRow(rowKind, entryNode);
      newRows.push(row);
      element = React.createElement(SatelliteRow, { key: getEntryRowKey(entryNode), listRow: row });
    }
    isAsCommitted &&= position === rows.length && element === committed.rowElements[position];
    entryPositions.set(entryNode, rows.length);
    rows.push(element);
  }
  if (isAsCommitted && rows.length === committed.rowElements.length) {
    // Nothing on screen changes (a launch put a key back, a parent rendered)
    committed.shapeSeen = entryRows.shapeSeen;
    entryRows.latest = committed;
    return createEntryOutput(entryRows, committed);
  }
  // Rows none of which was on screen are a new group, which React inserts in one go (see
  // `renderRows`); a row that was on screen keeps its group, its DOM node and its state
  const groupNumber = sharesARow ? committed.groupNumber : committed.groupNumber + 1;
  const rendered: RenderedEntries = {
    rowElements: rows,
    entryPositions,
    newRows,
    rowKind,
    entryRenderer,
    shapeSeen: entryRows.shapeSeen,
    groupNumber,
    rowGroup:
      rows.length === 0 ? null : React.createElement(React.Fragment, { key: groupNumber }, rows),
  };
  entryRows.latest = rendered;
  return createEntryOutput(entryRows, rendered);
}

/**
 * The keys are the same and rows are in line: a copy of the committed rows in which each
 * row in line is a new one, with the same key, which React renders in this very pass.
 */
function rebuildRowsInLine(
  entryRows: EntryRows,
  committed: RenderedEntries,
  rowsInLine: ReadonlyArray<ListRow>,
): ReactElement | null {
  const rows = committed.rowElements.slice();
  const newRows: ListRow[] = [];
  for (const row of rowsInLine) {
    const position = committed.entryPositions.get(row.rowNode);
    const element = position === undefined ? undefined : rows[position];
    // A row that rendered in the meantime, or was replaced, is skipped (every row a
    // computed collection's render found is one to render now)
    if ((row.needsRender || entryRows.isOfComputedPod) && element?.props.listRow === row) {
      const newRow = new ListRow(row.rowKind, row.rowNode);
      newRows.push(newRow);
      rows[position as number] = React.createElement(SatelliteRow, {
        key: element.key as Key,
        listRow: newRow,
      });
    }
  }
  const rendered: RenderedEntries = {
    ...committed,
    rowElements: rows,
    newRows,
    rowGroup: React.createElement(React.Fragment, { key: committed.groupNumber }, rows),
  };
  entryRows.latest = rendered;
  return createEntryOutput(entryRows, rendered);
}
