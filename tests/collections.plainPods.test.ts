import { describe, it, expect, afterEach } from 'vitest';
import { persist, pod, restorePods, satellite } from '../src';
import { enableMapsAndSets } from '../src/collections';
import { POD_NODE } from '../src/handle';
import { startStateRecord } from '../src/stateRecord';
import { keepStateRecord, readAsOf } from '../src/tracking';

/**
 * A pod of anything but a Map or a Set, with the switch on, is what it was: the trap of
 * the switch answers it as the trap of before does (a copy of it, in line).
 */
enableMapsAndSets();

/** Reaches a name the types do not offer, as plain JavaScript can. */
function memberOf(pod$: object, name: string | symbol): unknown {
  return (pod$ as Record<string | symbol, unknown>)[name];
}

describe('a pod of anything else, with enableMapsAndSets()', () => {
  afterEach(() => {
    restorePods();
  });

  it('answers a symbol with nothing, but the one that finds its node', () => {
    const user$ = pod({ name: 'Ada' });
    const counts$ = pod(new Map([['a', 1]]));

    expect(memberOf(user$, Symbol.iterator)).toBeUndefined();
    expect(memberOf(user$, POD_NODE)).toBeDefined();
    expect(memberOf(counts$, Symbol.toStringTag)).toBeUndefined();
    expect(memberOf(counts$, POD_NODE)).toBeDefined();
  });

  it('pushes into a list that is not there yet', () => {
    const rows$ = pod<string[] | null>(null);

    rows$.push('first');

    expect(rows$.get()).toEqual(['first']);
  });

  it('has no write method on a read-only view', () => {
    const view$ = pod({ name: 'Ada' }).readonly();

    expect(memberOf(view$, 'set')).toBeUndefined();
    expect(view$.name.get()).toBe('Ada');
  });

  it('gives a persisted pod its isHydrated', () => {
    const settings$ = pod(
      { theme: 'dark' },
      { persist: persist({ key: 'settings', storage: undefined }) },
    );

    expect(settings$.isHydrated.get()).toBe(true);
  });

  it('makes a reader of a position of a list depend on its length', () => {
    const rows$ = pod(['a', 'b']);
    const firstRows: string[] = [];
    satellite(() => {
      firstRows.push(rows$[0].get());
    });

    rows$.set(['c', 'a', 'b']);

    expect(firstRows).toEqual(['a', 'c']);
  });

  it('reads a list as it was when a read answers as of an earlier moment', () => {
    const shelf$ = pod<{ remove: string } | string[]>({ remove: 'kept' });
    const record = keepStateRecord(startStateRecord());
    shelf$.set(['a']);

    const removeThen = readAsOf(record, () =>
      (memberOf(shelf$, 'remove') as { peek(): unknown }).peek(),
    );

    expect(removeThen).toBe('kept');
  });

  it('keeps a dictionary without a prototype a pod of its fields', () => {
    const words$ = pod(Object.assign(Object.create(null) as Record<string, number>, { a: 1 }));

    words$.a.set(2);

    expect(words$.get().a).toBe(2);
  });

  it('reads the member where a Map was and a Set is now (the pod a row of a Set is given)', () => {
    // (2026-12-04: a member of a `Set` has a read-only pod for `<Satellite.Each>`, the node
    // of its key, which reads the member while the `Set` has it and `undefined` after)
    const things$ = pod<Map<string, number> | Set<string>>(new Map([['a', 1]]));
    const entry$ = (things$ as unknown as { get(key: string): { get(): unknown } }).get('a');

    things$.set(new Set(['a']));
    expect(entry$.get()).toBe('a');

    things$.set(new Set(['b']));
    expect(entry$.get()).toBeUndefined();
  });
});
