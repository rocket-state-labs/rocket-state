import { getPodNode } from '../../handle';
import type { PodNode } from '../../node';
import type { ListRow, RowRenderer } from '../../react/listRow';
import type { EntryRows } from './entryRows';
import { hasEntryChanged, refreshNode, renderListAgain, wakeIfChanged } from './entryRowsCommit';
import type { RenderedEntries } from './renderedEntries';

/**
 * The rows of `<Satellite.Each>` over a computed pod that holds a `Map` or a `Set`
 * (2026-12-04). A row is given the computed pod of its entry, `computed$.get(key)` (of
 * its member, for a `Set`): the same pod the app reaches, read-only, worked out from the
 * collection, waking nobody for an equal value.
 *
 * The store (`EntryRows`, `isOfComputedPod`) is attached to the computed pod alone. A
 * computed pod passes "may have changed" on and is worked out when it is read, so every
 * pod of an entry would be told at every change of the collection, and would tell its
 * readers only once until one of them read it again: attached to each, the rows would
 * hear as much and depend on reading every one back. So when the computed pod says it
 * may have changed, the launch that changed it closes first (it is worked out from
 * every source as it is at the end, as every reader of a computed pod is), and then the
 * keys are compared (`readKeysVersion`, through the snapshot), and while they are the
 * same every row on screen is asked whether its entry, worked out, is another value.
 * That is a look-up per row, as the downward pass of a whole new `Map` is for a written
 * one, and only the rows whose entry changed render (and the list's own component, which
 * builds them anew: `findRowsToRebuild`); the component that renders the list does not.
 */
export function lookAtComputedRows(entryRows: EntryRows): void {
  if (!refreshNode(entryRows.listNode)) {
    // The list's component renders, and meets the error, which an error boundary catches
    renderListAgain(entryRows);
    return;
  }
  // (The snapshot compares the keys, and moves when they changed)
  entryRows.getSnapshot();
  if (entryRows.needsRender) {
    // The list renders again, and looks at every row itself
    return;
  }
  for (const element of entryRows.committed.rowElements) {
    wakeIfChanged(entryRows, element.props.listRow);
  }
}

/**
 * The committed rows of a computed collection to build anew in the render that is
 * running, its keys the same: those in line, and those whose entry, worked out, is
 * another value than they rendered. A render brings a computed pod up to date itself
 * (`kindToList`), and the launch that changed it may not have closed yet (a
 * `useSyncedPod` write made in this very render holds it until its layout effect): the
 * rows are then current in this commit. (Nothing is told from here: a render that React
 * does not commit leaves those rows to `lookAtComputedRows`, which finds them again.)
 */
export function findRowsToRebuild(committed: RenderedEntries): ListRow[] {
  const rowsToRebuild: ListRow[] = [];
  for (const element of committed.rowElements) {
    const row = element.props.listRow;
    if (row.needsRender || hasEntryChanged(row)) {
      rowsToRebuild.push(row);
    }
  }
  return rowsToRebuild;
}

/**
 * The render function of a computed collection's rows: the app's, while the row's key is
 * in the collection as it is now. On React 16.8 and 17 a write made outside an event
 * renders and commits each component it wakes in turn, so a launch that writes a pod a
 * row reads besides its entry and takes the row's key out of the collection can have
 * `<RowSubscription>` tell the row to render before its list has taken it away (it asks
 * the parent's value whether the key is there, and a computed pod's is worked out only
 * when it is read). Such a row renders nothing, and depends on its entry alone, until
 * its list takes it away a moment later. (`refresh()` records no read)
 */
export function renderWhileKeyIsThere(rowRenderer: RowRenderer): RowRenderer {
  return (entry$, index) => {
    const entryNode = getPodNode(entry$);
    const collectionNode = entryNode.parent as PodNode<unknown>;
    if (
      refreshNode(collectionNode) &&
      (collectionNode.currentValue as ReadonlySet<unknown> | null)?.has?.(entryNode.keyInParent) !==
        true
    ) {
      entryNode.get();
      return null;
    }
    return rowRenderer(entry$, index);
  };
}
