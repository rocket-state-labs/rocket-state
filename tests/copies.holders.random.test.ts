import { inspect, isDeepStrictEqual } from 'node:util';
import { afterEach, describe, expect, it } from 'vitest';
import { launchPods, pod, restorePods, satellite } from '../src';
import { POD_NODE } from '../src/handle';
import { setInstrumentationListener } from '../src/instrumentation';
import { startStateRecord } from '../src/stateRecord';
import { readAsOf, stateRecord } from '../src/tracking';

/**
 * A copy the engine made stays its own, and later writes change it in place, until a
 * value is handed out. Random sequences of writes, reads, listeners, satellites,
 * computed pods, resets and records of the state check, after every step, that:
 *  - every object anybody was given (a read, a listener's two values, an updater's or a
 *    comparator's argument, the items of `.remove()`, a computed pod's value, a DevTools
 *    report, a value the app wrote in, the values pods were created with) is as it was;
 *  - a record of the state still answers with the state of the moment it was started;
 *  - what the pods hold does not depend on whether anybody read in between: each
 *    sequence runs twice, the second time with every root read after every step, and
 *    the two runs must see the same values at every step. (A named field on a list is
 *    what a copy leaves out: written here too, and the one way a read could show.)
 *
 * Written from a review's model, which compared two trees of the source; this one
 * compares a sequence with itself, with and without reads.
 * `HOLDERS_SEEDS=first:count` and `HOLDERS_STEPS` run more.
 */

// (The model reaches into pods of any shape, through names a pod's type does not know)
type AnyPod = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const [FIRST_SEED, SEED_COUNT] = (process.env.HOLDERS_SEEDS ?? '1:150').split(':').map(Number);
const STEPS = Number(process.env.HOLDERS_STEPS ?? 120);

/** A small deterministic generator: a number from 0 up to, not including, 1. */
function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** What a pod holds, read without handing it out (a read would let go of the copies). */
function heldValue(pod$: AnyPod): unknown {
  return pod$[POD_NODE].currentValue;
}

interface Witness {
  value: object;
  copy: unknown;
  what: string;
  step: number;
}

interface RunResult {
  trace: string[];
  pushesInPlace: number;
}

function runSeed(seed: number, readsAfterEveryStep: boolean): RunResult {
  const random = createRandom(seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)];
  const trace: string[] = [];
  const objectNumbers = new WeakMap<object, number>();
  let nextObjectNumber = 1;
  const witnesses: Witness[] = [];
  let step = 0;
  let pushesInPlace = 0;

  /** Objects are numbered by first sight, so two runs can say "the same object" alike. */
  const numberOf = (value: unknown): string => {
    if (typeof value !== 'object' || value === null) {
      return '';
    }
    let objectNumber = objectNumbers.get(value);
    if (objectNumber === undefined) {
      objectNumber = nextObjectNumber;
      nextObjectNumber += 1;
      objectNumbers.set(value, objectNumber);
    }
    return `#${objectNumber}`;
  };
  const show = (value: unknown) => inspect(value, { depth: 30, breakLength: Infinity });
  /** Something somebody was given: kept with a copy of what it was then. */
  const see = (what: string, value: unknown): unknown => {
    trace.push(`${what} ${numberOf(value)} ${show(value)}`);
    if (typeof value === 'object' && value !== null) {
      witnesses.push({ value, copy: structuredClone(value), what, step });
    }
    return value;
  };

  let label = 0;
  const freshValue = (): unknown => {
    const kind = Math.floor(random() * 4);
    label += 1;
    if (kind === 0) return { id: label, label: `l${label}` };
    if (kind === 1) return [label, label + 1];
    if (kind === 2) return { items: [label] };
    return label;
  };
  const valueWrittenIn = (): unknown => see('written-in', freshValue());

  const roots: AnyPod[] = [
    pod(
      see('initial-A', {
        a: { items: [1, 2], label: 'x' },
        list: [
          { id: 1, label: 'a' },
          { id: 2, label: 'b' },
          { id: 3, label: 'c' },
        ],
        nums: [1, 2, 3],
        n: 0,
      }),
      { identify: 'A' },
    ),
    pod(see('initial-B', [10, 20])),
    pod(see('initial-C', { deep: { inner: { list: [{ id: 9, label: 'z' }] } } }), {
      shouldUpdate: (nextValue: unknown, previousValue: unknown) => {
        see('comparator-previous', previousValue);
        return nextValue !== previousValue;
      },
    }),
  ];

  /** A pod down from a root, through the keys of what each one holds now. */
  const randomPod = (): AnyPod => {
    let current = pick(roots);
    const depth = Math.floor(random() * 5);
    for (let level = 0; level < depth; level += 1) {
      const value = heldValue(current);
      if (Array.isArray(value)) {
        current = current[Math.floor(random() * (value.length + 1))];
      } else if (typeof value === 'object' && value !== null) {
        const keys = Object.keys(value);
        if (keys.length === 0) break;
        current = current[pick(keys)];
      } else {
        break;
      }
    }
    return current;
  };
  const randomList = (): AnyPod | undefined => {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const candidate = randomPod();
      if (Array.isArray(heldValue(candidate))) return candidate;
    }
    return undefined;
  };

  const stops: Array<() => void> = [];
  const computedPods: AnyPod[] = [];
  let record: ReturnType<typeof startStateRecord> | undefined;
  let valuesWhenRecordStarted: unknown[] = [];

  /** A value that was frozen and is written in place throws this: never a result to note. */
  const isWriteIntoFrozen = (error: unknown) =>
    /read.only|not extensible|Cannot add property|Cannot assign/.test((error as Error).message);
  const attempt = (name: string, work: () => void) => {
    try {
      work();
    } catch (error) {
      if (isWriteIntoFrozen(error)) throw error;
      trace.push(`${name} threw ${(error as Error).message}`);
    }
  };

  const operations: Array<() => void> = [
    // reads
    () => see('peek', randomPod().peek()),
    () => see('get', randomPod().get()),
    // writes
    () => attempt('set', () => randomPod().set(valueWrittenIn())),
    () => attempt('set-leaf', () => randomPod().set(Math.floor(random() * 100))),
    () =>
      attempt('set-updater', () =>
        randomPod().set((previousValue: unknown) => {
          see('updater-previous', previousValue);
          return Array.isArray(previousValue) ? [...previousValue, 99] : valueWrittenIn();
        }),
      ),
    () =>
      attempt('push', () => {
        const list$ = randomList();
        if (!list$) return;
        const items = Array.from({ length: 1 + Math.floor(random() * 3) }, valueWrittenIn);
        const listBefore = heldValue(list$);
        trace.push(`push-returned ${list$.push(...items)}`);
        if (heldValue(list$) === listBefore) pushesInPlace += 1;
      }),
    () =>
      attempt('push-many', () => {
        const list$ = randomList();
        if (!list$) return;
        for (let index = 0; index < 4; index += 1) {
          const listBefore = heldValue(list$);
          list$.push(index);
          if (heldValue(list$) === listBefore) pushesInPlace += 1;
        }
      }),
    () =>
      attempt('item-write', () => {
        const list$ = randomList();
        if (!list$) return;
        const length = (heldValue(list$) as unknown[]).length;
        list$[Math.floor(random() * (length + 2))].set(valueWrittenIn());
      }),
    () =>
      attempt('field-write', () => {
        const list$ = randomList();
        if (!list$) return;
        const length = (heldValue(list$) as unknown[]).length;
        if (length === 0) return;
        // (On an item that is itself a list, `label` is a field with a name on a list)
        list$[Math.floor(random() * length)].label.set(`w${step}`);
      }),
    () =>
      attempt('remove', () => {
        const list$ = randomList();
        if (!list$) return;
        const removed = list$.remove((item: unknown, index: number) => {
          see('remove-item', item);
          return index % 2 === 1;
        });
        see('removed', removed);
      }),
    () => attempt('reset', () => randomPod().reset()),
    () => attempt('restore-all', () => restorePods()),
    () => attempt('restore-only', () => restorePods({ only: [randomPod()] })),
    () => attempt('restore-except', () => restorePods({ except: [randomPod()] })),
    () => attempt('restore', () => randomPod().restore(valueWrittenIn())),
    () => see('snapshot', randomPod().snapshot()),
    // several writes in one launch
    () =>
      attempt('launch', () =>
        launchPods(() => {
          const count = 1 + Math.floor(random() * 5);
          for (let index = 0; index < count; index += 1) {
            pick(writeOperations)();
          }
        }),
      ),
    // listeners
    () => {
      const tag = `L${step}`;
      const [stop] = randomPod().onChange((value: unknown, previousValue: unknown) => {
        see(`${tag}-value`, value);
        see(`${tag}-previous`, previousValue);
      });
      stops.push(stop);
    },
    // satellites that read with `get`, `peek`, the length only, or not at all; some write
    () => {
      const reads = Array.from({ length: 1 + Math.floor(random() * 3) }, () => ({
        pod$: randomPod(),
        mode: pick(['get', 'peek', 'length', 'none'] as const),
      }));
      const writes = random() < 0.4;
      const tag = `S${step}`;
      let runs = 0;
      const [stop] = satellite(() => {
        runs += 1;
        for (const { pod$, mode } of reads) {
          if (mode === 'get') see(`${tag}-get`, pod$.get());
          else if (mode === 'peek') see(`${tag}-peek`, pod$.peek());
          else if (mode === 'length' && Array.isArray(heldValue(pod$))) {
            trace.push(`${tag}-length ${pod$.length.get()}`);
          }
        }
        const list$ = roots[1];
        if (writes && runs < 4 && Array.isArray(heldValue(list$))) {
          if ((heldValue(list$) as unknown[]).length < 40) list$.push(runs);
        }
      });
      stops.push(stop);
    },
    () => stops.splice(Math.floor(random() * stops.length), 1)[0]?.(),
    // computed pods, read lazily
    () => {
      const sources = [randomPod(), randomPod()];
      const kind = Math.floor(random() * 3);
      computedPods.push(
        pod(() => {
          if (kind === 0) return sources[0].get();
          if (kind === 1) return { first: sources[0].get(), second: sources[1].get() };
          const value = sources[0].get();
          return Array.isArray(value) ? value.slice(0, 2) : value;
        }),
      );
    },
    () => {
      if (computedPods.length === 0) return;
      attempt('computed-read', () => see('computed', pick(computedPods).get()));
    },
    () => {
      if (computedPods.length === 0) return;
      attempt('computed-field', () => see('computed-field', pick(computedPods).first.peek()));
    },
    // a record of the state, as hydration keeps one
    () => {
      record = startStateRecord();
      valuesWhenRecordStarted = roots.map((root$) => structuredClone(heldValue(root$)));
      trace.push('record-started');
    },
  ];
  const writeOperations = operations.slice(2, 16);

  let isReporting = false;
  const toggleReports = () => {
    isReporting = !isReporting;
    setInstrumentationListener(
      isReporting
        ? (_source, identify, _cause, value) => {
            see(`devtools-${typeof identify === 'string' ? identify : 'hook'}`, value);
          }
        : undefined,
    );
  };

  try {
    for (step = 0; step < STEPS; step += 1) {
      const roll = random();
      let operation = pick(operations);
      if (roll < 0.55) operation = pick(writeOperations);
      else if (roll < 0.6) operation = toggleReports;
      trace.push(`--- step ${step}`);
      try {
        operation();
      } catch (error) {
        if (isWriteIntoFrozen(error)) {
          throw new Error(`seed ${seed} step ${step}: ${(error as Error).message}`);
        }
        trace.push(`operation threw ${(error as Error).message}`);
      }
      for (const witness of witnesses) {
        if (!isDeepStrictEqual(witness.value, witness.copy)) {
          throw new Error(
            `seed ${seed} step ${step}: ${witness.what} (given at step ${witness.step}) ` +
              `changed:\nwas ${show(witness.copy)}\nnow ${show(witness.value)}`,
          );
        }
      }
      if (record !== undefined && stateRecord?.deref() === record) {
        const recordThen = record;
        roots.forEach((root$, index) => {
          const valueThen = readAsOf(recordThen, () => root$.peek());
          if (!isDeepStrictEqual(valueThen, valuesWhenRecordStarted[index])) {
            throw new Error(
              `seed ${seed} step ${step}: the record of root ${index} reads\n` +
                `${show(valueThen)}\nbut was started at\n${show(valuesWhenRecordStarted[index])}`,
            );
          }
        });
      }
      trace.push(`state ${roots.map((root$) => show(heldValue(root$))).join(' | ')}`);
      if (readsAfterEveryStep) {
        // (Not in the trace: a read that nobody sees, and that must change nothing)
        roots.forEach((root$) => root$.peek());
      }
    }
  } finally {
    stops.forEach((stop) => stop());
    setInstrumentationListener(undefined);
  }
  return { trace, pushesInPlace };
}

/** The first step at which two traces differ, with a few lines of each. */
function firstDifference(seed: number, withoutReads: string[], withReads: string[]): string {
  const index = withoutReads.findIndex((line, lineIndex) => line !== withReads[lineIndex]);
  const at = index === -1 ? Math.min(withoutReads.length, withReads.length) : index;
  return (
    `seed ${seed}: the run with reads differs at line ${at}\n` +
    `without reads: ${withoutReads.slice(Math.max(0, at - 3), at + 1).join('\n')}\n` +
    `with reads:    ${withReads.slice(Math.max(0, at - 3), at + 1).join('\n')}`
  );
}

describe('copies the engine changes in place, against random holders', () => {
  afterEach(() => {
    restorePods();
  });

  it(`never change what anybody was given, and no read decides what pods hold (seeds ${FIRST_SEED} to ${FIRST_SEED + SEED_COUNT - 1})`, () => {
    let pushesInPlace = 0;
    for (let seed = FIRST_SEED; seed < FIRST_SEED + SEED_COUNT; seed += 1) {
      const withoutReads = runSeed(seed, false);
      restorePods();
      const withReads = runSeed(seed, true);
      restorePods();
      pushesInPlace += withoutReads.pushesInPlace;
      if (withoutReads.trace.join('\n') !== withReads.trace.join('\n')) {
        throw new Error(firstDifference(seed, withoutReads.trace, withReads.trace));
      }
    }
    // (And the sequences did reach the path they are about: a push into the list as it is)
    expect(pushesInPlace).toBeGreaterThan(0);
  }, 600_000);
});
