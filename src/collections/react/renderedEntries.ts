import type { ReactElement } from 'react';
import type { PodNode } from '../../node';
import type { ReactNode } from 'react';
import { getPodNode } from '../../handle';
import type { ListRow, RowElement, RowKind, RowRenderer } from '../../react/listRow';
import { renderWhileKeyIsThere } from './computedEntryRows';
import { NO_ENTRY_ROWS } from './entryRowsCommit';

// What a render of the rows of `<Satellite.Each>` over a `Map` or a `Set` is made of
// (`EntryRows.committed` and `latest`, `entryRows.ts`): its rows, their kind and their keys

/** The render function given to `<Satellite.Each>` for a `Map` or a `Set`. */
export type EntryRenderer = (entry$: never, key: never) => ReactNode;

/** What one render of the rows was made of. */
export interface RenderedEntries {
  /** The rows in the collection's order. */
  readonly rowElements: ReadonlyArray<RowElement>;
  /** Where each entry's row is among `rowElements`, by the entry's node. */
  readonly entryPositions: ReadonlyMap<PodNode<unknown>, number>;
  /** The rows this render built (the others were taken over from the render before it). */
  newRows: ReadonlyArray<ListRow>;
  readonly rowKind: RowKind | undefined;
  /** The render function the app gave, which `rowKind` was made for (see `entryRowKind`). */
  readonly entryRenderer: unknown;
  /** The keys at that render (`readKeysVersion`). */
  shapeSeen: number;
  readonly groupNumber: number;
  /** The rows as React gets them: one keyed group, or `null` while there are none. */
  readonly rowGroup: ReactElement | null;
}

/** Never written to: the first real render replaces it. */
export const NOTHING_RENDERED: RenderedEntries = {
  rowElements: NO_ENTRY_ROWS,
  entryPositions: new Map(),
  newRows: NO_ENTRY_ROWS,
  rowKind: undefined,
  entryRenderer: undefined,
  shapeSeen: -1,
  groupNumber: 0,
  rowGroup: null,
};

/**
 * What every row is built with. A render function that declares exactly `(value$)` is
 * not passed the key, as a list's `(item$)` is not passed the index; any other is given
 * the entry's key, or the member itself, as its second argument. (A computed
 * collection's rows render only while their key is there: `renderWhileKeyIsThere`)
 */
export function entryRowKind(
  entryRenderer: EntryRenderer,
  isReadonlyList: boolean,
  isOfComputedPod: boolean,
): RowKind {
  const rowRenderer: RowRenderer =
    entryRenderer.length === 1
      ? entryRenderer
      : (entry$) => entryRenderer(entry$, getPodNode(entry$).keyInParent as never);
  return {
    rowRenderer: isOfComputedPod ? renderWhileKeyIsThere(rowRenderer) : rowRenderer,
    isReadonlyList,
    passesIndex: false,
  };
}

/** Rows are keyed by their entry's node, numbered on first use (below zero: a list's are above). */
let lastEntryRowKey = 0;

export function getEntryRowKey(entryNode: PodNode<unknown>): number {
  if (entryNode.rowKey === 0) {
    lastEntryRowKey -= 1;
    entryNode.rowKey = lastEntryRowKey;
  }
  return entryNode.rowKey;
}
