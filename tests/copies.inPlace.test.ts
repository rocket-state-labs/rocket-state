import { afterEach, describe, expect, it } from 'vitest';
import { pod, restorePods, satellite } from '../src';
import { POD_NODE } from '../src/handle';

/**
 * What the copies that outlive their launch are for, pinned: a write in a launch of its
 * own changes, in place, the copy an earlier write made, as long as nobody has been
 * handed a value since. (`tests/copies.acrossLaunches.test.ts` holds what anybody can
 * see; these look at what a pod holds without handing it out, which only a test does,
 * and fail where every write copies.)
 */
afterEach(() => {
  restorePods();
});

/** What a pod holds, read without handing it out (a read would let go of the copies). */
function heldValue(pod$: object): unknown {
  return (pod$ as Record<symbol, { currentValue: unknown }>)[POD_NODE].currentValue;
}

describe('a write in a launch of its own, nobody having read since the write before', () => {
  it('pushes into the list the push before made', () => {
    const list$ = pod([1]);
    list$.push(2);
    const listAfterFirstPush = heldValue(list$);
    list$.push(3);
    list$.push(4);
    expect(heldValue(list$)).toBe(listAfterFirstPush);
    expect(list$.peek()).toEqual([1, 2, 3, 4]);
  });

  it('writes an item into the list the write before copied', () => {
    const list$ = pod([1, 2, 3]);
    list$[0].set(10);
    const listAfterFirstWrite = heldValue(list$);
    list$[1].set(20);
    list$[2].set(30);
    expect(heldValue(list$)).toBe(listAfterFirstWrite);
    expect(list$.peek()).toEqual([10, 20, 30]);
  });

  it('writes a nested field into the objects the write before copied, up to the root', () => {
    const state$ = pod({ user: { name: 'a', age: 1 }, other: {} });
    state$.user.name.set('b');
    const rootAfterFirstWrite = heldValue(state$);
    const userAfterFirstWrite = heldValue(state$.user);
    state$.user.age.set(2);
    expect(heldValue(state$)).toBe(rootAfterFirstWrite);
    expect(heldValue(state$.user)).toBe(userAfterFirstWrite);
    expect(state$.peek()).toEqual({ user: { name: 'b', age: 2 }, other: {} });
  });

  it('pushes in place while a satellite reads only the length', () => {
    const list$ = pod<number[]>([]);
    const lengths: number[] = [];
    const [stop] = satellite(() => {
      lengths.push(list$.length.get());
    });
    list$.push(1);
    const listAfterFirstPush = heldValue(list$);
    list$.push(2);
    stop();
    expect(heldValue(list$)).toBe(listAfterFirstPush);
    expect(lengths).toEqual([0, 1, 2]);
  });
});

describe('a write after a value was handed out', () => {
  it('copies again after a read, and the value read stays as it was', () => {
    const list$ = pod([1]);
    list$.push(2);
    const read = list$.peek();
    list$.push(3);
    expect(heldValue(list$)).not.toBe(read);
    expect(read).toEqual([1, 2]);
  });

  it('copies again when a reaction of the push was handed the list', () => {
    const list$ = pod([1]);
    const seen: number[][] = [];
    const [stop] = satellite(() => {
      seen.push(list$.get());
    });
    list$.push(2);
    list$.push(3);
    stop();
    expect(seen).toEqual([[1], [1, 2], [1, 2, 3]]);
    expect(new Set(seen).size).toBe(3);
  });
});
