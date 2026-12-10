import { React } from '../../react/reactNamespace';
import type { ReactElement } from 'react';
import { hasItemChanged, type ListRow } from '../../react/listRow';
import { useCommitEffect } from '../../react/syncExternalStore';
import type { PodNode } from '../../node';
import type { EntryRows } from './entryRows';
import type { RenderedEntries } from './renderedEntries';

/**
 * How the rows of a `Map` or a `Set` are told to render, and how a render of them becomes
 * what is on screen: the part of `EntryRows` that runs in React's commit (see `RowWaker`
 * and `commitRows` in `src/react/rowList.ts`, whose job this is for a list).
 */

/** No rows. (Here, not beside the store: that file imports this one, and this one it as types only) */
export const NO_ENTRY_ROWS: ReadonlyArray<never> = [];

/**
 * Brings a computed pod up to date (`refresh()` does nothing for any other), and says
 * whether it could be worked out. Its error belongs to whoever renders it next.
 */
export function refreshNode(node: PodNode<unknown>): boolean {
  try {
    node.refresh();
    return true;
  } catch {
    return false;
  }
}

/**
 * `true` when the row read something inside its entry that has changed since it
 * rendered. The entry of a computed collection is a computed pod (`computed$.get(key)`),
 * worked out here first: its version moves only then, and only for another value.
 */
export function hasEntryChanged(row: ListRow): boolean {
  // (One that cannot be worked out: the row renders, and meets the error there)
  return !refreshNode(row.rowNode) || hasItemChanged(row);
}

/** Puts a row in line to render if it read something inside its entry that has changed since. */
export function wakeIfChanged(entryRows: EntryRows, row: ListRow): void {
  if (row.needsRender || !hasEntryChanged(row)) {
    return;
  }
  row.needsRender = true;
  if (entryRows.rowsToRender.push(row) === 1) {
    entryRows.updateCount += 1;
  }
}

/**
 * Attaches the rows to a row's entry, and puts the row in line if the entry changed
 * since it rendered. (Not the entry of a computed collection: the rows are attached to
 * the computed pod alone, and look at every row when it may have changed, see
 * `lookAtComputedRows`)
 */
export function watchRow(entryRows: EntryRows, row: ListRow): void {
  const isComputed = entryRows.isOfComputedPod;
  if (!isComputed) {
    row.rowNode.addSubscriber(entryRows);
  }
  if (isComputed || row.rowNode.version !== row.nodeVersion) {
    wakeIfChanged(entryRows, row);
  }
}

/** The keys changed, or a computed collection failed: the list's component renders again. */
export function renderListAgain(entryRows: EntryRows): void {
  if (!entryRows.needsRender) {
    entryRows.needsRender = true;
    entryRows.updateCount += 1;
  }
}

/**
 * Runs when React has committed `rendered`: what a render produced becomes "committed"
 * only here (a render React abandons must change nothing). The entries whose rows left
 * are let go of, and the new rows' entries attached to.
 */
export function commitEntries(entryRows: EntryRows, rendered: RenderedEntries): void {
  const committed = entryRows.committed;
  if (rendered === committed) {
    return;
  }
  entryRows.committed = rendered;
  const entryPositions = rendered.entryPositions;
  if (entryPositions !== committed.entryPositions) {
    committed.entryPositions.forEach((_position, node) => {
      if (!entryPositions.has(node)) {
        node.removeSubscriber(entryRows);
      }
    });
  }
  const newRows = rendered.newRows;
  rendered.newRows = NO_ENTRY_ROWS;
  for (const row of newRows) {
    watchRow(entryRows, row);
  }
}

interface EntryRowWakerProps {
  entryRows: EntryRows;
  rendered: RenderedEntries;
}

/**
 * Rendered after the rows on every render of the list's component that has rows: its
 * commit is where the rows in line are told to render (see `RowWaker`, whose job this is
 * for a list).
 */
function EntryRowWaker({ entryRows, rendered }: EntryRowWakerProps): null {
  useCommitEffect(() => {
    commitEntries(entryRows, rendered);
    const rowsToRender = entryRows.rowsToRender;
    if (rowsToRender.length === 0) {
      return;
    }
    entryRows.rowsToRender = [];
    for (const row of rowsToRender) {
      // A row that rendered in the meantime, was replaced, or whose key left is skipped
      const position = rendered.entryPositions.get(row.rowNode);
      if (
        row.needsRender &&
        position !== undefined &&
        rendered.rowElements[position]?.props.listRow === row
      ) {
        (row.requestRender as () => void)();
      }
    }
  });
  return null;
}

/** What the list's component returns for `rendered`: its rows, then the place they are woken from. */
export function createEntryOutput(
  entryRows: EntryRows,
  rendered: RenderedEntries,
): ReactElement | null {
  if (rendered.rowGroup === null) {
    return null;
  }
  return React.createElement(
    React.Fragment,
    null,
    rendered.rowGroup,
    React.createElement(EntryRowWaker, { entryRows, rendered }),
  );
}
