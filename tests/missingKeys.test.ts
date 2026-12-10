import { describe, it, expect, vi, afterEach } from 'vitest';
import { launchPods, pod, restorePods, satellite } from '../src';

describe('a key the value does not have', () => {
  afterEach(() => {
    restorePods();
  });

  it.each(['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__'])(
    'reads undefined for "%s" on an object, not what the prototype has',
    (key) => {
      const counts$ = pod<Record<string, number>>({});

      expect(counts$[key].get()).toBeUndefined();
      expect(counts$[key].peek()).toBeUndefined();
    },
  );

  it.each(['map', 'filter', 'constructor'])(
    'reads undefined for "%s" on a list, not the method of every array',
    (key) => {
      const list$ = pod<number[]>([1, 2]);

      expect((list$ as unknown as Record<string, { get(): unknown }>)[key].get()).toBeUndefined();
    },
  );

  it('counts the word "constructor" like any other word', () => {
    const counts$ = pod<Record<string, number>>({});

    for (const word of ['constructor', 'rocket', 'constructor']) {
      counts$[word].set((count) => (count ?? 0) + 1);
    }

    expect(counts$.get()).toEqual({ constructor: 2, rocket: 1 });
  });

  it('reads a key of that name once the value has it, a function included', () => {
    const callback = (): string => 'called';
    const state$ = pod<Record<string, unknown>>({});
    // (TypeScript gives `state$.toString` the type of every object's method)
    const named = (key: string) => state$[key];

    named('toString').set('own value');
    // (Through the parent: `.set(aFunction)` would call it as an updater)
    state$.set((state) => ({ ...state, constructor: callback }));

    expect(named('toString').get()).toBe('own value');
    expect(named('constructor').get()).toBe(callback);
  });

  it('still reads the length of a list', () => {
    const list$ = pod([1, 2, 3]);

    expect(list$.length.get()).toBe(3);
  });

  it('reads undefined below such a key after the parent is replaced', () => {
    const state$ = pod<Record<string, unknown>>({ valueOf: 1 });
    const valueOf$ = state$['valueOf' as string];

    state$.set({});

    expect(valueOf$.get()).toBeUndefined();
  });
});

describe('push() with nothing to add', () => {
  afterEach(() => {
    restorePods();
  });

  it('leaves the list as it is and wakes no reader', () => {
    const list$ = pod([1, 2]);
    const items = list$.peek();
    const reader = vi.fn(() => void list$.get());
    satellite(reader);

    const length = list$.push();
    list$.push(...[]);

    expect(length).toBe(2);
    expect(list$.peek()).toBe(items);
    expect(reader).toHaveBeenCalledTimes(1);
  });
});

describe('launchPods() when its work throws', () => {
  afterEach(() => {
    restorePods();
  });

  it('throws the error of the work, also when a satellite throws as the launch closes', () => {
    const count$ = pod(0);
    const [stop] = satellite(() => {
      if (count$.get() === 1) {
        throw new Error('from the satellite');
      }
    });

    expect(() =>
      launchPods(() => {
        count$.set(1);
        throw new Error('from the work');
      }),
    ).toThrow('from the work');

    stop();
  });

  it('still closes the launch, so a later write runs its reactions', () => {
    const count$ = pod(0);
    const seen: number[] = [];
    satellite(() => {
      seen.push(count$.get());
    });

    expect(() =>
      launchPods(() => {
        count$.set(1);
        throw new Error('from the work');
      }),
    ).toThrow('from the work');
    count$.set(2);

    expect(seen).toEqual([0, 1, 2]);
  });

  it('throws the error of a satellite when the work itself did not throw', () => {
    const count$ = pod(0);
    const [stop] = satellite(() => {
      if (count$.get() === 1) {
        throw new Error('from the satellite');
      }
    });

    expect(() => launchPods(() => count$.set(1))).toThrow('from the satellite');

    stop();
  });
});
