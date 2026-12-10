import { React } from './reactNamespace';
import type { Key, ReactElement, ReactNode } from 'react';
import { ComputedPodNode } from '../computed';
import { getPodNode } from '../handle';
import type { IdentifyOptions, Pod, PodSource, ReadonlyPod, ReadonlyPodMethods } from '../types';
import { collectionHooks } from '../values';
import { copyOfComputedList } from './computedList';
import type {
  MapListPod,
  SatelliteEachMapProps,
  SatelliteEachSetProps,
  SetListPod,
} from './entryListTypes';
import type { RowRenderer } from './listRow';
import { storeFor, useStore } from './readerStore';
import { hasNoRowsYet, readShape, renderRows, RowList, type RowKeyExtractor } from './rowList';
import { useTrackedRender } from './usePodValue';

// React 16.8 has no `react/jsx-runtime`, so these files call `createElement` directly.

export interface SatelliteProps extends IdentifyOptions {
  /** A pod (renders its value) or a render function (re-renders when a pod it reads changes). */
  children: PodSource<ReactNode>;
}

/**
 * Renders a pod's value, or the result of a render function, and re-renders only
 * itself when that changes — never the parent component. It adds no wrapper
 * element, so it works inside DOM text and inside a React Native `<Text>`.
 */
function SatelliteComponent({ children, identify }: SatelliteProps): ReactElement | null {
  'use no memo'; // Its output depends on the pods it reads, not only on its props (see useTrackedRender)
  // Typed as an element so the component is usable with every @types/react version
  return useTrackedRender(children, identify) as ReactElement | null;
}

/** Any pod holding a list: writable, read-only or computed, possibly `null` / `undefined`. */
export type ListPod = ReadonlyPodMethods<ReadonlyArray<unknown> | null | undefined> & {
  readonly [index: number]: unknown;
};

export type ListPodItems<List extends ListPod> = NonNullable<ReturnType<List['get']>>;

/**
 * The pod a row is given. For a list that may be `null`, `list$[0]` may read
 * `undefined`; a row is only rendered for an item that is there, so its pod's value
 * is the item, and never `undefined` on account of the list.
 */
export type ListItemPod<List extends ListPod> = [ReturnType<List['get']>] extends [
  ListPodItems<List>,
]
  ? List[number]
  : List extends { set: unknown }
    ? Pod<ListPodItems<List>[number]>
    : ReadonlyPod<ListPodItems<List>[number]>;

export interface SatelliteEachProps<List extends ListPod> {
  pod: List;
  /**
   * Stable identity of an item. With it, rows follow their item when the list is
   * reordered. Without it, rows are recycled: a swap, a sort, or a whole new page
   * of items only updates the rows whose content differs, in place (fastest, but
   * row components must not hold local state tied to a specific item).
   */
  keyExtractor?: (item: ListPodItems<List>[number], index: number) => Key;
  /**
   * Receives the item's pod (not its raw value), so a row can subscribe to exactly
   * what it shows. Declare the second parameter only if the row needs its index:
   * a row that receives it re-renders whenever its position changes.
   */
  children: (item$: ListItemPod<List>, index: number) => ReactNode;
}

/**
 * Renders one row per list item. Changing an item re-renders only that row (or
 * only the `<Satellite>` leaf inside it); the list's own component does real work
 * only when rows must be added, removed, or re-keyed.
 */
function SatelliteEach<List extends ListPod>({
  pod,
  keyExtractor,
  children,
}: SatelliteEachProps<List>): ReactElement | null {
  'use no memo'; // The rows depend on the list's current items, not only on the props
  const podNode = getPodNode(pod);
  // A `Map` or a `Set` is listed by the rows of `rocket-state/collections/react`, which
  // its switch registers here (`undefined` until then: an app without it pays this one
  // comparison). They answer `undefined` for a pod they do not list, before any hook,
  // and call the hooks below, in this order, for one they do: a pod that holds `null`
  // and then a `Map` changes hands between them without a change of hooks.
  const entryRows = collectionHooks.renderEntryRows?.(podNode as never, pod, children as never);
  if (entryRows !== undefined) {
    return entryRows as ReactElement | null;
  }
  // The rows of a computed list follow a plain copy of it (see `computedList.ts`)
  const isComputedList = podNode instanceof ComputedPodNode;
  const listNode = isComputedList ? copyOfComputedList(podNode) : podNode;
  const rowListRef = React.useRef<RowList | undefined>(undefined);
  const latestRowList = rowListRef.current;
  // A list of rows is for one list and one way of keying rows, for good: a render
  // React does not commit (a transition to another workspace that waits) leaves the
  // one on screen as it is (see `storeFor`)
  const rowList = storeFor(latestRowList, RowList, listNode, keyExtractor !== undefined, undefined);
  rowListRef.current = rowList;
  // Notes what React committed. A passive effect on purpose: a list with rows has
  // `<RowWaker>` for what must happen inside the commit, and an empty one needs nothing
  // there (a layout effect here made React compile its commit code on every page load).
  React.useEffect(rowList.commitEffect);
  // Before the snapshot is read: the render that follows is for this shape. (In line:
  // the list's component renders at every change of the list's shape)
  rowList.needsRender = false;
  rowList.shapeSeen = readShape(rowList);
  // A list React hydrates is where the record of the state starts, as any reader's
  // first hydrating render is, unless a string is being made
  useStore(rowList, latestRowList === undefined);
  if (hasNoRowsYet(rowList)) {
    return null;
  }
  return renderRows(
    rowList,
    // Rows receive the same kind of pod the list is: read-only items for a read-only
    // list (a `.readonly()` view, a reducer pod, ...), recognised by its missing `set`,
    // and for a computed list, whose copy is not to be written to by a row
    isComputedList || (pod as { set?: unknown }).set === undefined,
    keyExtractor as RowKeyExtractor | undefined,
    children as RowRenderer,
  );
}

/**
 * `<Satellite.Each>`: a list's rows, and, once `enableMapsAndSets()` of
 * `rocket-state/collections/react` was called, a `Map`'s or a `Set`'s. (The list last:
 * when no form fits, TypeScript names what the last one wanted.)
 */
export interface SatelliteEachComponent {
  <MapPod extends MapListPod>(props: SatelliteEachMapProps<MapPod>): ReactElement | null;
  <SetPod extends SetListPod>(props: SatelliteEachSetProps<SetPod>): ReactElement | null;
  <List extends ListPod>(props: SatelliteEachProps<List>): ReactElement | null;
}

/**
 * `<Satellite>{count$}</Satellite>`, `<Satellite>{() => <b>{count$.get()}</b>}</Satellite>`,
 * and `<Satellite.Each pod={items$} keyExtractor={(item) => item.id}>{(item$) => ...}</Satellite.Each>`.
 */
export const Satellite = /* @__PURE__ */ Object.assign(SatelliteComponent, {
  Each: SatelliteEach as SatelliteEachComponent,
});
