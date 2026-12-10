import type { ReactNode } from 'react';
import type { Pod, ReadonlyPod, ReadonlyPodMethods } from '../types';

/**
 * The types of `<Satellite.Each>` over a pod that holds a `Map` or a `Set` (2026-12-04).
 * Types only: the rows are in `rocket-state/collections/react`, whose
 * `enableMapsAndSets()` an app calls to list one. (`peek()` is asked for the value's type,
 * not `get()`: the `get` of a `Map`'s pod is also `get(key)`, and `ReturnType` would take
 * that one.)
 */

/** Any pod holding a `Map`: writable or read-only, possibly `null` / `undefined`. */
export type MapListPod = ReadonlyPodMethods<ReadonlyMap<unknown, unknown> | null | undefined>;

/** Any pod holding a `Set`: writable or read-only, possibly `null` / `undefined`. */
export type SetListPod = ReadonlyPodMethods<ReadonlySet<unknown> | null | undefined>;

/** The `Map` a pod holds when it holds one. */
type MapOf<MapPod extends MapListPod> = NonNullable<ReturnType<MapPod['peek']>>;

/** The type of the keys of the `Map` a pod holds. */
export type MapEntryKey<MapPod extends MapListPod> =
  MapOf<MapPod> extends ReadonlyMap<infer Key, unknown> ? Key : never;

/**
 * The pod a row is given: the entry's pod, `map$.get(key)`, read-only for a read-only
 * pod. A row is rendered only for a key that is there, so its value is the entry's, and
 * never `undefined` on account of the `Map` (as for a list's row).
 */
export type MapEntryPod<MapPod extends MapListPod> =
  MapOf<MapPod> extends ReadonlyMap<unknown, infer Value>
    ? MapPod extends { set: unknown }
      ? Pod<Value>
      : ReadonlyPod<Value>
    : never;

/** The type of the members of the `Set` a pod holds. */
export type SetMember<SetPod extends SetListPod> =
  NonNullable<ReturnType<SetPod['peek']>> extends ReadonlySet<infer Item> ? Item : never;

export interface SatelliteEachMapProps<MapPod extends MapListPod> {
  pod: MapPod;
  /**
   * One row per entry, in the `Map`'s order, given the entry's pod (`map$.get(key)`) and
   * its key. A row renders only when what it read changed; it keeps its state for as long
   * as its key is in the `Map`. (No `keyExtractor`: a row is its entry's.)
   */
  children: (value$: MapEntryPod<MapPod>, key: MapEntryKey<MapPod>) => ReactNode;
}

export interface SatelliteEachSetProps<SetPod extends SetListPod> {
  pod: SetPod;
  /** One row per member, in the `Set`'s order, given a read-only pod of the member and the member. */
  children: (item$: ReadonlyPod<SetMember<SetPod>>, item: SetMember<SetPod>) => ReactNode;
}
