import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { useActionState, useOptimistic, useReducer, useState } from '../src/adapters/react';
import { captureRequests, sentEvents, untilSent, type SentRequest } from './helpers/mcpRequests';
import { act, cleanup, render } from './helpers/reactHarness';

/**
 * The origin of a labelled hook's report: the component that made the call, as React's
 * owner stack names it (`captureOwnerStack`, React 19.1 and later, development builds).
 * React's own `captureOwnerStack` is used, unless a test hands in another one, or takes it
 * away as React before 19.1 and every production build do.
 */
const ownerStack = vi.hoisted(() => ({
  replacement: 'none' as 'none' | 'absent' | (() => string | null),
  /** What React's `useState` and `useReducer` returned last, to compare with the hooks'. */
  lastReturnedByReact: undefined as unknown,
}));

vi.mock('react', async (importOriginal) => {
  const namespace = await importOriginal<{ default: typeof import('react') }>();
  // (React's exports, read from `default`: those of React 16 and 17 are not found by name)
  const actual = namespace.default as typeof import('react') & Record<string, unknown>;
  return {
    ...namespace,
    ...actual,
    get captureOwnerStack() {
      if (ownerStack.replacement === 'absent') {
        return undefined;
      }
      return ownerStack.replacement === 'none' ? actual.captureOwnerStack : ownerStack.replacement;
    },
    useState: (...hookArguments: [unknown]) =>
      (ownerStack.lastReturnedByReact = actual.useState(...hookArguments)),
    useReducer: (...hookArguments: unknown[]) =>
      (ownerStack.lastReturnedByReact = (actual.useReducer as (...anything: unknown[]) => unknown)(
        ...hookArguments,
      )),
  };
});

/** React 19.1 and later, in development: the owner stack. */
const hasOwnerStack =
  typeof (React as { captureOwnerStack?: unknown }).captureOwnerStack === 'function';
const itWithOwnerStack = it.skipIf(!hasOwnerStack);

type AsyncAct = (work: () => Promise<void>) => Promise<void>;
type AsyncTransition = (work: () => Promise<void>) => void;

/** Runs `work` inside React's `act` that awaits (React 18.3 and later). */
async function actAndWait(work: () => void | Promise<void>): Promise<void> {
  await (React as unknown as { act: AsyncAct }).act(async () => {
    await work();
  });
}

/** The value and the origin of every report sent, in order. */
function valuesAndOrigins(requests: SentRequest[]) {
  return sentEvents(requests).map(({ value, origin }) => ({ value, origin }));
}

function AddButton(props: { onAdd: () => void }) {
  return (
    <button type="button" onClick={props.onAdd}>
      Add
    </button>
  );
}

function Counter() {
  const [count, setCount] = useState(0, { identify: 'Count' });
  return (
    <>
      <b>{count}</b>
      <AddButton onAdd={() => setCount((previous) => previous + 1)} />
    </>
  );
}

function clickButton(container: HTMLElement, text = 'Add'): void {
  const button = Array.from(container.querySelectorAll('button')).find(
    (candidate) => candidate.textContent === text,
  );
  button?.click();
}

afterEach(async () => {
  cleanup();
  await untilSent();
  rocketStateMcp.disable();
  ownerStack.replacement = 'none';
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the origin of a useState change', () => {
  itWithOwnerStack(
    'is the child component that created the button whose handler called the setter it was handed',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const { container } = render(<Counter />);
      act(() => clickButton(container));
      await untilSent();

      expect(valuesAndOrigins(requests)).toEqual([
        { value: 0, origin: undefined },
        { value: 1, origin: 'AddButton' },
      ]);
    },
  );

  itWithOwnerStack('is the component itself when it created the button', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    function Toggle() {
      const [isOn, setIsOn] = useState(false, { identify: 'Toggle' });
      return (
        <button type="button" onClick={() => setIsOn(!isOn)}>
          Add
        </button>
      );
    }
    const { container } = render(<Toggle />);
    act(() => clickButton(container));
    await untilSent();

    expect(sentEvents(requests)[1].origin).toBe('Toggle');
  });

  itWithOwnerStack(
    'names each component once, in the order of their first call, when their calls land in one commit',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      function Sidebar(props: { onAdd: () => void }) {
        return (
          <button type="button" onClick={props.onAdd}>
            More
          </button>
        );
      }
      function Basket() {
        const [count, setCount] = useState(0, { identify: 'Basket' });
        const add = () => setCount((previous) => previous + 1);
        return (
          <>
            <b>{count}</b>
            <AddButton onAdd={add} />
            <Sidebar onAdd={add} />
          </>
        );
      }
      const { container } = render(<Basket />);
      act(() => {
        clickButton(container, 'Add');
        clickButton(container, 'More');
        clickButton(container, 'Add');
      });
      await untilSent();

      expect(valuesAndOrigins(requests)).toEqual([
        { value: 0, origin: undefined },
        { value: 3, origin: 'AddButton, Sidebar' },
      ]);
    },
  );

  itWithOwnerStack(
    'is none for a call from an effect, where the stack names the component that rendered the effect’s',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const stacksInEffect: Array<string | null> = [];
      function Starter(props: { onStart: () => void }) {
        React.useEffect(() => {
          stacksInEffect.push(React.captureOwnerStack?.() ?? null);
          props.onStart();
        }, []);
        return null;
      }
      function Loader() {
        const [status, setStatus] = useState('idle', { identify: 'Status' });
        return (
          <>
            <b>{status}</b>
            <Starter onStart={() => setStatus('loading')} />
          </>
        );
      }
      render(<Loader />);
      await untilSent();

      expect(stacksInEffect[0]).toMatch(/^\n\s+at Loader /);
      expect(valuesAndOrigins(requests)).toEqual([
        { value: 'idle', origin: undefined },
        { value: 'loading', origin: undefined },
      ]);
    },
  );

  itWithOwnerStack('is none for a call made after an `await` in the handler', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    function Saver() {
      const [status, setStatus] = useState('draft', { identify: 'Status' });
      const save = async () => {
        await Promise.resolve();
        setStatus('saved');
      };
      return (
        <button type="button" onClick={() => void save()}>
          {status}
        </button>
      );
    }
    const { container } = render(<Saver />);
    await actAndWait(async () => {
      container.querySelector('button')?.click();
      await Promise.resolve();
    });
    await untilSent();

    expect(container.textContent).toBe('saved');
    expect(valuesAndOrigins(requests)).toEqual([
      { value: 'draft', origin: undefined },
      { value: 'saved', origin: undefined },
    ]);
  });

  itWithOwnerStack('is named once in StrictMode, which reports the commit once', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { container } = render(
      <React.StrictMode>
        <Counter />
      </React.StrictMode>,
    );
    act(() => clickButton(container));
    await untilSent();

    expect(valuesAndOrigins(requests)).toEqual([
      { value: 0, origin: undefined },
      { value: 1, origin: 'AddButton' },
    ]);
  });

  itWithOwnerStack('is forgotten by the commit it was reported with', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let setFromOutside: (count: number) => void = () => {};
    function Tally() {
      const [count, setCount] = useState(0, { identify: 'Tally' });
      setFromOutside = setCount;
      return (
        <>
          <b>{count}</b>
          <AddButton onAdd={() => setCount(count + 1)} />
        </>
      );
    }
    const { container } = render(<Tally />);
    act(() => clickButton(container));
    act(() => setFromOutside(5));
    await untilSent();

    expect(valuesAndOrigins(requests)).toEqual([
      { value: 0, origin: undefined },
      { value: 1, origin: 'AddButton' },
      { value: 5, origin: undefined },
    ]);
  });

  it('is none, and the state changes as before, where React has no owner stack (before 19.1, and in production)', async () => {
    ownerStack.replacement = 'absent';
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { container } = render(<Counter />);
    act(() => clickButton(container));
    await untilSent();

    expect(container.textContent).toBe('1Add');
    expect(valuesAndOrigins(requests)).toEqual([
      { value: 0, origin: undefined },
      { value: 1, origin: undefined },
    ]);
  });

  it('is none, and nothing is thrown, when reading the owner stack throws', async () => {
    ownerStack.replacement = () => {
      throw new Error('No stack today');
    };
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { container } = render(<Counter />);
    act(() => clickButton(container));
    await untilSent();

    expect(container.textContent).toBe('1Add');
    expect(sentEvents(requests)[1].origin).toBeUndefined();
  });

  it('is none when the owner stack is of a shape that names no component', async () => {
    ownerStack.replacement = () => 'Error: something else entirely';
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { container } = render(<Counter />);
    act(() => clickButton(container));
    await untilSent();

    expect(sentEvents(requests)[1]).toEqual(expect.objectContaining({ value: 1 }));
    expect(sentEvents(requests)[1].origin).toBeUndefined();
  });

  it('is not read while no session is on', () => {
    const captureOwnerStack = vi.fn(() => null);
    ownerStack.replacement = captureOwnerStack;
    const { container } = render(<Counter />);
    act(() => clickButton(container));

    expect(container.textContent).toBe('1Add');
    expect(captureOwnerStack).not.toHaveBeenCalled();
  });
});

describe('the setter a labelled useState returns', () => {
  it('is React’s very setter without a label', () => {
    let returned: unknown;
    function Plain() {
      returned = useState(0);
      return null;
    }
    render(<Plain />);

    expect(returned).toBe(ownerStack.lastReturnedByReact);
  });

  it('is a function of the adapter’s with a label, the same one on every render', () => {
    const setters: unknown[] = [];
    let reactSetter: unknown;
    function Labelled() {
      const [count, setCount] = useState(0, { identify: 'Count' });
      reactSetter = (ownerStack.lastReturnedByReact as unknown[])[1];
      setters.push(setCount);
      return <AddButton onAdd={() => setCount(count + 1)} />;
    }
    const { container } = render(<Labelled />);
    act(() => clickButton(container));

    expect(setters.length).toBeGreaterThan(1);
    expect(new Set(setters).size).toBe(1);
    expect(setters[0]).not.toBe(reactSetter);
  });

  it('sets state during render as React’s does: the render starts again with it', () => {
    const shown: Record<string, string[]> = { labelled: [], plain: [] };
    function Mirror(props: { value: string; isLabelled: boolean }) {
      const [copy, setCopy] = props.isLabelled
        ? useState(props.value, { identify: 'Copy' })
        : React.useState(props.value);
      if (copy !== props.value) {
        setCopy(props.value);
      }
      shown[props.isLabelled ? 'labelled' : 'plain'].push(copy);
      return <b>{copy}</b>;
    }
    for (const isLabelled of [true, false]) {
      const { rerender, container } = render(<Mirror value="a" isLabelled={isLabelled} />);
      rerender(<Mirror value="b" isLabelled={isLabelled} />);
      expect(container.textContent).toBe('b');
    }

    expect(shown.labelled).toEqual(shown.plain);
  });
});

describe('the origin of a useReducer change', () => {
  itWithOwnerStack(
    'is the component that created the button whose handler dispatched',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      function Cart() {
        const [lines, dispatch] = useReducer(
          (previous: string[], sku: string) => [...previous, sku],
          [],
          { identify: 'Cart' },
        );
        return (
          <>
            <b>{lines.join()}</b>
            <AddButton onAdd={() => dispatch('tea')} />
          </>
        );
      }
      const { container } = render(<Cart />);
      act(() => clickButton(container));
      await untilSent();

      expect(sentEvents(requests)[1]).toEqual(
        expect.objectContaining({ value: ['tea'], action: 'tea', origin: 'AddButton' }),
      );
    },
  );

  it('comes with React’s very dispatch without a label, and a stable one of the adapter’s with it', () => {
    let plain: unknown;
    const dispatches: unknown[] = [];
    let reactDispatch: unknown;
    function Both() {
      plain = useReducer((count: number) => count + 1, 0);
      const plainReturned = ownerStack.lastReturnedByReact;
      expect(plain).toBe(plainReturned);
      const [count, dispatch] = useReducer((previous: number) => previous + 1, 0, {
        identify: 'Clicks',
      });
      reactDispatch = (ownerStack.lastReturnedByReact as unknown[])[1];
      dispatches.push(dispatch);
      return (
        <>
          <b>{count}</b>
          <AddButton onAdd={() => dispatch()} />
        </>
      );
    }
    const { container } = render(<Both />);
    act(() => clickButton(container));

    expect(dispatches.length).toBeGreaterThan(1);
    expect(new Set(dispatches).size).toBe(1);
    expect(dispatches[0]).not.toBe(reactDispatch);
  });
});

describe('the origin of the React 19 hooks that note their calls', () => {
  itWithOwnerStack(
    'is the component whose handler set an optimistic state, inside its transition',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      let finishSaving: () => void = () => {};
      function Composer(props: { onSend: () => void }) {
        return (
          <button type="button" onClick={props.onSend}>
            Add
          </button>
        );
      }
      function Thread() {
        const [shown, addShown] = useOptimistic(
          ['hi'],
          (messages: string[], text: string) => [...messages, text],
          { identify: 'Shown' },
        );
        const send = () =>
          (React as unknown as { startTransition: AsyncTransition }).startTransition(async () => {
            addShown('yo');
            await new Promise<void>((resolve) => {
              finishSaving = resolve;
            });
          });
        return (
          <>
            <p>{shown.join()}</p>
            <Composer onSend={send} />
          </>
        );
      }
      const { container } = render(<Thread />);
      await actAndWait(() => clickButton(container));
      await actAndWait(() => finishSaving());
      await untilSent();

      expect(sentEvents(requests).map(({ action, origin }) => ({ action, origin }))).toEqual([
        { action: undefined, origin: undefined },
        { action: 'yo', origin: 'Composer' },
        { action: undefined, origin: 'settled' },
      ]);
    },
  );

  itWithOwnerStack(
    'is the component whose handler dispatched an action, for the pending commit and the one that applied it',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      function StepButton(props: { onStep: () => void }) {
        return (
          <button type="button" onClick={props.onStep}>
            Add
          </button>
        );
      }
      function Total() {
        const [total, dispatch] = useActionState((sum: number, step: number) => sum + step, 0, {
          identify: 'Total',
        });
        return (
          <>
            <b>{total}</b>
            <StepButton onStep={() => React.startTransition(() => dispatch(2))} />
          </>
        );
      }
      const { container } = render(<Total />);
      await actAndWait(() => clickButton(container));
      await untilSent();

      expect(
        sentEvents(requests).map(({ value, action, origin }) => ({ value, action, origin })),
      ).toEqual([
        { value: { state: 0, isPending: false }, action: undefined, origin: undefined },
        { value: { state: 0, isPending: true }, action: 2, origin: 'StepButton' },
        { value: { state: 2, isPending: false }, action: 2, origin: 'StepButton' },
      ]);
    },
  );
});
