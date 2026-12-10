import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { launchPods, pod, restorePods, type Pod } from '../src';
import { enableMapsAndSets } from '../src/collections/react';
import { Satellite } from '../src/react';
import { cleanup, render } from './helpers/reactHarness';

/**
 * The rows of a `Map` on a root that renders every update at once, as React 16.8 and 17
 * render one made outside their event handlers (the mock is that of
 * `react.each.legacyRoot.test.tsx`): the store of the bindings for those versions, and a
 * flush that has each component it tells render and commit in turn.
 */
const inCommit = { depth: 0 };
vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<
    typeof import('react') & { default?: typeof import('react') }
  >();
  const base = { ...actual.default, ...actual };
  const { flushSync: renderAtOnce } = await import('react-dom');
  const wrapped = new WeakMap<(action: unknown) => void, (action: unknown) => void>();
  const react = {
    ...base,
    // (A key the library reads must be on the mock: `use` is the real one on React 19,
    // `undefined` before, where Vitest would otherwise throw at the read)
    use: (base as { use?: unknown }).use,
    useSyncExternalStore: undefined,
    useReducer(reducer: never, initialState: never) {
      const [state, dispatch] = base.useReducer(reducer, initialState) as [
        unknown,
        (action: unknown) => void,
      ];
      let atOnce = wrapped.get(dispatch);
      if (atOnce === undefined) {
        atOnce = (action: unknown) => {
          if (inCommit.depth > 0) {
            dispatch(action);
          } else {
            renderAtOnce(() => dispatch(action));
          }
        };
        wrapped.set(dispatch, atOnce);
      }
      return [state, atOnce];
    },
    useLayoutEffect(effect: () => void | (() => void), inputs?: ReadonlyArray<unknown>) {
      base.useLayoutEffect(() => {
        inCommit.depth += 1;
        try {
          return effect();
        } finally {
          inCommit.depth -= 1;
        }
      }, inputs);
    },
  };
  return { ...react, default: react };
});

enableMapsAndSets();

/** Runs `work` in a timer, outside any event handler, and lets everything settle. */
async function inATimer(work: () => void): Promise<void> {
  const environment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  environment.IS_REACT_ACT_ENVIRONMENT = false;
  try {
    await new Promise<void>((resolve) =>
      setTimeout(() => {
        work();
        resolve();
      }, 0),
    );
    await new Promise<void>((resolve) => setTimeout(resolve, 20));
  } finally {
    environment.IS_REACT_ACT_ENVIRONMENT = true;
  }
}

/** The list shows `crew$` itself, or a computed pod that copies it. */
function mount(shows: 'the Map' | 'a computed copy' = 'the Map') {
  const crew$ = pod(
    new Map([
      ['a', { name: 'Ada' }],
      ['b', { name: 'Grace' }],
    ]),
  );
  const shown$ = shows === 'the Map' ? crew$ : pod(() => new Map(crew$.get()));
  const marker$ = pod('m1');
  const valuesSeen: unknown[] = [];
  const result = render(
    <ul>
      <Satellite.Each pod={shown$}>
        {(member$) => {
          valuesSeen.push(member$.peek());
          return (
            <li>
              {member$.name.get()} {marker$.get()}
            </li>
          );
        }}
      </Satellite.Each>
    </ul>,
  );
  valuesSeen.length = 0;
  return { crew$, marker$, valuesSeen, container: result.container };
}

describe('<Satellite.Each> over a Map on a root that renders every update at once (React 16.8 and 17)', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  for (const shows of ['the Map', 'a computed copy'] as const) {
    for (const order of ['the outside pod, then the Map', 'the Map, then the outside pod']) {
      for (const isOneLaunch of [true, false]) {
        it(`never asks a row whose key left to render: ${shows}, ${order}, ${isOneLaunch ? 'in one launch' : 'two writes'}`, async () => {
          const { crew$, marker$, valuesSeen, container } = mount(shows);
          const writes = () => {
            const writeMap = () => crew$.delete('a');
            const writeMarker = () => marker$.set('m2');
            if (order === 'the outside pod, then the Map') {
              writeMarker();
              writeMap();
            } else {
              writeMap();
              writeMarker();
            }
          };

          await inATimer(() => (isOneLaunch ? launchPods(writes) : writes()));

          expect(container.textContent).toBe('Grace m2');
          expect(valuesSeen.filter((value) => value === undefined)).toEqual([]);
        });
      }
    }
  }

  it('hands a pod that holds null over to a list’s rows, to a Map’s and back', async () => {
    const items$ = pod<Array<{ name: string }> | Map<string, { name: string }> | null>(null);
    const { container } = render(
      <ul>
        <Satellite.Each pod={items$ as unknown as Pod<Map<string, { name: string }> | null>}>
          {(item$) => <li>{item$.name.get()}</li>}
        </Satellite.Each>
      </ul>,
    );

    await inATimer(() => items$.set([{ name: 'first' }]));
    expect(container.textContent).toBe('first');
    await inATimer(() => items$.set(new Map([['a', { name: 'Ada' }]])));
    expect(container.textContent).toBe('Ada');
    await inATimer(() => items$.set(null));
    await inATimer(() => items$.set([{ name: 'second' }]));
    expect(container.textContent).toBe('second');
  });

  it('shows a value written in a timer, a key added and a new order', async () => {
    const { crew$, container } = mount();

    await inATimer(() => crew$.get('b').name.set('Grace Hopper'));
    await inATimer(() => crew$.set('c', { name: 'Hedy' }));
    await inATimer(() => crew$.set(new Map([...crew$.peek()].reverse())));

    expect(container.textContent).toBe('Hedy m1Grace Hopper m1Ada m1');
  });
});
