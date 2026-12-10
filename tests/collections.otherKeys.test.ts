import { afterEach, describe, expect, it } from 'vitest';
import { pod, restorePods, type Pod } from '../src';
import { enableMapsAndSets } from '../src/collections';

// The switch is global and is never switched off: this file has a module registry of its own
enableMapsAndSets();

/**
 * The pod of an entry whose key is neither a string nor a number (a symbol, an object, a
 * `BigInt`): the engine reads the names of a pod's children as positions once the pod
 * holds a list that resizes, and such a key must never be read as one.
 */
describe('the pod of an entry whose key is neither a string nor a number', () => {
  afterEach(() => {
    restorePods();
  });

  /** A pod that held a `Map` and comes to hold a list, as `Pod<unknown>` lets it. */
  function holdListsAfter(
    map: Map<unknown, string>,
    makeEntryPod: (map$: Pod<Map<unknown, string>>) => void,
  ) {
    const shelf$ = pod<unknown>(map);
    makeEntryPod(shelf$ as Pod<Map<unknown, string>>);
    const list$ = shelf$ as Pod<string[]>;
    list$.set(['rope', 'lamp']);
    return list$;
  }

  it('lets a pod that held a Map with a symbol key hold a list that grows', () => {
    const lantern = Symbol('lantern');
    const list$ = holdListsAfter(new Map([[lantern, 'lit']]), (map$) => map$.get(lantern));

    list$.set(['rope', 'lamp', 'map']);

    expect(list$.get()).toEqual(['rope', 'lamp', 'map']);
  });

  it('never asks an object key for its valueOf', () => {
    let asked = 0;
    const key = {
      valueOf() {
        asked += 1;
        return 1;
      },
    };
    const list$ = holdListsAfter(new Map([[key, 'kept']]), (map$) => map$.get(key));

    list$.set(['rope', 'lamp', 'map']);

    expect(asked).toBe(0);
  });

  it('never takes a BigInt key for the position it reads as', () => {
    const list$ = holdListsAfter(new Map([[1n, 'kept']]), (map$) => map$.get(1n));
    const second$ = list$[1];

    list$.set(['rope', 'lamp', 'map']);

    expect(list$[1]).toBe(second$);
    expect(second$.get()).toBe('lamp');
  });

  it('gives the same pod of a symbol key every time, which a whole new Map reaches', () => {
    const lantern = Symbol('lantern');
    const lights$ = pod(new Map([[lantern, 'lit']]));
    const lantern$ = lights$.get(lantern);

    lights$.set(new Map([[lantern, 'dark']]));

    expect(lights$.get(lantern)).toBe(lantern$);
    expect(lantern$.get()).toBe('dark');
  });

  it('writes, deletes and resets the entry of a symbol key through its pod', () => {
    const lantern = Symbol('lantern');
    const lights$ = pod(new Map([[lantern, 'lit']]));
    const lantern$ = lights$.get(lantern);

    lantern$.set('dark');
    expect(lights$.get().get(lantern)).toBe('dark');
    lights$.delete(lantern);
    expect(lantern$.get()).toBeUndefined();
    lantern$.reset();
    expect(lights$.get().get(lantern)).toBe('lit');
  });

  it('tells a symbol key that holds undefined from a key that was never asked about', () => {
    const lights$ = pod(new Map<unknown, string | undefined>([[undefined, 'unnamed']]));

    expect(lights$.get(undefined).get()).toBe('unnamed');
    expect(lights$.get(Symbol('other')).get()).toBeUndefined();
  });
});
