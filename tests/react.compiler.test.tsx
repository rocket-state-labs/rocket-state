import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { pod, restorePods, type ReadonlyPod } from '../src';
import { reducerPod } from '../src/reducer';
import {
  Satellite,
  useAsyncPod,
  usePod,
  useReducerPod,
  usePodValue,
  useRefPod,
  useSatellite,
  useSyncedPod,
} from '../src/react';
import { act, cleanup, render } from './helpers/reactHarness';

/**
 * Components written the way an app writes them, so that the React Compiler accepts
 * every one. This file runs in the normal suite and again under `pnpm test:compiler`,
 * where each component is first rewritten by the compiler: the same behaviour is
 * expected both times. The one difference is spelled out in the last group.
 */
const isCompilerOn = process.env.ROCKET_REACT_COMPILER !== undefined;

/** A compiled component keeps its cached values in an array it indexes as `$[0]`, `$[1]`, ... */
function isCompiled(component: (props: never) => unknown): boolean {
  return /\$\[\d+\]/.test(component.toString());
}

const actEnvironment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };

/** A response arrives outside of any `act()`, as it does in an app, so React is told not to expect one. */
async function letResponsesArrive(): Promise<void> {
  actEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
  try {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
  } finally {
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
  }
  act(() => {});
}

interface Mission {
  id: number;
  title: string;
}

const flight$ = pod({ commander: { name: 'Ada' }, fuel: 100 });
const missions$ = pod<Mission[]>([
  { id: 1, title: 'Apollo' },
  { id: 2, title: 'Gemini' },
]);
const log$ = pod<string[]>([]);
const counter$ = reducerPod(
  (count: number, action: { type: 'add'; amount: number }) => count + action.amount,
  0,
);

function CommanderName() {
  const name = usePodValue(flight$.commander.name);
  return <b>{name}</b>;
}

function FuelAbove({ threshold }: { threshold: number }) {
  const isAbove = usePodValue(() => flight$.fuel.get() > threshold);
  return <i>{isAbove ? 'enough' : 'low'}</i>;
}

function Dashboard({ title }: { title: string }) {
  return (
    <section>
      <h1>{title}</h1>
      <p>
        <Satellite>{flight$.commander.name}</Satellite>
      </p>
      <p>
        <Satellite>{() => <em>{flight$.fuel.get()} %</em>}</Satellite>
      </p>
    </section>
  );
}

function MissionList() {
  return (
    <ul>
      <Satellite.Each pod={missions$} keyExtractor={(mission) => mission.id}>
        {(mission$) => (
          <li>
            <Satellite>{mission$.title}</Satellite>
          </li>
        )}
      </Satellite.Each>
    </ul>
  );
}

function RecycledMissionList() {
  return (
    <ul>
      <Satellite.Each pod={missions$}>
        {(mission$) => <li>{mission$.title.get()}</li>}
      </Satellite.Each>
    </ul>
  );
}

function Draft() {
  const draft$ = usePod({ text: 'empty' });
  return (
    <form>
      <button type="button" onClick={() => draft$.text.set('typed')}>
        Type
      </button>
      <output>
        <Satellite>{draft$.text}</Satellite>
      </output>
    </form>
  );
}

function ScoreOwner({ score }: { score: number }) {
  const score$ = useSyncedPod(score);
  return <ScoreLabel score$={score$} />;
}

function ScoreLabel({ score$ }: { score$: ReadonlyPod<number> }) {
  const score = usePodValue(score$);
  return <span>Score {score}</span>;
}

function FuelLogger({ unit }: { unit: string }) {
  useSatellite(() => {
    const fuel = flight$.fuel.get();
    log$.push(`${fuel} ${unit}`);
  });
  return null;
}

function LocalCounter({ step }: { step: number }) {
  const count$ = useReducerPod((count: number, action: { type: 'add' }) => {
    return action.type === 'add' ? count + step : count;
  }, 0);
  return (
    <button type="button" onClick={() => count$.dispatch((type) => ({ type: type.add }))}>
      <Satellite>{count$}</Satellite>
    </button>
  );
}

function SharedCounter() {
  const count = usePodValue(counter$);
  return <strong>{count}</strong>;
}

function Greeting({ name }: { name: string }) {
  const greeting$ = useAsyncPod(async (who: string) => `Hello, ${who}`, {
    initialArgs: [name],
  });
  const greeting = usePodValue(greeting$.data);
  const isLoading = usePodValue(greeting$.isLoading);
  return <p>{isLoading ? 'Loading' : greeting}</p>;
}

/** Counts taps in a ref pod, which no render reads, and logs each tap from the handler. */
function TapRecorder() {
  const taps$ = useRefPod(0);
  return (
    <button
      type="button"
      onClick={() => {
        taps$.set((taps) => taps + 1);
        log$.push(`tap ${taps$.peek()}`);
      }}
    >
      Tap
    </button>
  );
}

/** Reads a pod in the component body with `.get()`: this never subscribes, compiled or not. */
function UnsubscribedFuel({ caption }: { caption: string }) {
  return (
    <span>
      {caption} {flight$.fuel.get()}
    </span>
  );
}

describe('components compiled by the React Compiler', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  it.runIf(isCompilerOn)('really are compiled in the compiler run', () => {
    const components = [
      CommanderName,
      FuelAbove,
      Dashboard,
      MissionList,
      RecycledMissionList,
      Draft,
      ScoreOwner,
      ScoreLabel,
      FuelLogger,
      LocalCounter,
      SharedCounter,
      Greeting,
      UnsubscribedFuel,
      TapRecorder,
    ];

    const notCompiled = components.filter((component) => !isCompiled(component as never));

    expect(notCompiled.map((component) => component.name)).toEqual([]);
  });

  describe('usePodValue()', () => {
    it('re-renders the component when the pod it reads changes', () => {
      const { container } = render(<CommanderName />);

      act(() => flight$.commander.name.set('Grace'));

      expect(container.textContent).toBe('Grace');
    });

    it('runs an inline selector again when a prop it uses changes', () => {
      const { container, rerender } = render(<FuelAbove threshold={50} />);
      expect(container.textContent).toBe('enough');

      rerender(<FuelAbove threshold={150} />);

      expect(container.textContent).toBe('low');
    });

    it('keeps an inline selector subscribed to the pods it reads', () => {
      const { container } = render(<FuelAbove threshold={50} />);

      act(() => flight$.fuel.set(10));

      expect(container.textContent).toBe('low');
    });

    it('re-renders for a dispatch to a reducer pod', () => {
      const { container } = render(<SharedCounter />);

      act(() => counter$.dispatch((type) => ({ type: type.add, amount: 3 })));

      expect(container.textContent).toBe('3');
    });
  });

  describe('<Satellite>', () => {
    it('updates a pod child although the element around it is cached', () => {
      const { container } = render(<Dashboard title="Flight" />);

      act(() => flight$.commander.name.set('Grace'));

      expect(container.querySelectorAll('p')[0].textContent).toBe('Grace');
    });

    it('updates an inline render function although the function is cached', () => {
      const { container } = render(<Dashboard title="Flight" />);

      act(() => flight$.fuel.set(42));

      expect(container.querySelectorAll('p')[1].textContent).toBe('42 %');
    });

    it('shows the current pod values when the parent re-renders', () => {
      const { container, rerender } = render(<Dashboard title="Flight" />);
      act(() => flight$.fuel.set(7));

      rerender(<Dashboard title="Landing" />);

      expect(container.textContent).toBe('LandingAda7 %');
    });
  });

  describe('<Satellite.Each>', () => {
    it('adds, updates and removes keyed rows', () => {
      const { container } = render(<MissionList />);

      act(() => missions$.push({ id: 3, title: 'Mercury' }));
      act(() => missions$[0].title.set('Apollo 11'));
      act(() => {
        missions$.remove((mission) => mission.id === 2);
      });

      const titles = Array.from(container.querySelectorAll('li'), (row) => row.textContent);
      expect(titles).toEqual(['Apollo 11', 'Mercury']);
    });

    it('updates a row that reads its item pod in the row function', () => {
      const { container } = render(<RecycledMissionList />);

      act(() => missions$[1].title.set('Gemini 4'));
      act(() => missions$.set([{ id: 9, title: 'Skylab' }]));

      const titles = Array.from(container.querySelectorAll('li'), (row) => row.textContent);
      expect(titles).toEqual(['Skylab']);
    });
  });

  describe('component-owned pods', () => {
    it('keeps one usePod() pod and updates what reads it', () => {
      const { container } = render(<Draft />);

      act(() => container.querySelector('button')?.click());

      expect(container.querySelector('output')?.textContent).toBe('typed');
    });

    it('passes a new useSyncedPod() value to a child in the same render', () => {
      const { container, rerender } = render(<ScoreOwner score={1} />);
      expect(container.textContent).toBe('Score 1');

      rerender(<ScoreOwner score={2} />);

      expect(container.textContent).toBe('Score 2');
    });

    it('calls the reducer of the latest render in useReducerPod()', () => {
      const { container, rerender } = render(<LocalCounter step={1} />);
      act(() => container.querySelector('button')?.click());

      rerender(<LocalCounter step={10} />);
      act(() => container.querySelector('button')?.click());

      expect(container.textContent).toBe('11');
    });

    it('keeps one useRefPod() pod across the renders of a compiled component', () => {
      log$.set([]);
      const { container, rerender } = render(<TapRecorder />);

      act(() => container.querySelector('button')?.click());
      rerender(<TapRecorder />);
      act(() => container.querySelector('button')?.click());

      expect(log$.get()).toEqual(['tap 1', 'tap 2']);
    });

    it('fetches on mount with useAsyncPod() and shows the result', async () => {
      const { container } = render(<Greeting name="Ada" />);
      expect(container.textContent).toBe('Loading');

      await letResponsesArrive();

      expect(container.textContent).toBe('Hello, Ada');
    });
  });

  describe('useSatellite()', () => {
    it('re-runs for a pod change and uses the props of the latest render', () => {
      const { rerender } = render(<FuelLogger unit="%" />);
      act(() => flight$.fuel.set(90));

      rerender(<FuelLogger unit="percent" />);
      act(() => flight$.fuel.set(80));

      expect(log$.peek()).toContain('90 %');
      expect(log$.peek()).toContain('80 percent');
    });
  });

  describe('.get() in a component body (not a subscription)', () => {
    it('does not re-render the component when the pod changes', () => {
      const { container } = render(<UnsubscribedFuel caption="Fuel" />);

      act(() => flight$.fuel.set(55));

      expect(container.textContent).toBe('Fuel 100');
    });

    it.skipIf(isCompilerOn)(
      'picks up the current value on the next re-render without the compiler',
      () => {
        const { container, rerender } = render(<UnsubscribedFuel caption="Fuel" />);
        act(() => flight$.fuel.set(55));

        rerender(<UnsubscribedFuel caption="Tank" />);

        expect(container.textContent).toBe('Tank 55');
      },
    );

    it.runIf(isCompilerOn)('may keep the first value for good under the compiler', () => {
      const { container, rerender } = render(<UnsubscribedFuel caption="Fuel" />);
      act(() => flight$.fuel.set(55));

      rerender(<UnsubscribedFuel caption="Tank" />);

      expect(container.textContent).toBe('Tank 100');
    });
  });
});
