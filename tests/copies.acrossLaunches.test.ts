import { afterEach, describe, expect, it } from 'vitest';
import { launchPods, pod, restorePods, satellite } from '../src';

/**
 * A copy the engine made stays its own until a value is handed out (`.get()`,
 * `.peek()`, a listener's arguments, ...), not only until its launch closes: writes
 * that follow one another with nobody reading in between change one copy. Everything
 * anybody was handed stays as it was.
 */
afterEach(() => {
  restorePods();
});

describe('writes in launches of their own, one after another', () => {
  it('never change a list that was read before them', () => {
    const list$ = pod([1, 2, 3]);
    list$[0].set(10);
    const read = list$.peek();
    list$[1].set(20);
    list$[2].set(30);
    expect(read).toEqual([10, 2, 3]);
    expect(list$.peek()).toEqual([10, 20, 30]);
  });

  it('never change the list they started from', () => {
    const start = [1, 2, 3];
    const list$ = pod(start);
    list$[0].set(10);
    list$[1].set(20);
    expect(start).toEqual([1, 2, 3]);
    expect(list$.peek()).toEqual([10, 20, 3]);
  });

  it('give a new list to whoever reads after each of them', () => {
    const list$ = pod([1, 2, 3]);
    const seen: number[][] = [];
    const [stop] = satellite(() => {
      seen.push(list$.get());
    });
    list$[0].set(10);
    list$[1].set(20);
    list$.push(4);
    list$.push(5);
    stop();
    expect(seen).toEqual([
      [1, 2, 3],
      [10, 2, 3],
      [10, 20, 3],
      [10, 20, 3, 4],
      [10, 20, 3, 4, 5],
    ]);
    expect(new Set(seen).size).toBe(5);
  });

  it('never change a value or a previous value handed to a listener', () => {
    const state$ = pod({ items: [1], name: 'a' });
    const calls: Array<[unknown, unknown]> = [];
    const [stop] = state$.onChange((value, previousValue) => {
      calls.push([value, previousValue]);
    });
    state$.items.push(2);
    state$.items.push(3);
    state$.name.set('b');
    stop();
    expect(calls).toEqual([
      [
        { items: [1, 2], name: 'a' },
        { items: [1], name: 'a' },
      ],
      [
        { items: [1, 2, 3], name: 'a' },
        { items: [1, 2], name: 'a' },
      ],
      [
        { items: [1, 2, 3], name: 'b' },
        { items: [1, 2, 3], name: 'a' },
      ],
    ]);
  });

  it('change the copy of every object on the way up, and only those', () => {
    const state$ = pod({ a: { items: [1] }, b: { items: [9] } });
    const before = state$.peek();
    state$.a.items.push(2);
    state$.a.items.push(3);
    state$.a.items[0].set(0);
    const after = state$.peek();
    expect(before).toEqual({ a: { items: [1] }, b: { items: [9] } });
    expect(after).toEqual({ a: { items: [0, 2, 3] }, b: { items: [9] } });
    expect(after.b).toBe(before.b);
    state$.a.items.push(4);
    expect(after).toEqual({ a: { items: [0, 2, 3] }, b: { items: [9] } });
  });
});

describe('push into a list nobody has been handed', () => {
  it('keeps the length pod and a position asked for before the list reached it in step', () => {
    const list$ = pod<number[]>([]);
    const third$ = list$[2];
    list$.push(1);
    list$.push(2);
    list$.push(3);
    expect(third$.peek()).toBe(3);
    expect(list$.length.peek()).toBe(3);
    expect(list$[2]).toBe(third$);
  });

  it('wakes a reader of a position when the list grows', () => {
    const list$ = pod<number[]>([]);
    let runs = 0;
    const [stop] = satellite(() => {
      list$[1].get();
      runs += 1;
    });
    list$.push(1);
    list$.push(2);
    stop();
    expect(runs).toBe(3);
  });

  it('keeps the pods of the items there were', () => {
    const list$ = pod([{ id: 1 }]);
    const first$ = list$[0];
    list$.push({ id: 2 });
    list$.push({ id: 3 });
    first$.id.set(10);
    list$.push({ id: 4 });
    expect(list$[0]).toBe(first$);
    expect(list$.peek().map((item) => item.id)).toEqual([10, 2, 3, 4]);
  });

  it('keeps an empty slot of the list an empty slot', () => {
    // eslint-disable-next-line no-sparse-arrays
    const list$ = pod<Array<number | undefined>>([1, , 3]);
    list$.push(4);
    list$.push(5);
    const items = list$.peek();
    expect(1 in items).toBe(false);
    expect(items.length).toBe(5);
  });

  it('copies once inside a launch, and is put back by a reset', () => {
    const list$ = pod([1]);
    launchPods(() => {
      list$.push(2);
      list$.push(3);
    });
    list$.push(4);
    expect(list$.peek()).toEqual([1, 2, 3, 4]);
    list$.reset();
    expect(list$.peek()).toEqual([1]);
    list$.push(2);
    expect(list$.peek()).toEqual([1, 2]);
  });
});
