import React from 'react';
import { flushSync } from 'react-dom';
import { describe, expect, it, afterEach, vi } from 'vitest';
import { launchPods, pod, restorePods } from '../src';
import { Satellite } from '../src/react';
import { cleanup, render } from './helpers/reactHarness';

/**
 * React 16.8 and 17 render an update made outside one of their event handlers at
 * once, before the code that made it goes on (a "legacy root"), and they have no
 * `useSyncExternalStore`, so the bindings run their own store. A flush that tells
 * several components therefore has each of them render and commit in turn, in the
 * order the flush tells them. The React version matrix runs the suite on those
 * versions; this file makes the installed React behave the same way, so that a plain
 * `pnpm test` shows what they show: the built-in hook is hidden, and a state update
 * made outside a commit is rendered at once (`flushSync`), as a legacy root renders it.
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

type Row = { id: number; label: string };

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

function mount(isKeyed: boolean) {
  const rows$ = pod<Row[]>([
    { id: 1, label: 'one' },
    { id: 2, label: 'two' },
  ]);
  const marker$ = pod('m1');
  const itemsSeen: unknown[] = [];
  const result = render(
    <ul>
      <Satellite.Each pod={rows$} keyExtractor={isKeyed ? (row: Row) => row.id : undefined}>
        {(row$) => {
          itemsSeen.push(row$.peek());
          return (
            <li>
              {row$.label.get()} {marker$.get()}
            </li>
          );
        }}
      </Satellite.Each>
    </ul>,
  );
  itemsSeen.length = 0;
  return { rows$, marker$, itemsSeen, container: result.container };
}

describe('<Satellite.Each> on a root that renders every update at once (React 16.8 and 17)', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  // (The mock is what this file is about: checked once, so that a change to React or
  // to the harness that bypassed it would not leave the tests below proving nothing)
  it('renders a state update made outside a commit before the code that made it goes on', () => {
    let setCount: (count: number) => void = () => undefined;
    function Counter() {
      const [count, dispatch] = React.useReducer((_: number, next: number) => next, 0);
      setCount = dispatch;
      return <b>{count}</b>;
    }
    const { container } = render(<Counter />);
    const environment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    environment.IS_REACT_ACT_ENVIRONMENT = false;
    try {
      setCount(7);
      expect(container.textContent).toBe('7');
    } finally {
      environment.IS_REACT_ACT_ENVIRONMENT = true;
    }
    void flushSync;
  });

  for (const isKeyed of [false, true]) {
    for (const order of ['the outside pod, then the list', 'the list, then the outside pod']) {
      for (const isOneLaunch of [true, false]) {
        it(`never asks a row whose item left the list to render: ${isKeyed ? 'keyed' : 'not keyed'}, ${order}, ${isOneLaunch ? 'in one launch' : 'two writes'}`, async () => {
          const { rows$, marker$, itemsSeen, container } = mount(isKeyed);
          const writes = () => {
            const writeList = () => rows$.set([{ id: 3, label: 'three' }]);
            const writeMarker = () => marker$.set('m2');
            if (order === 'the outside pod, then the list') {
              writeMarker();
              writeList();
            } else {
              writeList();
              writeMarker();
            }
          };

          await inATimer(() => (isOneLaunch ? launchPods(writes) : writes()));

          expect(container.textContent).toBe('three m2');
          expect(itemsSeen.filter((item) => item === undefined)).toEqual([]);
        });
      }
    }
  }
  it('never asks a row whose plain value is past the end of a shorter list to render', async () => {
    const words$ = pod(['alpha', 'beta', 'gamma']);
    const marker$ = pod('m1');
    const valuesSeen: unknown[] = [];
    const { container } = render(
      <ul>
        <Satellite.Each pod={words$}>
          {(word$) => {
            valuesSeen.push(word$.peek());
            return (
              <li>
                {word$.get()} {marker$.get()}
              </li>
            );
          }}
        </Satellite.Each>
      </ul>,
    );
    valuesSeen.length = 0;

    await inATimer(() =>
      launchPods(() => {
        marker$.set('m2');
        words$.set(['alpha']);
      }),
    );

    expect(container.textContent).toBe('alpha m2');
    expect(valuesSeen.filter((value) => value === undefined)).toEqual([]);
  });

  it('never asks a row of a list inside an item that left to render', async () => {
    type Card = { id: number; tags: string[] };
    const cards$ = pod<Card[]>([
      { id: 1, tags: ['red'] },
      { id: 2, tags: ['blue'] },
    ]);
    const marker$ = pod('m1');
    const tagsSeen: unknown[] = [];
    const { container } = render(
      <ul>
        <Satellite.Each pod={cards$} keyExtractor={(card: Card) => card.id}>
          {(card$) => (
            <li>
              <Satellite.Each pod={card$.tags}>
                {(tag$) => {
                  tagsSeen.push(tag$.peek());
                  return (
                    <i>
                      {tag$.get()} {marker$.get()}
                    </i>
                  );
                }}
              </Satellite.Each>
            </li>
          )}
        </Satellite.Each>
      </ul>,
    );
    tagsSeen.length = 0;

    await inATimer(() =>
      launchPods(() => {
        marker$.set('m2');
        cards$.set([{ id: 3, tags: ['green'] }]);
      }),
    );

    expect(container.textContent).toBe('green m2');
    expect(tagsSeen.filter((tag) => tag === undefined)).toEqual([]);
  });
});

// The random model of the list, on such a root too: its variants written to in a timer
// are the ones such a root renders differently
await import('./react.each.random.test');
