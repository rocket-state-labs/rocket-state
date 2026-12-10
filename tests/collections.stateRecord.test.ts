import { afterEach, describe, expect, it, vi } from 'vitest';
import { pod, refPod, restorePods } from '../src';
import { enableMapsAndSets } from '../src/collections';
import { startStateRecord } from '../src/stateRecord';
import { readAsOf, releaseStateRecord } from '../src/tracking';

enableMapsAndSets();

/**
 * The record a hydrating page keeps of the state (`stateRecord.test.ts` holds the rest):
 * a pod of a `Map` or a `Set` read as of then answers from the value of then, and
 * whether it is the pod of a `Map` at all is a matter of what it held then.
 */
describe('a record of the state, and the pods of a Map or a Set (enableMapsAndSets)', () => {
  afterEach(() => {
    vi.stubGlobal('WeakRef', undefined);
    releaseStateRecord();
    vi.unstubAllGlobals();
    restorePods();
  });

  it('reads an entry, size, has and the iterators as they were', () => {
    const stock$ = pod(new Map([['bolts', { count: 1 }]]));
    const record = startStateRecord();

    stock$.get('bolts').count.set(5);
    stock$.set('nuts', { count: 2 });

    expect(readAsOf(record, () => stock$.get('bolts').count.get())).toBe(1);
    expect(readAsOf(record, () => stock$.size)).toBe(1);
    expect(readAsOf(record, () => stock$.has('nuts'))).toBe(false);
    expect(readAsOf(record, () => [...stock$.keys()])).toEqual(['bolts']);
    expect(stock$.size).toBe(2);
  });

  it('reads an entry asked for only now as it was then', () => {
    const stock$ = pod(new Map([['bolts', 1]]));
    const record = startStateRecord();

    stock$.set('bolts', 9);

    expect(readAsOf(record, () => stock$.get('bolts').get())).toBe(1);
  });

  it('answers as the pod of a Map for a pod that held one then and an object now', () => {
    const place$ = pod<Map<string, number> | { size: number }>(new Map([['a', 1]]));
    const record = startStateRecord();

    place$.set({ size: 7 });

    const placeThen = place$ as unknown as {
      size: number;
      has(key: string): boolean;
      get(key: string): { get(): unknown };
    };
    expect(readAsOf(record, () => placeThen.size)).toBe(1);
    expect(readAsOf(record, () => placeThen.has('a'))).toBe(true);
    expect(readAsOf(record, () => placeThen.get('a').get())).toBe(1);
  });

  it('answers as the pod of an object for a pod that held one then and a Map now', () => {
    const place$ = pod<{ size: number } | Map<string, number>>({ size: 7 });
    const record = startStateRecord();

    place$.set(new Map([['a', 1]]));

    const placeThen = place$ as unknown as { size: { get(): unknown } };
    expect(readAsOf(record, () => placeThen.size.get())).toBe(7);
    expect((place$ as unknown as Map<string, number>).size).toBe(1);
  });

  it('reads an entry of a Map that came since as nothing, for a pod that held none then', () => {
    const prices$ = pod<Map<string, number> | null>(null);
    const record = startStateRecord();

    prices$.set('bolts', 3);

    expect(readAsOf(record, () => prices$.get('bolts').get())).toBeUndefined();
    expect(prices$.get('bolts').get()).toBe(3);
  });

  it('reads a Set as it was', () => {
    const tags$ = pod(new Set(['red']));
    const record = startStateRecord();

    tags$.add('blue');

    expect(readAsOf(record, () => tags$.has('blue'))).toBe(false);
    expect(readAsOf(record, () => tags$.size)).toBe(1);
    expect(readAsOf(record, () => [...tags$])).toEqual(['red']);
  });

  it('works an entry of a computed Map out from its sources as they were', () => {
    const stock$ = pod(new Map([['bolts', 1]]));
    const doubled$ = pod(
      () => new Map([...stock$.get()].map(([key, count]) => [key, count * 2] as const)),
    );
    expect(doubled$.get('bolts').get()).toBe(2);
    const record = startStateRecord();

    stock$.set('bolts', 5);
    stock$.set('nuts', 1);

    expect(readAsOf(record, () => doubled$.get('bolts').get())).toBe(2);
    expect(readAsOf(record, () => doubled$.size)).toBe(1);
    expect(readAsOf(record, () => doubled$.has('nuts'))).toBe(false);
    expect(doubled$.get('bolts').get()).toBe(10);
  });

  it('reads a ref pod of a Map as it was', () => {
    const handlers$ = refPod(new Map([['save', 1]]));
    const record = startStateRecord();

    handlers$.set('close', 2);

    expect(readAsOf(record, () => handlers$.size)).toBe(1);
    expect(readAsOf(record, () => handlers$.has('close'))).toBe(false);
    expect(readAsOf(record, () => [...handlers$.keys()])).toEqual(['save']);
  });

  it('reaches the entry of the row that was at a position then', () => {
    const rows$ = pod([
      { id: 'a', stock: new Map([['bolts', 1]]) },
      { id: 'b', stock: new Map([['bolts', 2]]) },
    ]);
    rows$[0].stock.get('bolts');
    rows$[1].stock.get('bolts');
    const record = startStateRecord();

    rows$.remove((row) => row.id === 'a');

    expect(readAsOf(record, () => rows$[0].stock.get('bolts').get())).toBe(1);
    expect(rows$[0].stock.get('bolts').get()).toBe(2);
  });
});
