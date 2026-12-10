import { describe, it, expect, afterEach, vi } from 'vitest';
import { launchPods, pod, restorePods, satellite } from '../src';
import { enableMapsAndSets } from '../src/collections';

// Seeded sequences are seconds of work, and several times that while every gate shares
// the processor (`pnpm gates`): a test's usual time limit is no measure of them
vi.setConfig({ testTimeout: 30_000 });

/**
 * Random writes to the pods of a Map and a Set, checked after every launch against a
 * plain model that knows nothing of the engine, with entry pods held across the writes
 * and readers of every kind: an entry, a field of an entry, `size`, `has(key)`, the
 * keys, the whole value. Each sequence comes from a seed, and every failed expectation
 * names its seed and step. (The model of plain values, objects and lists is
 * `random.model.test.ts`, which runs with the switch off: the switch is per test file.)
 */
enableMapsAndSets();

function createRandom(seed: number): (limit: number) => number {
  let state = seed;
  return (limit) => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) % limit;
  };
}

interface Crew {
  name: string;
  rank: number;
}

interface State {
  crew: Map<string, Crew>;
  tags: Set<string>;
  title: string;
}

const KEYS = ['ada', 'grace', 'linus', 'size', 'get'];
const NAMES = ['Ada', 'Grace', 'Linus', 'Hedy'];
const TAGS = ['red', 'blue', 'green'];

/** What one reader saw, and what the model says it reads now. */
interface Reader {
  label: string;
  runs: number;
  lastSeen: unknown;
  expected: (state: State) => unknown;
  /** Whether a change of the model from `before` to `after` must wake it. */
  wakesFor: (before: State, after: State) => boolean;
}

function copyState(state: State): State {
  return { crew: new Map(state.crew), tags: new Set(state.tags), title: state.title };
}

function crewChanged(before: State, after: State): boolean {
  if (before.crew === after.crew) {
    return false;
  }
  if (before.crew.size !== after.crew.size) {
    return true;
  }
  const keysBefore = [...before.crew.keys()];
  const keysAfter = [...after.crew.keys()];
  return keysBefore.some(
    (key, index) =>
      key !== keysAfter[index] || !Object.is(before.crew.get(key), after.crew.get(key)),
  );
}

describe('random writes to the pods of a Map and a Set, against a plain model', () => {
  afterEach(() => {
    restorePods();
  });

  function runSequence(seed: number, stepCount: number): Record<string, number> {
    const random = createRandom(seed);
    const actionCounts: Record<string, number> = {};
    const initialCrew = new Map<string, Crew>([
      ['ada', { name: 'Ada', rank: 1 }],
      ['grace', { name: 'Grace', rank: 2 }],
    ]);
    const initialTags = new Set(['red']);
    const initial: State = { crew: initialCrew, tags: initialTags, title: 'Mission' };
    const state$ = pod<State>({ crew: initialCrew, tags: initialTags, title: 'Mission' });
    let model = copyState(initial);
    // The model's crew is the engine's object for object: each write makes a new one
    model.crew = new Map(initialCrew);

    const randomKey = (): string => KEYS[random(KEYS.length)] as string;
    const newCrew = (): Crew => ({ name: NAMES[random(NAMES.length)] as string, rank: random(4) });

    // ---- readers of every kind, made at the start and as the sequence goes ---------
    const readers: Reader[] = [];
    const handedOut: Array<{ value: Map<string, Crew> | Set<string>; contents: unknown[] }> = [];
    function addReader(
      label: string,
      read: () => unknown,
      expected: Reader['expected'],
      wakesFor: Reader['wakesFor'],
    ): void {
      const reader: Reader = { label, runs: -1, lastSeen: undefined, expected, wakesFor };
      readers.push(reader);
      satellite(() => {
        reader.lastSeen = read();
        reader.runs += 1;
      });
    }
    function addRandomReader(): void {
      const key = randomKey();
      const tag = TAGS[random(TAGS.length)] as string;
      switch (random(7)) {
        case 0:
          addReader(
            `crew.get(${key})`,
            () => state$.crew.get(key).get(),
            (state) => state.crew.get(key),
            (before, after) => !Object.is(before.crew.get(key), after.crew.get(key)),
          );
          return;
        case 1:
          addReader(
            `crew.get(${key}).name`,
            () => state$.crew.get(key).name.get(),
            (state) => state.crew.get(key)?.name,
            (before, after) => before.crew.get(key)?.name !== after.crew.get(key)?.name,
          );
          return;
        case 2:
          addReader(
            'crew.size',
            () => state$.crew.size,
            (state) => state.crew.size,
            (before, after) => before.crew.size !== after.crew.size,
          );
          return;
        case 3:
          addReader(
            `crew.has(${key})`,
            () => state$.crew.has(key),
            (state) => state.crew.has(key),
            (before, after) => before.crew.has(key) !== after.crew.has(key),
          );
          return;
        case 4:
          addReader(
            'crew.keys()',
            () => [...state$.crew.keys()],
            (state) => [...state.crew.keys()],
            crewChanged,
          );
          return;
        case 5:
          addReader(
            `tags.has(${tag})`,
            () => state$.tags.has(tag),
            (state) => state.tags.has(tag),
            (before, after) => before.tags.has(tag) !== after.tags.has(tag),
          );
          return;
        default:
          addReader(
            'crew.get()',
            () => {
              const crew = state$.crew.get();
              handedOut.push({ value: crew, contents: [...crew] });
              return [...crew];
            },
            (state) => [...state.crew],
            crewChanged,
          );
      }
    }
    for (let index = 0; index < 6; index += 1) {
      addRandomReader();
    }

    // ---- entry pods held across the writes --------------------------------------
    const heldEntries = new Map<string, ReturnType<typeof state$.crew.get>>();
    const entryOf = (key: string): ReturnType<typeof state$.crew.get> => {
      const entry$ = state$.crew.get(key);
      const held = heldEntries.get(key);
      if (held !== undefined) {
        expect(entry$, `seed ${seed}: the pod of ${key} is the same pod`).toBe(held);
      }
      heldEntries.set(key, entry$);
      return entry$;
    };

    // ---- one write, made on both sides ------------------------------------------
    function writeOnce(): void {
      const key = randomKey();
      const action = random(12);
      const crewBefore = model.crew;
      const nextCrew = (): Map<string, Crew> =>
        model.crew === crewBefore ? new Map(crewBefore) : model.crew;
      const count = (name: string): void => {
        actionCounts[name] = (actionCounts[name] ?? 0) + 1;
      };
      switch (action) {
        case 0: {
          count('set(key, value)');
          const member = newCrew();
          state$.crew.set(key, member);
          model.crew = nextCrew();
          model.crew.set(key, member);
          return;
        }
        case 1: {
          count('entry.set(value)');
          const member = newCrew();
          entryOf(key).set(member);
          model.crew = nextCrew();
          model.crew.set(key, member);
          return;
        }
        case 2: {
          count('entry.name.set()');
          const name = NAMES[random(NAMES.length)] as string;
          entryOf(key).name.set(name);
          const current = model.crew.get(key);
          if (current?.name !== name) {
            model.crew = nextCrew();
            model.crew.set(key, { ...current, name } as Crew);
          }
          return;
        }
        case 3: {
          count('delete(key)');
          const wasThere = model.crew.has(key);
          expect(state$.crew.delete(key), `seed ${seed}: delete(${key})`).toBe(wasThere);
          if (wasThere) {
            model.crew = nextCrew();
            model.crew.delete(key);
          }
          return;
        }
        case 4: {
          count('entry.reset()');
          entryOf(key).reset();
          const initialMember = initialCrew.get(key);
          const isSame = initialCrew.has(key)
            ? model.crew.has(key) && Object.is(model.crew.get(key), initialMember)
            : !model.crew.has(key);
          if (!isSame) {
            model.crew = nextCrew();
            if (initialCrew.has(key)) {
              model.crew.set(key, initialMember as Crew);
            } else {
              model.crew.delete(key);
            }
          }
          return;
        }
        case 5: {
          count('set(new Map)');
          const kept = [...model.crew].filter(() => random(2) === 0);
          const replacement = new Map<string, Crew>(kept);
          if (random(2) === 0) {
            replacement.set(randomKey(), newCrew());
          }
          state$.crew.set(replacement);
          model.crew = new Map(replacement);
          return;
        }
        case 6:
          count('clear()');
          state$.crew.clear();
          if (model.crew.size > 0) {
            model.crew = new Map();
          }
          return;
        case 7: {
          count('tags.add / delete');
          const tag = TAGS[random(TAGS.length)] as string;
          if (random(2) === 0) {
            state$.tags.add(tag);
            if (!model.tags.has(tag)) {
              model.tags = new Set(model.tags).add(tag);
            }
          } else if (model.tags.has(tag)) {
            state$.tags.delete(tag);
            model.tags = new Set(model.tags);
            model.tags.delete(tag);
          } else {
            expect(state$.tags.delete(tag), `seed ${seed}: delete(${tag})`).toBe(false);
          }
          return;
        }
        case 8:
          count('title.set()');
          state$.title.set(`title ${random(3)}`);
          model.title = state$.title.peek();
          return;
        case 9:
          count('restorePods({ only: [entry] })');
          restorePods({ only: [entryOf(key)] });
          // (The same as entry.reset(), by the rule of `restorePods`)
          if (initialCrew.has(key)) {
            if (!model.crew.has(key) || !Object.is(model.crew.get(key), initialCrew.get(key))) {
              model.crew = nextCrew();
              model.crew.set(key, initialCrew.get(key) as Crew);
            }
          } else if (model.crew.has(key)) {
            model.crew = nextCrew();
            model.crew.delete(key);
          }
          return;
        case 10:
          count('a new reader');
          addRandomReader();
          return;
        default:
          count('entry.rank.set()');
          if (model.crew.has(key)) {
            const rank = random(4);
            entryOf(key).rank.set(rank);
            const current = model.crew.get(key) as Crew;
            if (current.rank !== rank) {
              model.crew = nextCrew();
              model.crew.set(key, { ...current, rank });
            }
          }
      }
    }

    for (let step = 0; step < stepCount; step += 1) {
      const before = copyState(model);
      before.crew = model.crew;
      before.tags = model.tags;
      const runsBefore = readers.map((reader) => reader.runs);
      const readerCount = readers.length;
      if (random(4) === 0) {
        launchPods(() => {
          writeOnce();
          writeOnce();
        });
      } else {
        writeOnce();
      }
      const where = `seed ${seed}, step ${step}`;

      // The pods hold what the model holds
      expect(
        [...state$.crew.peek()].map(([key, member]) => [key, { ...member }]),
        where,
      ).toEqual([...model.crew].map(([key, member]) => [key, { ...member }]));
      expect([...state$.tags.peek()], where).toEqual([...model.tags]);
      expect(state$.crew.size, where).toBe(model.crew.size);
      for (const [key, entry$] of heldEntries) {
        expect(entry$.peek(), `${where}: the held pod of ${key}`).toEqual(model.crew.get(key));
      }
      // Every reader saw what it reads now, and ran only if what it reads changed. (A
      // launch of two writes that change a value and put it back may wake one anyway:
      // readers follow versions. So a reader that ran is checked only for its value.)
      readers.forEach((reader, index) => {
        expect(reader.lastSeen, `${where}: ${reader.label}`).toEqual(reader.expected(model));
        if (index < readerCount && reader.wakesFor(before, model)) {
          expect(reader.runs, `${where}: ${reader.label} ran`).toBe(
            (runsBefore[index] as number) + 1,
          );
        } else if (index < readerCount && reader.runs !== runsBefore[index]) {
          expect(reader.runs, `${where}: ${reader.label} ran once at most`).toBe(
            (runsBefore[index] as number) + 1,
          );
        }
      });
      // Nothing anybody was handed was changed, and neither was the app's own Map
      for (const { value, contents } of handedOut) {
        expect([...value], `${where}: a Map handed out`).toEqual(contents);
      }
      expect([...initialCrew.keys()], where).toEqual(['ada', 'grace']);
      expect([...initialTags], where).toEqual(['red']);
    }
    // Back to the start: every held pod follows
    restorePods();
    for (const [key, entry$] of heldEntries) {
      expect(entry$.peek(), `seed ${seed}: after restorePods, ${key}`).toBe(initialCrew.get(key));
    }
    return actionCounts;
  }

  // (Three runs of a hundred seeds, not one of three hundred: every gate at once makes one
  // run several times as slow, and each run has the test's time limit to itself)
  it.each([
    [1, 100],
    [101, 200],
    [201, 300],
  ])(
    'keeps the pods, the held entry pods and every reader in step with the model: seeds %i to %i',
    (firstSeed, lastSeed) => {
      const totals: Record<string, number> = {};
      for (let seed = firstSeed; seed <= lastSeed; seed += 1) {
        const counts = runSequence(seed, 60);
        for (const [action, count] of Object.entries(counts)) {
          totals[action] = (totals[action] ?? 0) + count;
        }
      }
      // Every kind of write was made, many times
      expect(Object.keys(totals).length).toBe(12);
      for (const count of Object.values(totals)) {
        expect(count).toBeGreaterThan(150);
      }
    },
  );
});
