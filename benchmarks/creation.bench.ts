/**
 * Creation cost: `pod()` (Rocket State) vs `observable()` (Legend-State 2.x and v3).
 *
 * Input data is rebuilt in `beforeEach` (outside the measured window) so every
 * iteration hands each library brand-new objects: no library can profit from
 * having seen the same object before.
 */
import { observable as observableV2 } from '@legendapp/state';
import { observable as observableV3 } from '@legendapp/state-v3';
import { test } from 'vitest';
import {
  assertEqual,
  compareLibraries,
  consume as sharedConsume,
  FAST_RUN,
  SLOW_RUN,
} from './shared/bench';
import {
  buildDeepRecords,
  buildNestedRecords,
  type DeepRecord,
  type NestedRecord,
} from './shared/data';
import { rocketCore } from './shared/rocket';

// Local bindings: hot loops must not go through module export getters (see shared/rocket.ts)
const { pod } = rocketCore;
const consume = sharedConsume;

const POD_COUNT = 10_000;
const DEEP_COUNT = 1_000;

test('create 10,000 primitive pods / observables', async ({ bench }) => {
  const created: Array<{ get(): number }> = new Array(POD_COUNT);
  const createWith = (factory: (value: number) => { get(): number }) => () => {
    for (let index = 0; index < POD_COUNT; index += 1) {
      created[index] = factory(index);
    }
    consume(created[POD_COUNT - 1]);
  };
  const cases = [
    { name: 'rocket-state', fn: createWith((value) => pod(value)) },
    { name: 'legend-state', fn: createWith((value) => observableV2(value)) },
    { name: 'legend-state-v3', fn: createWith((value) => observableV3(value)) },
  ];
  for (const libraryCase of cases) {
    libraryCase.fn();
    assertEqual(created[POD_COUNT - 1].get(), POD_COUNT - 1, `${libraryCase.name} created pods`);
  }
  await compareLibraries(bench, cases, SLOW_RUN, 0);
});

test('create 10,000 nested-object pods / observables', async ({ bench }) => {
  let records: NestedRecord[] = buildNestedRecords(POD_COUNT);
  const created: unknown[] = new Array(POD_COUNT);
  const freshRecords = {
    beforeEach() {
      records = buildNestedRecords(POD_COUNT);
    },
  };
  const createWith = (factory: (record: NestedRecord) => unknown) => () => {
    for (let index = 0; index < POD_COUNT; index += 1) {
      created[index] = factory(records[index]);
    }
    consume(created[POD_COUNT - 1]);
  };
  const cases = [
    { name: 'rocket-state', options: freshRecords, fn: createWith((record) => pod(record)) },
    {
      name: 'legend-state',
      options: freshRecords,
      fn: createWith((record) => observableV2(record)),
    },
    {
      name: 'legend-state-v3',
      options: freshRecords,
      fn: createWith((record) => observableV3(record)),
    },
  ];
  for (const libraryCase of cases) {
    libraryCase.fn();
    const last = created[POD_COUNT - 1] as { user: { name: { get(): string } } };
    assertEqual(last.user.name.get(), `user ${POD_COUNT - 1}`, `${libraryCase.name} nested pods`);
  }
  await compareLibraries(bench, cases, SLOW_RUN, 1);
});

test('create 1,000 pods / observables and read a depth-5 child of each (lazy child creation)', async ({
  bench,
}) => {
  let records: DeepRecord[] = buildDeepRecords(DEEP_COUNT);
  const freshRecords = {
    beforeEach() {
      records = buildDeepRecords(DEEP_COUNT);
    },
  };
  let lastSum = 0;
  const cases = [
    {
      name: 'rocket-state',
      options: freshRecords,
      fn() {
        let sum = 0;
        for (let index = 0; index < DEEP_COUNT; index += 1) {
          sum += pod(records[index]).a.b.c.d.e.get();
        }
        lastSum = sum;
        consume(sum);
      },
    },
    {
      name: 'legend-state',
      options: freshRecords,
      fn() {
        let sum = 0;
        for (let index = 0; index < DEEP_COUNT; index += 1) {
          sum += observableV2(records[index]).a.b.c.d.e.get();
        }
        lastSum = sum;
        consume(sum);
      },
    },
    {
      name: 'legend-state-v3',
      options: freshRecords,
      fn() {
        let sum = 0;
        for (let index = 0; index < DEEP_COUNT; index += 1) {
          sum += observableV3(records[index]).a.b.c.d.e.get();
        }
        lastSum = sum;
        consume(sum);
      },
    },
  ];
  const expectedSum = (DEEP_COUNT * (DEEP_COUNT - 1)) / 2;
  for (const libraryCase of cases) {
    libraryCase.fn();
    assertEqual(lastSum, expectedSum, `${libraryCase.name} deep reads`);
  }
  await compareLibraries(bench, cases, FAST_RUN, 2);
});
