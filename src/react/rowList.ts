import { React } from './reactNamespace';
import type { Key, ReactElement } from 'react';
import { rejectWithoutCollections, type PodNode } from '../node';
import { queueSubscriber, type TrackableSource } from '../tracking';
import {
  hasItemChanged,
  ListRow,
  SatelliteRow,
  type RowElement,
  type RowKind,
  type RowRenderer,
} from './listRow';
import type { ComputedListCopy } from './computedList';
import { ReactStore } from './readerStore';
import { releaseHeld, useCommitEffect } from './syncExternalStore';

/** `keyExtractor`, with its argument types erased. */
export type RowKeyExtractor = (item: never, index: number) => Key;

/** What one render of a list was made of. */
export interface RenderedRows {
  readonly rowElements: ReadonlyArray<RowElement>;
  /** The list's value at that render: `rowElements[index]` was checked against `rowItems[index]`. */
  rowItems: ReadonlyArray<unknown>;
  /** The rows this render built (the others were taken over from the render before it). */
  newRows: ReadonlyArray<ListRow>;
  /** The number of the group the rows are in (see `renderRows`). */
  readonly groupNumber: number;
  /** What the rows were built for. Rows are reused only while these are unchanged. */
  readonly rowKind: RowKind | undefined;
  rowKeyExtractor: RowKeyExtractor | undefined;
  readonly listNode: PodNode<unknown> | undefined;
  /** The list's shape at that render (see `readShape`). */
  shapeSeen: number;
  /**
   * The list's item nodes at that render. The engine swaps in another array whenever
   * a node moves or leaves, so while the list still has this one, every row of this
   * render is at the position it was rendered for.
   */
  itemNodesSeen: ReadonlyArray<unknown> | undefined;
  /** The rows as React gets them: one keyed group, or `null` for an empty list. */
  readonly rowGroup: ReactElement | null;
}

const NO_ROWS: ReadonlyArray<never> = [];

/** Never written to: the first real render replaces it (it shares no row, kind or list with any). */
const NOTHING_RENDERED: RenderedRows = {
  rowElements: NO_ROWS,
  rowItems: NO_ROWS,
  newRows: NO_ROWS,
  groupNumber: 0,
  rowKind: undefined,
  rowKeyExtractor: undefined,
  listNode: undefined,
  shapeSeen: -1,
  itemNodesSeen: undefined,
  rowGroup: null,
};

/** Recycled rows are keyed by the node behind their item pod, numbered on first use. */
let lastRowKey = 0;

function getRowKey(itemNode: PodNode<unknown>): number {
  if (itemNode.rowKey === 0) {
    lastRowKey += 1;
    itemNode.rowKey = lastRowKey;
  }
  return itemNode.rowKey;
}

/**
 * Everything one `<Satellite.Each>` knows, the external store its component reads,
 * and the list's only subscriber: it is attached to the list's node and to the node
 * of every item on screen, so it is told which item changed without any row having
 * to listen.
 *
 * Its snapshot is a counter that moves in two cases:
 *  - the list's shape changed (rows must be added, removed or re-keyed), and the
 *    list's component renders the rows again;
 *  - rows must render again because something inside their items changed. The
 *    component then hands React the rows it already has, which React skips, and
 *    `<RowWaker>`; once that is committed the waiting rows are told to render. They
 *    are told from that commit because there React treats the request as urgent
 *    whatever started the change (a timer, a transition): rows then update in the same
 *    paint as every other reader of the pod. (On React 19 and later a few rows of a
 *    long list are told as their items are written instead, and the counter does not
 *    move then; it moves only when the microtask that looks at those rows again finds
 *    one that has not rendered and asks for a render of its list: see `run`.)
 *
 * All fields are assigned in the constructor, in the same order.
 */
export class RowList extends ReactStore {
  // (`dependencies` stays empty: the list attaches to its nodes directly)
  /** What React has on screen, and the latest render (committed or not). */
  committed: RenderedRows;
  latest: RenderedRows;
  readonly listNode: PodNode<unknown>;
  /** `true` with a `keyExtractor`. Decides what the list's shape is. */
  readonly isKeyed: boolean;
  /** The list's shape when its component last rendered. */
  shapeSeen: number;
  /** The list had an empty slot when its component last rendered (see `readShape`). */
  hasEmptySlots: boolean;
  /** The shape changed and the resulting render has not happened yet. */
  needsRender: boolean;
  updateCount: number;
  /** `true` from the first change of a launch until the launch closes (see `run`). */
  isQueued: boolean;
  /** Item nodes that reported a change during the launch in progress. */
  changedNodes: PodNode<unknown>[];
  /** Rows that are told to render at the next commit of `<RowWaker>`. */
  rowsToRender: ListRow[];
  readonly getSnapshot: () => number;
  readonly commitEffect: () => void;

  /**
   * (Made by `storeFor`, which hands every store three arguments and the list of rows
   * of the render before; a list of rows takes two. A hydrated list counts as one of
   * the components of a hydrated page on screen, `countHydratedReaders`, while its
   * rows show what the list holds now, as on any render.)
   */
  constructor(
    listNode: PodNode<unknown>,
    isKeyed: boolean,
    unusedArgument: undefined,
    latestRowList: RowList | undefined,
  ) {
    super(latestRowList);
    // What is on screen is the list of rows React last committed, whatever the
    // subscription: React drops the subscriptions of a hidden `<Activity>` and keeps
    // its rows, and a render that comes back to the list on screen must get it back
    // (a new list of rows would build every row anew, and lose their local state).
    // So it is the one the latest list of rows had, until a render of this one is
    // committed (`commitEffect`).
    const rowListOnScreen = (latestRowList?.storeOnScreen as RowList | undefined) ?? latestRowList;
    this.storeOnScreen = rowListOnScreen;
    this.isFromServerHtml = rowListOnScreen !== undefined && rowListOnScreen.isFromServerHtml;
    this.committed = NOTHING_RENDERED;
    this.latest = NOTHING_RENDERED;
    this.listNode = listNode;
    this.isKeyed = isKeyed;
    this.shapeSeen = 0;
    this.hasEmptySlots = false;
    this.needsRender = false;
    this.updateCount = 0;
    this.isQueued = false;
    this.changedNodes = [];
    this.rowsToRender = [];
    this.getSnapshot = () => readUpdateCount(this);
    this.commitEffect = () => {
      this.storeOnScreen = undefined;
      commitRows(this, this.latest);
      // Those a render's write to the copy of a computed list woke, and that its
      // satellite has not told yet (see `copyOfComputedList`). (Asked here, not in the
      // call: a function that never runs is never compiled, which a page that shows
      // only plain lists keeps out of its memory)
      const heldCopyReaders = (listNode as Partial<ComputedListCopy>).heldCopyReaders;
      if (heldCopyReaders !== undefined) {
        releaseHeld(heldCopyReaders);
      }
    };
  }

  onDependencyChanged(source: TrackableSource): void {
    const node = source as PodNode<unknown>;
    if (node === this.listNode) {
      // Looked at right away: the items of a list that was just cleared report next,
      // and are then known to need nothing. And at every change, not only the first
      // of a launch or when it has closed: without a key function the shape is the
      // number of rows, and a launch that removes a row and adds another ends with
      // the number it began with, while every row after the removed one has moved.
      readUpdateCount(this);
    } else if (node.parent === undefined) {
      // The item left the list. Its node is let go of, so that a pod the app still
      // holds on to does not keep this list alive.
      node.removeSubscriber(this);
      return;
    } else if (this.needsRender) {
      // The list is about to render again, and looks at every changed item itself
      return;
    } else {
      this.changedNodes.push(node);
    }
    // A launch that changes a hundred items reports two hundred changes to the list
    if (!this.isQueued) {
      this.isQueued = true;
      queueSubscriber(this);
    }
  }

  override connectStore(onStoreChange: () => void): () => void {
    const disconnect = super.connectStore(onStoreChange);
    this.listNode.addSubscriber(this);
    // Only after a subscription was dropped and made again (`<StrictMode>` does that)
    // are there rows on screen here: their items are attached to again, and looked
    // at for what changed in between
    // (`forEach` passes over the empty slots of a list that has some)
    this.committed.rowElements.forEach((element) => watchRow(this, element.props.listRow));
    if (this.rowsToRender.length > 0) {
      onStoreChange();
    }
    return disconnect;
  }

  override disconnectStore(): void {
    super.disconnectStore();
    const listNode = this.listNode;
    // Every item the list was attached to: nearly all are among the list's item
    // nodes, and one asked for before the list reached it is among the named ones.
    // (Before the list itself: the copy of a computed list then knows whether a
    // row's pod is still followed elsewhere, see `computedList.ts`)
    listNode.itemNodes?.forEach((itemNode) => itemNode?.removeSubscriber(this));
    listNode.namedChildren?.forEach((childNode) => childNode.removeSubscriber(this));
    listNode.removeSubscriber(this);
  }

  /** `true` when a render of `listNode`, keyed so, is rendered by this list of rows. */
  isFor(listNode: PodNode<unknown>, isKeyed: boolean): boolean {
    return this.listNode === listNode && this.isKeyed === isKeyed;
  }

  /** The launch that changed something at or below the list has closed. */
  run(): void {
    this.isQueued = false;
    const changedNodes = this.changedNodes;
    if (changedNodes.length > 0) {
      this.changedNodes = [];
      if (!this.needsRender) {
        const rowElements = this.committed.rowElements;
        // On React 19 and later a row's request is rendered in one pass with every
        // store's (React renders its sync, continuous and default lanes together), so the
        // changed rows of a launch are told right away when they are few (twelve rows of
        // the list for each change reported): each renders in the pass every reader of
        // its pod renders in, and the list itself does not render. More are built anew
        // by the list (see `ROWS_PER_REBUILT_ROW`). (A `react` that has `use` is taken to
        // render those lanes together: if one did not, the rows would still be shown in
        // time, by the look below, at the price of a commit and a render more.)
        // (`false`, or `undefined` before React 19)
        const tellsRowsNow =
          (React as { use?: unknown }).use &&
          changedNodes.length * ROWS_PER_REBUILT_ROW <= rowElements.length;
        for (const node of changedNodes) {
          // A row's key is its position: a number, or, for a pod asked for while its list
          // held `null` and not yet adopted (`adoptItemNodes` moves it over at the list's
          // first resize), that position's string. Either indexes the same row, and never
          // a name such as `length` (rows are made by `getChild(index)`). (`as number`
          // here and in the three look-ups that refer to this one)
          const element = rowElements[node.keyInParent as number];
          // (No row yet: the item was added by a render React has not committed)
          if (element?.props.listRow.rowNode === node) {
            if (node.currentValue === undefined) {
              // Perhaps an empty slot now, which has no row: the list's shape is then
              // looked at as that of a list with empty slots
              this.hasEmptySlots = true;
              readUpdateCount(this);
            }
            wakeIfChanged(this, element.props.listRow, tellsRowsNow);
          }
        }
      }
    }
    if (this.needsRender || this.rowsToRender.length > 0) {
      this.onStoreChange?.();
    }
  }
}

/**
 * What the list's component depends on. With a `keyExtractor`: the list itself or
 * one of its items being replaced (rows may need another key), but not a change
 * inside an item. Without one, rows are recycled by position, so only the number of
 * rows matters, unless the list has empty slots: a slot that is filled or emptied
 * adds or removes a row, so its shape is then as with a key (written below zero, so
 * that it is never taken for a number of rows).
 */
export function readShape(rowList: RowList): number {
  const listNode = rowList.listNode;
  if (rowList.isKeyed) {
    return listNode.shallowVersion;
  }
  const items = listNode.currentValue;
  if (!Array.isArray(items)) {
    return 0;
  }
  return rowList.hasEmptySlots ? ~listNode.shallowVersion : items.length;
}

/** The list's snapshot. Checking the shape here as well catches a change made before React subscribed. */
function readUpdateCount(rowList: RowList): number {
  if (!rowList.needsRender && readShape(rowList) !== rowList.shapeSeen) {
    rowList.needsRender = true;
    rowList.updateCount += 1;
  }
  return rowList.updateCount;
}

/**
 * Puts a row in line to render if it read something inside its item that has
 * changed since. The first row in line moves the snapshot; whoever calls this tells
 * React (or is the commit in which the rows are about to be told anyway). With
 * `isToldNow`, the row is told to render right away instead (see `RowList.run`).
 */
function wakeIfChanged(rowList: RowList, row: ListRow, isToldNow?: unknown): void {
  if (row.needsRender || !hasItemChanged(row)) {
    return;
  }
  row.needsRender = true;
  if (isToldNow) {
    (row.requestRender as () => void)();
    // Some requests are not rendered with the urgent lanes: one made inside a
    // transition (it waits for the transition), during another component's render
    // (React keeps it for the pass after), in an idle-priority event, for a row in a
    // hidden or suspended tree, or one whose root has no urgent work of its own. So the
    // rows told in a task are looked at again in a microtask, and one that has not
    // rendered is told again from there, outside any transition, together with a render
    // of its list, which React renders at once: before anything is painted. Such a row
    // renders twice (the second time with the transition, say), never late. React
    // renders the urgent lanes in a microtask it asked for with the first request of
    // the task, which then runs before the look; where it renders later (a request
    // made during a render, under `act()`, a request for the default lane alone, which
    // React renders in a task of its own), the look tells the row again although it
    // was about to render, with a render of the list: work, never a row left out.
    if (rowsToldNow.push(rowList, row) === 2) {
      void Promise.resolve().then(() => {
        const told = rowsToldNow;
        rowsToldNow = [];
        for (let index = 0; index < told.length; index += 2) {
          const toldList = told[index] as RowList;
          const toldRow = told[index + 1] as ListRow;
          // Only a row still on screen: one the list has built anew since (for a render
          // of its own in the pass the row was told in) keeps `needsRender` for good, and
          // putting it in line would cost a render and a commit for nothing. (Its node's
          // position, a number or its string as in `RowList.run`, is its index among the
          // committed rows: a node moves only when the list is given another number of
          // items, and the list's render that follows, committed or still to come, builds
          // such a row anew in any case)
          if (
            toldRow.needsRender &&
            toldList.committed.rowElements[toldRow.rowNode.keyInParent as number]?.props.listRow ===
              toldRow
          ) {
            // (The list's counter moves so that React renders it, and with it the row)
            (toldRow.requestRender as () => void)();
            toldList.updateCount += 1;
            toldList.onStoreChange?.();
          }
        }
      });
    }
    return;
  }
  if (rowList.rowsToRender.push(row) === 1) {
    rowList.updateCount += 1;
  }
}

/** The lists and rows told to render right away in this task, in pairs (see `wakeIfChanged`). */
let rowsToldNow: Array<RowList | ListRow> = [];

/** Attaches the list to a row's item, and puts the row in line if the item changed since it rendered. */
function watchRow(rowList: RowList, row: ListRow): void {
  row.rowNode.addSubscriber(rowList);
  // (Asked before the call: a row that has just rendered has nearly always seen its
  // item as it is, and a list of a thousand new rows comes by here a thousand times)
  if (row.rowNode.version !== row.nodeVersion) {
    wakeIfChanged(rowList, row);
  }
}

/**
 * Runs when React has committed `rendered`, a render of the list's component.
 *
 * What a render produced becomes "committed" only here: a render React abandons
 * must not change what the next one is compared with, and must not attach anything.
 */
function commitRows(rowList: RowList, rendered: RenderedRows): void {
  if (rendered === rowList.committed) {
    return;
  }
  rowList.committed = rendered;
  const newRows = rendered.newRows;
  rendered.newRows = NO_ROWS;
  for (let index = 0; index < newRows.length; index += 1) {
    // A row rendered a moment ago may already be out of date: another component can
    // write a pod while it renders, and a render can be paused and resumed
    watchRow(rowList, newRows[index]);
  }
  if (rendered.rowGroup !== null && rendered.rowElements.length === 0) {
    // The group was emptied: render once more, to take the group itself away
    rowList.updateCount += 1;
    rowList.onStoreChange?.();
  }
}

interface RowWakerProps {
  rowList: RowList;
  /** The render of the list this element was made in: committed when this component is. */
  renderedRows: RenderedRows;
}

/**
 * Rendered after the rows of a list that has any, on every render of the list's
 * component. It shows nothing: it is the list's place inside React's commit, where
 * the rows in line are told to render (see `RowList` for why there). A list without
 * rows has no such place, and needs none.
 */
function RowWaker({ rowList, renderedRows }: RowWakerProps): null {
  useCommitEffect(() => {
    commitRows(rowList, renderedRows);
    const rowsToRender = rowList.rowsToRender;
    if (rowsToRender.length === 0) {
      return;
    }
    rowList.rowsToRender = [];
    const rowElements = renderedRows.rowElements;
    for (const row of rowsToRender) {
      // A row that rendered in the meantime, was replaced, or left the list is skipped
      // (A position, as a number or its string: see `RowList.run`)
      const element = rowElements[row.rowNode.keyInParent as number];
      if (row.needsRender && element?.props.listRow === row) {
        (row.requestRender as () => void)();
      }
    }
  });
  return null;
}

/** What the list's component returns for `rendered`: its rows, then the place they are woken from. */
function createOutput(rowList: RowList, rendered: RenderedRows): ReactElement | null {
  if (rendered.rowGroup === null) {
    return null;
  }
  // An unkeyed fragment returned from a component is not a node of its own, so the
  // group of rows stays a direct child of the list's component
  return React.createElement(
    React.Fragment,
    null,
    rendered.rowGroup,
    React.createElement(RowWaker, { rowList, renderedRows: rendered }),
  );
}

/**
 * `true` for a list that has never had a row and still has none. Its component then
 * returns `null` without calling `renderRows`: nothing would come of the call, and a
 * function that never runs is never compiled. A page that loads with an empty list
 * (most do) keeps 2 KB less memory for it. The list is subscribed all the same, so
 * its first row is not missed.
 */
export function hasNoRowsYet(rowList: RowList): boolean {
  if (rowList.committed !== NOTHING_RENDERED) {
    return false;
  }
  const items = rowList.listNode.peek() as { length?: number } | null | undefined;
  if (items != null && items.length !== 0) {
    if (items.length) {
      return false;
    }
    // No list. A `Map` or a `Set` comes here only before any switch: it says so, with
    // the core's own error (a message of its own was 59 bytes in every app that shows a
    // list). Once a switch is on, the collections' code takes every one before here
    rejectWithoutCollections(items);
  }
  // (A render with rows that React abandoned may have left its own result here)
  rowList.latest = NOTHING_RENDERED;
  return true;
}

/**
 * `true` when the committed row `element` belongs at position `index`: its node is
 * the list's node for that position (a node follows its item when the list resizes,
 * so this holds for a row that merely moved up or down).
 */
function isRowAt(
  element: RowElement | undefined,
  listNode: PodNode<unknown>,
  index: number,
): element is RowElement {
  // (No element, no node: `undefined` is never the list's node)
  const rowNode = element?.props.listRow.rowNode;
  return rowNode?.parent === listNode && Number(rowNode.keyInParent) === index;
}

/**
 * `true` when at least one row of the previous render is still in this one (React
 * matches rows by `key`, which it stores on each element as a string).
 *
 * Nearly every change keeps the first or the last row (an append, a removal, an
 * update, a swap further down), so those two are compared first; only when both
 * differ are all keys looked at.
 */
function sharesARow(
  previousRows: ReadonlyArray<ReactElement>,
  rows: ReadonlyArray<ReactElement>,
): boolean {
  const lastIndex = rows.length - 1;
  const previousLastIndex = previousRows.length - 1;
  // (A list with empty slots has no row in them: a guess that is wrong only takes
  // React longer)
  if (
    previousRows[0]?.key === rows[0]?.key ||
    previousRows[previousLastIndex]?.key === rows[lastIndex]?.key
  ) {
    return true;
  }
  const previousKeys = new Set(previousRows.map((row) => row.key));
  return rows.some((row) => previousKeys.has(row.key));
}

/**
 * Rows that are out of date can be told to render one by one, from the commit of
 * `<RowWaker>`: that takes React a second pass, and about as long per row as looking
 * at twelve rows that did not change. (On React 19 a launch's few changed rows are
 * told as they are written, in the first pass, see `RowList.run`; a row put in line
 * by a commit, `watchRow`, still takes the second.) Or the list can build them anew
 * right away, in the render that is running (a new row is a new element, which React
 * renders in that very pass): no second pass, but React then looks at every row of
 * the list. The list does whichever is less work.
 */
const ROWS_PER_REBUILT_ROW = 12;
const ROWS_PER_SECOND_PASS = 512;

/**
 * For a list whose shape is unchanged and that has rows in line: replaces, in `rows`
 * (a copy of the committed rows), each row in line by a new one. Only those rows are
 * looked at (the list was told of every item that changed, see `RowList.run`, which
 * is also all that telling rows from a commit relies on), so updating a hundred rows
 * of a thousand copies one array and builds a hundred elements.
 */
function rebuildRowsInLine(rowList: RowList, rows: RowElement[], newRows: ListRow[]): void {
  for (const row of rowList.rowsToRender) {
    // (A position, as a number or its string: see `RowList.run`)
    const index = row.rowNode.keyInParent as number;
    const element = rows[index];
    // A row that rendered in the meantime, was replaced, or left the list is skipped
    if (row.needsRender && element?.props.listRow === row) {
      const newRow = new ListRow(row.rowKind, row.rowNode);
      newRows.push(newRow);
      // (The shape is the same, so the row keeps its key and the key function is not asked)
      rows[index] = React.createElement(SatelliteRow, { key: element.key as Key, listRow: newRow });
    }
  }
}

/** Builds what the list's component returns: one element per item, in one keyed group. */
export function renderRows(
  rowList: RowList,
  isReadonlyList: boolean,
  keyExtractor: RowKeyExtractor | undefined,
  rowRenderer: RowRenderer,
): ReactElement | null {
  const listNode = rowList.listNode;
  const committed = rowList.committed;

  let rowKind = committed.rowKind;
  if (
    rowKind === undefined ||
    rowKind.rowRenderer !== rowRenderer ||
    rowKind.isReadonlyList !== isReadonlyList
  ) {
    rowKind = {
      rowRenderer,
      isReadonlyList,
      // A render function declaring exactly `(item$)` never sees the index, so its rows
      // are spared a re-render when an earlier row is removed and their position shifts
      passesIndex: rowRenderer.length !== 1,
    };
  }
  // A row whose item did not change is handed to React as the very element it was
  // given last time. React then skips that row without comparing anything, and
  // nothing is built for it here: appending to 10,000 rows builds 1,000 elements,
  // not 11,000.
  const canReuseRows = rowKind === committed.rowKind && committed.listNode === listNode;
  // With another `keyExtractor` (or none where there was one), every key is asked
  // for again, and a row stays only if its key comes out the same
  const hasSameKeySource = committed.rowKeyExtractor === keyExtractor;

  // Nothing to add, remove or re-key (rows are waiting to render, or a parent
  // rendered): React gets back the group of rows it already has, and skips it
  // without looking at a single row. Not so when enough rows are waiting that
  // building them anew is less work (`rebuildRowsInLine` does that), or when a group
  // whose rows were all removed a moment ago is still to be taken away.
  const hasEmptiedGroup = committed.rowGroup !== null && committed.rowElements.length === 0;
  // An item's node moves only when the list is given another number of items. One
  // launch can do that twice and end with the number it began with (a row removed, a
  // row added): the rows are then other rows, although their number says otherwise.
  const haveNodesMoved = committed.itemNodesSeen !== listNode.itemNodes;
  // Without a key function the shape is the number of rows, which such a launch leaves
  // as it was; with one it is the list's `shallowVersion`, which every write moves on
  const hasSameShape =
    hasSameKeySource &&
    committed.shapeSeen === rowList.shapeSeen &&
    (rowList.isKeyed || !haveNodesMoved);
  if (
    canReuseRows &&
    hasSameShape &&
    !hasEmptiedGroup &&
    rowList.rowsToRender.length * ROWS_PER_REBUILT_ROW + ROWS_PER_SECOND_PASS <=
      committed.rowElements.length
  ) {
    rowList.latest = committed;
    return createOutput(rowList, committed);
  }
  // The shape is the same and rows are in line: only those rows are built anew
  const rebuildsRowsInLine =
    canReuseRows && hasSameShape && !hasEmptiedGroup && rowList.rowsToRender.length > 0;

  const items = (listNode.peek() ?? NO_ROWS) as ReadonlyArray<unknown>;
  const committedElements = committed.rowElements;
  const committedItems = committed.rowItems;
  // After a removal or an insertion, a surviving item's row is this many places away.
  // It can be reused from there only if neither the row nor its key was given the index.
  // (Rows also move when a launch removes as many as it adds: `shift` is 0 then.)
  const shift = committedItems.length - items.length;
  const canReuseShiftedRows =
    canReuseRows &&
    (shift !== 0 || haveNodesMoved) &&
    !rowKind.passesIndex &&
    (keyExtractor === undefined || keyExtractor.length < 2);

  // No item node has moved since the committed render: a row whose item is still the
  // same object is then the right row, without a look at the row itself
  const hasRowsInPlace = canReuseRows && hasSameKeySource && !haveNodesMoved;

  // Where every row is still in its place and none was added or removed, the rows start
  // as a copy of the committed ones, and only a position whose item is another object
  // is written to (a swap of two rows of a thousand writes two)
  const startsFromCommittedRows = rebuildsRowsInLine || (hasRowsInPlace && shift === 0);
  const rows: RowElement[] = startsFromCommittedRows ? committedElements.slice() : [];
  const newRows: ListRow[] = [];
  if (rebuildsRowsInLine) {
    rebuildRowsInLine(rowList, rows, newRows);
  }
  // Where to look for the committed row of a surviving item that is at neither of the
  // two positions tried first. One write (or one launch) can add rows in two places,
  // or take one away and add another: the surviving rows are then no fixed number of
  // places from where they were, but they are still in the order they were in. So
  // each is the first committed row, after the one found before it, whose item is
  // still in the list; the rows passed over on the way left, and are not looked at
  // again. (-1, where no row is, while no node has moved: there is then no such
  // row to find, as for the new rows of an append.)
  let nextCommittedIndex = hasRowsInPlace ? -1 : 0;
  // (With the rows in line built anew, there is nothing left for the loop to look at)
  const itemCount = rebuildsRowsInLine ? 0 : items.length;
  let hasEmptySlots = false;
  /** A row on screen is in a slot that is empty now. */
  let hasRowInEmptySlot = false;
  for (let index = 0; index < itemCount; index += 1) {
    const item = items[index];
    // An empty slot (a page of results that has partly arrived) is no item, and has no
    // row, as `map` and `forEach` pass over it. (Asked only of `undefined`: a list
    // without empty slots, as nearly every list is, pays one comparison per row)
    if (item === undefined && !(index in items)) {
      hasEmptySlots = true;
      hasRowInEmptySlot ||= rows[index] !== undefined;
      delete rows[index];
      continue;
    }
    if (hasRowsInPlace && index < committedElements.length && committedItems[index] === item) {
      if (!startsFromCommittedRows) {
        rows[index] = committedElements[index];
      }
      continue;
    }
    let previousIndex = index;
    let element = canReuseRows ? committedElements[index] : undefined;
    if (!isRowAt(element, listNode, index)) {
      previousIndex = index + shift;
      element = canReuseShiftedRows ? committedElements[previousIndex] : undefined;
      if (!isRowAt(element, listNode, index)) {
        // (Asked in line, not through `isRowAt`: every new row of an append comes by
        // here, and finds no committed row to ask)
        element = canReuseShiftedRows ? committedElements[nextCommittedIndex] : undefined;
        while (element !== undefined) {
          const rowNode = element.props.listRow.rowNode;
          // Where the row's item is now, or -1 when it left the list
          const position = rowNode.parent === listNode ? Number(rowNode.keyInParent) : -1;
          if (position === index) {
            previousIndex = nextCommittedIndex;
            break;
          }
          if (position > index) {
            // Further down the list: this item is a new one, put in before that row
            element = undefined;
            break;
          }
          nextCommittedIndex += 1;
          element = committedElements[nextCommittedIndex];
        }
      }
    }
    if (element !== undefined) {
      nextCommittedIndex = previousIndex + 1;
    }
    let key: Key | undefined;
    let hasKey = false;
    if (element !== undefined && (committedItems[previousIndex] !== item || !hasSameKeySource)) {
      // The item was replaced by another object, or keys are made another way. The
      // row stays only if its key is still the same, and only if it read nothing
      // that changed (otherwise it is built anew, and so renders in this very pass).
      const row = element.props.listRow;
      // (While the list's shape is the same, no item was replaced: a row whose item
      // changed inside keeps its key, and the key function is not asked. Otherwise the
      // key is what the `keyExtractor` says, or else the key of the item's node.)
      if (hasSameShape) {
        key = element.key as Key;
      } else {
        key =
          keyExtractor === undefined ? getRowKey(row.rowNode) : keyExtractor(item as never, index);
      }
      hasKey = true;
      if (String(key) !== element.key || row.needsRender || hasItemChanged(row)) {
        element = undefined;
      }
    }
    if (element !== undefined) {
      rows[index] = element;
      continue;
    }
    const itemNode = listNode.getChild(index);
    if (!hasKey) {
      // What the `keyExtractor` says, or else the key of the item's node. When a list
      // resizes, an item's node follows the item, so a key derived from the node keeps
      // each recycled row attached to its item without a keyExtractor
      key = keyExtractor === undefined ? getRowKey(itemNode) : keyExtractor(item as never, index);
    }
    const row = new ListRow(rowKind, itemNode);
    newRows.push(row);
    rows[index] = React.createElement(SatelliteRow, { key, listRow: row });
  }

  // React inserts new rows into a parent that is already on screen one at a time,
  // and for each one it walks the rows after it to find where it goes: filling an
  // empty table with 10,000 rows takes 50 million such steps. When none of the rows
  // was on screen before (an empty list was filled, or every item was replaced),
  // they are handed over as a new group instead, which React inserts in one go. A
  // row that was on screen keeps its group, so it keeps its DOM node and its state.
  const startsNewGroup =
    rows.length > 0 && (committedElements.length === 0 || !sharesARow(committedElements, rows));
  const groupNumber = startsNewGroup ? committed.groupNumber + 1 : committed.groupNumber;
  if (hasEmptySlots !== rowList.hasEmptySlots && !rebuildsRowsInLine) {
    rowList.hasEmptySlots = hasEmptySlots;
    rowList.shapeSeen = readShape(rowList);
  }

  if (
    !hasRowInEmptySlot &&
    newRows.length === 0 &&
    shift === 0 &&
    !haveNodesMoved &&
    rows.length === committedElements.length &&
    !hasEmptiedGroup
  ) {
    // Every row is the one already on screen, in the same place, so React gets back
    // the group it already has. What was checked just now (these items, these keys)
    // is noted on the committed render itself; nothing about the screen changes.
    committed.rowItems = items;
    committed.rowKeyExtractor = keyExtractor;
    committed.shapeSeen = rowList.shapeSeen;
    committed.itemNodesSeen = listNode.itemNodes;
    rowList.latest = committed;
    return createOutput(rowList, committed);
  }

  const rendered: RenderedRows = {
    rowElements: rows,
    rowItems: items,
    newRows,
    groupNumber,
    rowKind,
    rowKeyExtractor: keyExtractor,
    listNode,
    shapeSeen: rowList.shapeSeen,
    itemNodesSeen: listNode.itemNodes,
    // An empty list ends up rendering nothing at all. React works with two copies of
    // every fiber, and a group that stayed mounted would keep a thousand dead rows
    // alive on them, as previous props and as deleted children, until it was rendered
    // twice more (measured: 2.0 MB after five create and clear cycles without the
    // group, 2.6 MB with it). But the rows are not removed together with their group:
    // React takes a thousand rows removed one by one down faster than one group of a
    // thousand (its loop over one deleted subtree runs once, and so never gets
    // optimised). The list is therefore first rendered as an emptied group, and
    // `commitRows` asks for the render that takes the group away.
    rowGroup:
      rows.length === 0 && committedElements.length === 0
        ? null
        : React.createElement(React.Fragment, { key: groupNumber }, rows),
  };
  rowList.latest = rendered;
  return createOutput(rowList, rendered);
}
