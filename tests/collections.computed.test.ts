import { describe, it, expect, expectTypeOf, afterEach } from 'vitest';
import { pod, restorePods, satellite, type ReadonlyPod } from '../src';
import { enableMapsAndSets } from '../src/collections';
import { getPodNode } from '../src/handle';

enableMapsAndSets();

interface Crew {
  name: string;
  active: boolean;
}

function countSubscribers(pod$: object): number {
  const subscribers = getPodNode(pod$).subscribers;
  if (subscribers === undefined) {
    return 0;
  }
  return subscribers instanceof Set ? subscribers.size : 1;
}

/** A pod of a crew, and a computed `Map` of its active members; `counts.active` says how often that was worked out. */
function createActiveCrew() {
  const crew$ = pod(
    new Map<string, Crew>([
      ['ada', { name: 'Ada', active: true }],
      ['grace', { name: 'Grace', active: true }],
      ['linus', { name: 'Linus', active: false }],
    ]),
  );
  const counts = { active: 0 };
  const active$ = pod(() => {
    counts.active += 1;
    const active = new Map<string, Crew>();
    for (const [key, member] of crew$.get()) {
      if (member.active) {
        active.set(key, member);
      }
    }
    return active;
  });
  return { crew$, active$, counts };
}

describe('a computed pod that holds a Map or a Set (enableMapsAndSets)', () => {
  afterEach(() => {
    restorePods();
  });

  describe('the pod of an entry', () => {
    it('get() is the Map, and get(key) a computed pod of the entry', () => {
      const { active$ } = createActiveCrew();

      expect([...active$.get().keys()]).toEqual(['ada', 'grace']);
      expect(active$.get('ada').get()).toEqual({ name: 'Ada', active: true });
      expect(active$.get('ada').name.get()).toBe('Ada');
      expect(active$.get('linus').get()).toBeUndefined();
    });

    it('gives the same pod every time, to any depth', () => {
      const { active$ } = createActiveCrew();

      expect(active$.get('ada')).toBe(active$.get('ada'));
      expect(active$.get('ada').name).toBe(active$.get('ada').name);
    });

    it('tells keys apart as a Map does', () => {
      const scores$ = pod(
        () =>
          new Map<unknown, string>([
            [1, 'number'],
            ['1', 'text'],
          ]),
      );

      expect(scores$.get(1).get()).toBe('number');
      expect(scores$.get('1').get()).toBe('text');
      expect(scores$.get(1)).not.toBe(scores$.get('1'));
    });

    it('wakes a reader of an entry only when that entry changes', () => {
      const { crew$, active$ } = createActiveCrew();
      const names: string[] = [];
      satellite(() => {
        names.push(String(active$.get('ada').name.get()));
      });

      crew$.get('grace').name.set('Grace Hopper');
      crew$.get('ada').name.set('Ada Lovelace');

      expect(names).toEqual(['Ada', 'Ada Lovelace']);
    });

    it('wakes nobody when the entry is worked out to the same value', () => {
      const { crew$, active$ } = createActiveCrew();
      let runs = 0;
      satellite(() => {
        active$.get('ada').get();
        runs += 1;
      });

      crew$.get('linus').name.set('Linus T.');

      expect(runs).toBe(1);
    });

    it('works the Map out to know it is one, and the entry only when it is read', () => {
      const { crew$, active$, counts } = createActiveCrew();
      const ada$ = active$.get('ada');
      expect(counts.active).toBe(1);

      crew$.get('ada').name.set('Ada Lovelace');

      expect(counts.active).toBe(1);
      expect(ada$.name.get()).toBe('Ada Lovelace');
      expect(counts.active).toBe(2);
    });

    it('listens to its sources only while something listens to it', () => {
      const { crew$, active$ } = createActiveCrew();
      const [stop] = satellite(() => {
        active$.get('ada').get();
      });
      expect(countSubscribers(crew$)).toBe(1);

      stop();

      expect(countSubscribers(crew$)).toBe(0);
    });

    it('is glitch-free: a reader of two entries runs once per write of both', () => {
      const { crew$, active$ } = createActiveCrew();
      const seen: string[] = [];
      satellite(() => {
        seen.push(`${active$.get('ada').name.get()}/${active$.get('grace').name.get()}`);
      });

      crew$.set(
        new Map([
          ['ada', { name: 'A', active: true }],
          ['grace', { name: 'G', active: true }],
        ]),
      );

      expect(seen).toEqual(['Ada/Grace', 'A/G']);
    });

    it('reads an entry of a Map that is to come, of a computed pod that holds nothing yet', () => {
      const loaded$ = pod<Map<string, number> | null>(null);
      const prices$ = pod(() => loaded$.get());

      const bolts$ = prices$.get('bolts');
      expect(bolts$.get()).toBeUndefined();
      loaded$.set(new Map([['bolts', 3]]));

      expect(bolts$.get()).toBe(3);
    });

    it('gives the error of its computed pod to whoever reads the entry, at the read', () => {
      const broken$ = pod((): Map<string, number> => {
        throw new Error('no crew');
      });

      const entry$ = broken$.get('ada');

      expect(() => entry$.get()).toThrow('no crew');
    });
  });

  describe('size, has and the iterators', () => {
    it('reads size, has, keys, values, entries, forEach and the iterator as a Map does', () => {
      const { active$ } = createActiveCrew();
      const visited: string[] = [];

      active$.forEach((member, key) => {
        visited.push(`${key}:${member.name}`);
      });

      expect(active$.size).toBe(2);
      expect(active$.has('ada')).toBe(true);
      expect(active$.has('linus')).toBe(false);
      expect([...active$.keys()]).toEqual(['ada', 'grace']);
      expect([...active$.values()].map((member) => member.name)).toEqual(['Ada', 'Grace']);
      expect([...active$.entries()].map(([key]) => key)).toEqual(['ada', 'grace']);
      expect([...active$].map(([key]) => key)).toEqual(['ada', 'grace']);
      expect(visited).toEqual(['ada:Ada', 'grace:Grace']);
    });

    it('wakes a reader of size only when the size changes', () => {
      const { crew$, active$ } = createActiveCrew();
      const sizes: number[] = [];
      satellite(() => {
        sizes.push(active$.size);
      });

      crew$.get('ada').name.set('Ada Lovelace');
      crew$.get('linus').active.set(true);

      expect(sizes).toEqual([2, 3]);
    });

    it('wakes a reader of has(key) only when the key arrives or leaves', () => {
      const { crew$, active$ } = createActiveCrew();
      const answers: boolean[] = [];
      satellite(() => {
        answers.push(active$.has('linus'));
      });

      crew$.get('ada').name.set('Ada Lovelace');
      crew$.get('linus').active.set(true);
      crew$.get('linus').name.set('Linus T.');

      expect(answers).toEqual([false, true]);
    });

    it('wakes a reader of an iterator at any change of the Map', () => {
      const { crew$, active$ } = createActiveCrew();
      let runs = 0;
      satellite(() => {
        [...active$.values()];
        runs += 1;
      });

      crew$.get('ada').name.set('Ada Lovelace');

      expect(runs).toBe(2);
    });

    it('reads a computed Set: has, size and the iterators, and get(item) is the Set', () => {
      const tags$ = pod(new Set(['red', 'blue']));
      const upper$ = pod(() => new Set([...tags$.get()].map((tag) => tag.toUpperCase())));
      const answers: boolean[] = [];
      satellite(() => {
        answers.push(upper$.has('GREEN'));
      });

      tags$.add('green');

      expect(answers).toEqual([false, true]);
      expect(upper$.size).toBe(3);
      expect([...upper$]).toEqual(['RED', 'BLUE', 'GREEN']);
      // (Not in the types: a Set has no pod per member, and its get(item) is its get())
      expect((upper$ as unknown as { get(item: string): unknown }).get('RED')).toBe(upper$.get());
    });
  });

  describe('nothing to write with', () => {
    it('has no set, add, delete or clear, at run time either', () => {
      const { active$ } = createActiveCrew();
      const members = active$ as unknown as Record<string, unknown>;
      const entry = active$.get('ada') as unknown as Record<string, unknown>;

      expect(members.set).toBeUndefined();
      expect(members.delete).toBeUndefined();
      expect(members.clear).toBeUndefined();
      expect(members.add).toBeUndefined();
      expect(entry.set).toBeUndefined();
      expect(() => {
        members.size = 3;
      }).toThrow('Rocket State: this pod is read-only');
    });

    it('reaches no entry by name: the keys of a Map are no fields', () => {
      const { active$ } = createActiveCrew();

      expect((active$ as unknown as Record<string, unknown>).ada).toBeUndefined();
    });

    it('types an entry as a read-only pod', () => {
      const { active$ } = createActiveCrew();

      expectTypeOf(active$.get('ada')).toEqualTypeOf<ReadonlyPod<Crew>>();
      expectTypeOf(active$).not.toHaveProperty('delete');
    });
  });

  describe('every other computed pod, with the switch on', () => {
    it('keeps a field of a computed object a computed pod of its own', () => {
      const cart$ = pod({ price: 10, quantity: 2 });
      const summary$ = pod(() => ({ size: cart$.quantity.get(), total: cart$.price.get() * 2 }));

      expect(summary$.size.get()).toBe(2);
      expect(summary$.total.get()).toBe(20);
      // (Not in the types: any other computed pod ignores an argument, as it always did)
      const readWithArgument = summary$ as unknown as { get(argument: unknown): unknown };
      expect(readWithArgument.get(undefined)).toEqual({ size: 2, total: 20 });
    });

    it('keeps the write methods of a computed object nothing, and push a field', () => {
      const list$ = pod(() => ({ push: 1 }));
      const handle = list$ as unknown as Record<string, unknown>;

      expect(handle.set).toBeUndefined();
      expect((handle.push as ReadonlyPod<number>).get()).toBe(1);
      expect((handle as Record<symbol, unknown>)[Symbol.iterator]).toBeUndefined();
    });

    it('lets a field of a computed object that fails meet its error at the read', () => {
      const broken$ = pod((): { total: number } => {
        throw new Error('no cart');
      });

      const total$ = broken$.total;

      expect(() => total$.get()).toThrow('no cart');
    });

    it('calling the switch again changes nothing', () => {
      const { active$ } = createActiveCrew();

      enableMapsAndSets();

      expect(active$.get('ada').name.get()).toBe('Ada');
      expect(active$.size).toBe(2);
    });
  });

  describe('an instance of a subclass of Map', () => {
    class Stock extends Map<string, number> {}

    it('is one value: get(key), size and the reads say so', () => {
      const stock$ = pod(() => new Stock([['bolts', 1]]));

      expect(stock$.get()).toBeInstanceOf(Stock);
      expect(() => stock$.get('bolts')).toThrow('an instance of a subclass of Map or Set');
      expect(() => stock$.size).toThrow('an instance of a subclass of Map or Set');
      expect(() => stock$.has('bolts')).toThrow('an instance of a subclass of Map or Set');
      expect((stock$ as unknown as Record<string, unknown>).bolts).toBeUndefined();
    });
  });
});
