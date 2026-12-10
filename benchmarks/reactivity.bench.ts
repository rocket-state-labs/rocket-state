/**
 * Reactivity: auto-tracking effects (`satellite()` vs Legend `observe()`), batched
 * updates (`launchPods()` vs `batch()`), computed graphs (`pod(() => ...)` vs Legend
 * `computed()` in 2.x and `observable(() => ...)` in v3, each library's documented
 * way to declare a computed), and effect creation / disposal.
 *
 * Effects are created in `beforeAll` and disposed in `afterAll`, i.e. once per
 * measuring phase and outside the measured window, so one library's subscriptions
 * can never slow down the next library's run. Before measuring, every case is run
 * once and the number of effect runs is checked, so a library cannot "win" by
 * skipping work.
 */
import {
  batch as batchV2,
  computed as computedV2,
  observable as observableV2,
  observe as observeV2,
} from '@legendapp/state';
import {
  batch as batchV3,
  observable as observableV3,
  observe as observeV3,
} from '@legendapp/state-v3';
import { test } from 'vitest';
import {
  assertEqual,
  compareLibraries,
  consume as sharedConsume,
  FAST_RUN,
  SLOW_RUN,
} from './shared/bench';
import { rocketCore } from './shared/rocket';

// Local bindings: hot loops must not go through module export getters (see shared/rocket.ts)
const { launchPods, pod, satellite } = rocketCore;
const consume = sharedConsume;

const LISTENERS = 1_000;
const BATCHED_PODS = 10;
const CHAIN_LENGTH = 10;

interface Source {
  get(): number;
  set(value: number): void;
}

/** One library's primitives, so every case below is written once for all three. */
interface Library {
  name: string;
  source(initial: number): Source;
  effect(run: () => void): () => void;
  batch(run: () => void): void;
  computed(compute: () => number): { get(): number };
}

const LIBRARIES: Library[] = [
  {
    name: 'rocket-state',
    source: (initial) => pod(initial),
    effect: (run) => satellite(run)[0],
    batch: (run) => launchPods(run),
    computed: (compute) => pod(compute),
  },
  {
    name: 'legend-state',
    source: (initial) => observableV2(initial),
    effect: (run) => observeV2(run),
    batch: (run) => batchV2(run),
    computed: (compute) => computedV2(compute),
  },
  {
    name: 'legend-state-v3',
    source: (initial) => observableV3(initial),
    effect: (run) => observeV3(run),
    batch: (run) => batchV3(run),
    computed: (compute) => observableV3(compute),
  },
];

interface ReactiveCase {
  /** Builds the graph and its effects; returns the measured update and a disposer. */
  setup(library: Library): { update: () => void; dispose: () => void };
  /** How many effect runs one `update()` must cause. */
  expectedRunsPerUpdate: number;
}

let effectRuns = 0;

/**
 * Turns a `ReactiveCase` into one bench case per library, after checking once per
 * library that an update causes exactly the expected number of effect runs.
 */
function buildCases(reactiveCase: ReactiveCase) {
  return LIBRARIES.map((library) => {
    const verification = reactiveCase.setup(library);
    effectRuns = 0;
    verification.update();
    verification.update();
    verification.dispose();
    assertEqual(
      effectRuns,
      2 * reactiveCase.expectedRunsPerUpdate,
      `${library.name} effect runs per update`,
    );

    let active = { update: () => {}, dispose: () => {} };
    return {
      name: library.name,
      options: {
        beforeAll() {
          active = reactiveCase.setup(library);
        },
        afterAll() {
          active.dispose();
        },
      },
      fn() {
        active.update();
      },
    };
  });
}

function disposeAll(disposers: Array<() => void>): void {
  for (const dispose of disposers) {
    dispose();
  }
}

test('1,000 effects on one pod / observable react to a single update', async ({ bench }) => {
  const cases = buildCases({
    expectedRunsPerUpdate: LISTENERS,
    setup(library) {
      const source$ = library.source(0);
      const disposers: Array<() => void> = [];
      for (let index = 0; index < LISTENERS; index += 1) {
        disposers.push(
          library.effect(() => {
            consume(source$.get());
            effectRuns += 1;
          }),
        );
      }
      effectRuns = 0;
      let counter = 0;
      return {
        update() {
          counter += 1;
          source$.set(counter);
        },
        dispose: () => disposeAll(disposers),
      };
    },
  });
  await compareLibraries(bench, cases, FAST_RUN, 0);
});

test('1,000 effects each reading 10 pods / observables react to one batched update of all 10', async ({
  bench,
}) => {
  const cases = buildCases({
    // Batched: each effect runs once, not ten times
    expectedRunsPerUpdate: LISTENERS,
    setup(library) {
      const sources = Array.from({ length: BATCHED_PODS }, () => library.source(0));
      const disposers: Array<() => void> = [];
      for (let index = 0; index < LISTENERS; index += 1) {
        disposers.push(
          library.effect(() => {
            let sum = 0;
            for (const source$ of sources) {
              sum += source$.get();
            }
            consume(sum);
            effectRuns += 1;
          }),
        );
      }
      effectRuns = 0;
      let counter = 0;
      return {
        update() {
          counter += 1;
          library.batch(() => {
            for (const source$ of sources) {
              source$.set(counter);
            }
          });
        },
        dispose: () => disposeAll(disposers),
      };
    },
  });
  await compareLibraries(bench, cases, FAST_RUN, 1);
});

test('diamond: two computeds on one source, one effect reading both', async ({ bench }) => {
  const cases = buildCases({
    // Glitch-free: the effect runs once per source update in every library
    expectedRunsPerUpdate: 1,
    setup(library) {
      const source$ = library.source(0);
      const doubled$ = library.computed(() => source$.get() * 2);
      const incremented$ = library.computed(() => source$.get() + 1);
      const dispose = library.effect(() => {
        consume(doubled$.get() + incremented$.get());
        effectRuns += 1;
      });
      effectRuns = 0;
      let counter = 0;
      return {
        update() {
          counter += 1;
          source$.set(counter);
        },
        dispose,
      };
    },
  });
  await compareLibraries(bench, cases, FAST_RUN, 2);
});

test('chain of 10 computeds, one effect at the end', async ({ bench }) => {
  const cases = buildCases({
    expectedRunsPerUpdate: 1,
    setup(library) {
      const source$ = library.source(0);
      let last: { get(): number } = source$;
      for (let index = 0; index < CHAIN_LENGTH; index += 1) {
        const previous = last;
        last = library.computed(() => previous.get() + 1);
      }
      const end = last;
      const dispose = library.effect(() => {
        consume(end.get());
        effectRuns += 1;
      });
      effectRuns = 0;
      let counter = 0;
      return {
        update() {
          counter += 1;
          source$.set(counter);
        },
        dispose,
      };
    },
  });
  await compareLibraries(bench, cases, FAST_RUN, 3);
});

test('create and dispose 1,000 effects on one pod / observable', async ({ bench }) => {
  const cases = LIBRARIES.map((library) => {
    const source$ = library.source(1);
    const disposers: Array<() => void> = new Array(LISTENERS);
    const run = () => {
      effectRuns = 0;
      for (let index = 0; index < LISTENERS; index += 1) {
        disposers[index] = library.effect(() => {
          consume(source$.get());
          effectRuns += 1;
        });
      }
      disposeAll(disposers);
    };
    run();
    // Every effect runs once on creation
    assertEqual(effectRuns, LISTENERS, `${library.name} effects created`);
    // ... and none is left subscribed after disposal
    source$.set(2);
    assertEqual(effectRuns, LISTENERS, `${library.name} effects disposed`);
    return { name: library.name, fn: run };
  });
  await compareLibraries(bench, cases, SLOW_RUN, 4);
});
