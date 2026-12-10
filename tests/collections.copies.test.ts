import { afterEach, describe, expect, it } from 'vitest';
import { launchPods, pod, restorePods, satellite } from '../src';
import { enableMapsAndSets } from '../src/collections';
import { POD_NODE } from '../src/handle';

enableMapsAndSets();

/**
 * The copies of a `Map` and a `Set` follow the rule every pod follows ("A copy is the
 * engine's own until a value is handed out"), pinned: these look at what a pod holds
 * without handing it out, which only a test does, and fail where every write copies.
 */
afterEach(() => {
  restorePods();
});

/** What a pod holds, read without handing it out (a read would let go of the copies). */
function heldValue(pod$: object): unknown {
  return (pod$ as Record<symbol, { currentValue: unknown }>)[POD_NODE].currentValue;
}

describe('the copies of a Map and a Set', () => {
  it('writes an entry into the Map the write before copied, also in a later launch', () => {
    const counts = new Map([['a', 1]]);
    const counts$ = pod(counts);
    counts$.set('b', 2);
    const copy = heldValue(counts$);

    launchPods(() => {
      counts$.set('c', 3);
    });
    counts$.get('a').set(10);
    counts$.delete('b');

    expect(copy).not.toBe(counts);
    expect(heldValue(counts$)).toBe(copy);
    expect([...counts$.peek()]).toEqual([
      ['a', 10],
      ['c', 3],
    ]);
  });

  it('adds to the Set the add before copied', () => {
    const tags$ = pod(new Set(['red']));
    tags$.add('blue');
    const copy = heldValue(tags$);

    tags$.add('green');
    tags$.delete('red');

    expect(heldValue(tags$)).toBe(copy);
  });

  it('writes a Map inside an object into the copies the write before made, up to the root', () => {
    const store$ = pod({ users: new Map([['u1', { name: 'Ada' }]]), title: 'Crew' });
    store$.users.set('u2', { name: 'Grace' });
    const rootCopy = heldValue(store$);
    const usersCopy = heldValue(store$.users);

    store$.users.get('u1').name.set('Ada Lovelace');

    expect(heldValue(store$)).toBe(rootCopy);
    expect(heldValue(store$.users)).toBe(usersCopy);
  });

  it('copies again once a value was handed out', () => {
    const counts$ = pod(new Map([['a', 1]]));
    counts$.set('b', 2);
    const handedOut = counts$.get();

    counts$.set('c', 3);

    expect(heldValue(counts$)).not.toBe(handedOut);
    expect(handedOut.has('c')).toBe(false);
  });

  it('keeps the copy while a satellite reads only the size', () => {
    const counts$ = pod(new Map<string, number>());
    const sizes: number[] = [];
    satellite(() => {
      sizes.push(counts$.size);
    });
    counts$.set('a', 1);
    const copy = heldValue(counts$);

    counts$.set('b', 2);

    expect(heldValue(counts$)).toBe(copy);
    expect(sizes).toEqual([0, 1, 2]);
  });

  it('starts from a new Map, never the one the app gave, after a reset', () => {
    const counts = new Map([['a', 1]]);
    const counts$ = pod(counts);
    counts$.set('b', 2);
    counts$.reset();

    counts$.set('c', 3);

    expect([...counts]).toEqual([['a', 1]]);
    expect(heldValue(counts$)).not.toBe(counts);
  });
});
