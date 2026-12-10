import { describe, it, expect, afterEach } from 'vitest';
import { origin, pod, restorePods } from '../src';
import { enableMapsAndSets } from '../src/collections';

enableMapsAndSets();

describe('the pod of a Set (enableMapsAndSets)', () => {
  afterEach(() => {
    restorePods();
  });

  it('reads size, has, the iterators and forEach as a Set does', () => {
    const tags = new Set(['red', 'blue']);
    const tags$ = pod(tags);
    const visited: string[] = [];

    tags$.forEach((item, sameItem) => {
      visited.push(`${item}=${sameItem}`);
    });

    expect(tags$.get()).toBe(tags);
    expect(tags$.size).toBe(2);
    expect(tags$.has('red')).toBe(true);
    expect(tags$.has('green')).toBe(false);
    expect([...tags$]).toEqual(['red', 'blue']);
    expect([...tags$.keys()]).toEqual(['red', 'blue']);
    expect([...tags$.values()]).toEqual(['red', 'blue']);
    expect([...tags$.entries()]).toEqual([
      ['red', 'red'],
      ['blue', 'blue'],
    ]);
    expect(visited).toEqual(['red=red', 'blue=blue']);
  });

  it('add(item) adds, returns the pod, and can be chained', () => {
    const tags$ = pod(new Set<string>());

    const returned = tags$.add('red').add('blue');

    expect(returned).toBe(tags$);
    expect([...tags$.get()]).toEqual(['red', 'blue']);
  });

  it('delete(item) takes it out and says whether it was there', () => {
    const tags$ = pod(new Set(['red', 'blue']));

    expect(tags$.delete('red')).toBe(true);
    expect(tags$.delete('red')).toBe(false);
    expect([...tags$.get()]).toEqual(['blue']);
  });

  it('clear() empties the Set', () => {
    const tags$ = pod(new Set(['red']));

    tags$.clear();

    expect(tags$.size).toBe(0);
  });

  it('never changes the Set the app gave, nor one it handed out', () => {
    const tags = new Set(['red']);
    const tags$ = pod(tags);

    tags$.add('blue');
    const handedOut = tags$.get();
    tags$.add('green');
    tags$.delete('red');

    expect([...tags]).toEqual(['red']);
    expect([...handedOut]).toEqual(['red', 'blue']);
    expect([...tags$.get()]).toEqual(['blue', 'green']);
  });

  it('tells items apart as a Set does', () => {
    const ada = { id: 'ada' };
    const items$ = pod(new Set<unknown>([1, ada, Number.NaN]));

    expect(items$.has('1')).toBe(false);
    expect(items$.has(1)).toBe(true);
    expect(items$.has(ada)).toBe(true);
    expect(items$.has({ id: 'ada' })).toBe(false);
    expect(items$.has(Number.NaN)).toBe(true);
  });

  it('has no pod per member: get() is the Set', () => {
    const tags = new Set(['red']);
    const tags$ = pod(tags);
    const readWithItem = (tags$ as unknown as { get(item: string): unknown }).get;

    expect(readWithItem.call(tags$, 'red')).toBe(tags);
  });

  it('refuses set(item, value): a Set is written with add and delete', () => {
    const tags$ = pod(new Set(['red']));
    const writeEntry = tags$.set as unknown as (item: string, value: boolean) => void;

    expect(() => writeEntry.call(tags$, 'blue', true)).toThrow(
      'Rocket State: a Set has no entries: use add(item) and delete(item)',
    );
  });

  it('is replaced whole with set(set), set(updater) and set(set, origin)', () => {
    const tags$ = pod(new Set(['red']));

    tags$.set(new Set(['blue']));
    tags$.set((tags) => new Set([...tags, 'green']));
    tags$.set(new Set(['black']), origin('Reset button'));

    expect([...tags$.get()]).toEqual(['black']);
  });

  it('a Set inside an object is written through its pod', () => {
    const shirt$ = pod({ sizes: new Set(['M']), name: 'Tee' });

    shirt$.sizes.add('L');
    shirt$.name.set('Shirt');

    expect(shirt$.get()).toEqual({ sizes: new Set(['M', 'L']), name: 'Shirt' });
  });

  it('add and delete take an origin as their last argument', () => {
    const tags$ = pod(new Set<string>());

    tags$.add('red', origin('Tag picker'));
    tags$.delete('red', origin('Tag picker'));
    tags$.clear(origin('Tag picker'));

    expect(tags$.size).toBe(0);
  });
});
