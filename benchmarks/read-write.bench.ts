/**
 * Read and write throughput: `.get()`, `.peek()`, nested reads, `.set()` with and
 * without a listener, and array writes.
 *
 * Every case builds its pod / observable once per measuring phase (`beforeAll`) and
 * measures only the reads or writes. Written values always differ from the current
 * value (a running counter), so no library can skip a write as a no-op.
 */
import { observable as observableV2 } from '@legendapp/state';
import { observable as observableV3 } from '@legendapp/state-v3';
import { test } from 'vitest';
import {
  assertEqual,
  compareLibraries,
  consume as sharedConsume,
  FAST_RUN,
  HEAVY_CALL_RUN,
  SLOW_RUN,
} from './shared/bench';
import { buildNestedRecord, buildNumbers } from './shared/data';
import { rocketCore } from './shared/rocket';

// Local bindings: hot loops must not go through module export getters (see shared/rocket.ts)
const { pod } = rocketCore;
const consume = sharedConsume;

const READS = 1_000_000;
const WRITES = 100_000;
const ARRAY_LENGTH = 1_000;

interface Readable<Value> {
  get(): Value;
  peek(): Value;
}

interface Writable<Value> extends Readable<Value> {
  set(value: Value): void;
}

function readLoop(target: Readable<number>, method: 'get' | 'peek'): () => void {
  if (method === 'get') {
    return () => {
      let sum = 0;
      for (let index = 0; index < READS; index += 1) {
        sum += target.get();
      }
      consume(sum);
    };
  }
  return () => {
    let sum = 0;
    for (let index = 0; index < READS; index += 1) {
      sum += target.peek();
    }
    consume(sum);
  };
}

test('1,000,000 .get() on a primitive', async ({ bench }) => {
  const rocket$ = pod(1);
  const legend$ = observableV2(1);
  const legendV3$ = observableV3(1);
  await compareLibraries(
    bench,
    [
      { name: 'rocket-state', fn: readLoop(rocket$, 'get') },
      { name: 'legend-state', fn: readLoop(legend$, 'get') },
      { name: 'legend-state-v3', fn: readLoop(legendV3$, 'get') },
    ],
    FAST_RUN,
    0,
  );
});

test('1,000,000 .peek() on a primitive', async ({ bench }) => {
  const rocket$ = pod(1);
  const legend$ = observableV2(1);
  const legendV3$ = observableV3(1);
  await compareLibraries(
    bench,
    [
      { name: 'rocket-state', fn: readLoop(rocket$, 'peek') },
      { name: 'legend-state', fn: readLoop(legend$, 'peek') },
      { name: 'legend-state-v3', fn: readLoop(legendV3$, 'peek') },
    ],
    FAST_RUN,
    1,
  );
});

test('1,000,000 nested leaf reads (state$.user.profile.name.get())', async ({ bench }) => {
  const rocket$ = pod(buildNestedRecord(7));
  const legend$ = observableV2(buildNestedRecord(7));
  const legendV3$ = observableV3(buildNestedRecord(7));
  const nestedReads = (state$: { user: { profile: { name: Readable<string> } } }) => () => {
    let length = 0;
    for (let index = 0; index < READS; index += 1) {
      length += state$.user.profile.name.get().length;
    }
    consume(length);
  };
  await compareLibraries(
    bench,
    [
      { name: 'rocket-state', fn: nestedReads(rocket$) },
      { name: 'legend-state', fn: nestedReads(legend$) },
      { name: 'legend-state-v3', fn: nestedReads(legendV3$) },
    ],
    HEAVY_CALL_RUN,
    2,
  );
});

/** A `set()` loop on whatever leaf `target()` returns, writing a value that always changes. */
function writeLoop(target: () => Writable<number>): () => void {
  let counter = 0;
  return () => {
    const leaf = target();
    for (let index = 0; index < WRITES; index += 1) {
      counter += 1;
      leaf.set(counter);
    }
    consume(leaf.peek());
  };
}

test('100,000 .set() on a primitive (no listeners)', async ({ bench }) => {
  const rocket$ = pod(0);
  const legend$ = observableV2(0);
  const legendV3$ = observableV3(0);
  await compareLibraries(
    bench,
    [
      { name: 'rocket-state', fn: writeLoop(() => rocket$) },
      { name: 'legend-state', fn: writeLoop(() => legend$) },
      { name: 'legend-state-v3', fn: writeLoop(() => legendV3$) },
    ],
    FAST_RUN,
    3,
  );
});

test('100,000 .set() on a nested leaf (state$.user.profile.age)', async ({ bench }) => {
  const rocket$ = pod(buildNestedRecord(7));
  const legend$ = observableV2(buildNestedRecord(7));
  const legendV3$ = observableV3(buildNestedRecord(7));
  await compareLibraries(
    bench,
    [
      // The path is walked once per call; the 100,000 writes go to the leaf handle
      { name: 'rocket-state', fn: writeLoop(() => rocket$.user.profile.age) },
      { name: 'legend-state', fn: writeLoop(() => legend$.user.profile.age) },
      { name: 'legend-state-v3', fn: writeLoop(() => legendV3$.user.profile.age) },
    ],
    HEAVY_CALL_RUN,
    4,
  );
  assertEqual(rocket$.user.profile.age.peek() > 0, true, 'rocket-state nested writes');
  assertEqual(
    rocket$.peek().user.profile.age,
    rocket$.user.profile.age.peek(),
    'rocket-state root sees nested writes',
  );
});

test('100,000 .set() on a primitive with one onChange listener', async ({ bench }) => {
  let notifications = 0;
  const listener = () => {
    notifications += 1;
  };
  let disposeListener: () => void = () => {};
  const rocket$ = pod(0);
  const legend$ = observableV2(0);
  const legendV3$ = observableV3(0);
  const withListener = (subscribe: () => () => void) => ({
    beforeAll() {
      disposeListener = subscribe();
    },
    afterAll() {
      disposeListener();
    },
  });
  const cases = [
    {
      name: 'rocket-state',
      options: withListener(() => rocket$.onChange(listener)[0]),
      fn: writeLoop(() => rocket$),
    },
    {
      name: 'legend-state',
      options: withListener(() => legend$.onChange(listener)),
      fn: writeLoop(() => legend$),
    },
    {
      name: 'legend-state-v3',
      options: withListener(() => legendV3$.onChange(listener)),
      fn: writeLoop(() => legendV3$),
    },
  ];
  // Every write must reach the listener exactly once in every library
  for (const libraryCase of cases) {
    libraryCase.options.beforeAll();
    notifications = 0;
    libraryCase.fn();
    libraryCase.options.afterAll();
    assertEqual(notifications, WRITES, `${libraryCase.name} listener calls`);
  }
  await compareLibraries(bench, cases, FAST_RUN, 5);
  consume(notifications);
});

test('array: push 1,000 items one by one onto an empty array', async ({ bench }) => {
  const items = buildNumbers(ARRAY_LENGTH);
  let rocket$ = pod<number[]>([]);
  let legend$ = observableV2<number[]>([]);
  let legendV3$ = observableV3<number[]>([]);
  const cases = [
    {
      name: 'rocket-state',
      options: { beforeEach: () => void (rocket$ = pod<number[]>([])) },
      fn() {
        for (let index = 0; index < ARRAY_LENGTH; index += 1) {
          rocket$.push(items[index]);
        }
        consume(rocket$.peek());
      },
    },
    {
      name: 'legend-state',
      options: { beforeEach: () => void (legend$ = observableV2<number[]>([])) },
      fn() {
        for (let index = 0; index < ARRAY_LENGTH; index += 1) {
          legend$.push(items[index]);
        }
        consume(legend$.peek());
      },
    },
    {
      name: 'legend-state-v3',
      options: { beforeEach: () => void (legendV3$ = observableV3<number[]>([])) },
      fn() {
        for (let index = 0; index < ARRAY_LENGTH; index += 1) {
          legendV3$.push(items[index]);
        }
        consume(legendV3$.peek());
      },
    },
  ];
  for (const libraryCase of cases) {
    libraryCase.options.beforeEach();
    libraryCase.fn();
  }
  assertEqual(rocket$.peek().length, ARRAY_LENGTH, 'rocket-state push');
  assertEqual(legend$.peek().length, ARRAY_LENGTH, 'legend-state push');
  assertEqual(legendV3$.peek().length, ARRAY_LENGTH, 'legend-state-v3 push');
  await compareLibraries(bench, cases, SLOW_RUN, 6);
});

test('array: .set() every index of a 1,000-item array (array$[index].set)', async ({ bench }) => {
  const rocket$ = pod(buildNumbers(ARRAY_LENGTH));
  const legend$ = observableV2(buildNumbers(ARRAY_LENGTH));
  const legendV3$ = observableV3(buildNumbers(ARRAY_LENGTH));
  let counter = 0;
  const indexWrites = (array$: { [index: number]: Writable<number> }) => () => {
    counter += 1;
    for (let index = 0; index < ARRAY_LENGTH; index += 1) {
      array$[index].set(counter + index);
    }
    consume(array$[ARRAY_LENGTH - 1].peek());
  };
  const cases = [
    { name: 'rocket-state', fn: indexWrites(rocket$) },
    { name: 'legend-state', fn: indexWrites(legend$) },
    { name: 'legend-state-v3', fn: indexWrites(legendV3$) },
  ];
  for (const libraryCase of cases) {
    libraryCase.fn();
  }
  assertEqual(
    rocket$.peek()[ARRAY_LENGTH - 1],
    counter - 2 + ARRAY_LENGTH - 1,
    'rocket-state index writes',
  );
  assertEqual(
    legend$.peek()[ARRAY_LENGTH - 1],
    counter - 1 + ARRAY_LENGTH - 1,
    'legend-state index writes',
  );
  assertEqual(
    legendV3$.peek()[ARRAY_LENGTH - 1],
    counter + ARRAY_LENGTH - 1,
    'legend-state-v3 index writes',
  );
  await compareLibraries(bench, cases, SLOW_RUN, 7);
});
