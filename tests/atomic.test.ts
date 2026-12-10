import { describe, it, expect, afterEach } from 'vitest';
import { pod, restorePods, type Pod } from '../src';

/** Reaches a key the types do not expose (atomic values have no typed child pods). */
function childOf(pod$: object, key: string): Pod<unknown> {
  return (pod$ as Record<string, Pod<unknown>>)[key];
}

class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
}

describe('atomic values (Date, Map, Set, class instances)', () => {
  afterEach(() => {
    restorePods();
  });

  it('refuses to write a key into a Map instead of turning it into a plain object', () => {
    const scores = new Map([['ada', 1]]);
    const state$ = pod({ scores });

    expect(() => childOf(state$.scores, 'ada').set(5)).toThrow(
      'Rocket State: atomic values have no child pods',
    );

    expect(state$.scores.get()).toBe(scores);
    expect(state$.get().scores.get('ada')).toBe(1);
  });

  it('refuses to write a key into a Date', () => {
    const launchDate = new Date(0);
    const launchDate$ = pod(launchDate);

    expect(() => childOf(launchDate$, 'getTime').set(7)).toThrow(
      'Rocket State: atomic values have no child pods',
    );

    expect(launchDate$.get()).toBe(launchDate);
  });

  it('refuses to write a key into a Set', () => {
    const tags = new Set(['a']);
    const tags$ = pod(tags);

    expect(() => childOf(tags$, 'size').set(3)).toThrow(
      'Rocket State: atomic values have no child pods',
    );

    expect(tags$.get()).toBe(tags);
  });

  it('refuses to write a field of a class instance through a child pod', () => {
    const origin = new Point(1, 2);
    const state$ = pod({ origin });

    expect(() => state$.origin.x.set(9)).toThrow('Rocket State: atomic values have no child pods');

    expect(state$.origin.get()).toBe(origin);
    expect(origin.x).toBe(1);
  });

  it('leaves the child pod reading undefined after a refused write', () => {
    const state$ = pod({ origin: new Point(1, 2) });

    expect(() => state$.origin.x.set(9)).toThrow();

    expect(state$.origin.x.peek()).toBeUndefined();
  });

  it('stores nothing when the atomic value is several levels above the write', () => {
    const state$ = pod({ origin: new Point(1, 2) });
    const x$ = childOf(state$.origin, 'x');

    expect(() => childOf(x$, 'label').set('left')).toThrow(
      'Rocket State: atomic values have no child pods',
    );

    expect(childOf(x$, 'label').peek()).toBeUndefined();
    expect(x$.peek()).toBeUndefined();
  });

  it('does not wake a reader of the child pod when the write is refused', () => {
    const state$ = pod({ origin: new Point(1, 2) });
    const observedValues: unknown[] = [];
    state$.origin.x.onChange((value) => {
      observedValues.push(value);
    });

    expect(() => state$.origin.x.set(9)).toThrow();

    expect(observedValues).toEqual([]);
  });

  it('keeps notifications working after a refused write', () => {
    const state$ = pod({ scores: new Map([['ada', 1]]), round: 1 });
    const observedRounds: number[] = [];
    state$.round.onChange((round) => {
      observedRounds.push(round);
    });

    expect(() => childOf(state$.scores, 'ada').set(5)).toThrow();
    state$.round.set(2);

    expect(observedRounds).toEqual([2]);
  });

  it('still lets a key be written into an empty slot, which becomes an object', () => {
    const state$ = pod<{ profile: { name: string } | null }>({ profile: null });

    state$.profile.name.set('Ada');

    expect(state$.get()).toEqual({ profile: { name: 'Ada' } });
  });

  it('replaces an atomic value as a whole with .set()', () => {
    const state$ = pod({ scores: new Map([['ada', 1]]) });

    state$.scores.set((previousScores) => new Map(previousScores).set('ada', 5));

    expect(state$.scores.get().get('ada')).toBe(5);
  });
});
