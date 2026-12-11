import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { useMemo, useReducer, useState } from '../src/adapters/react';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';
import { act, cleanup, render } from './helpers/reactHarness';

/**
 * Components written the way an app writes them, so that the React Compiler accepts
 * every one. This file runs in the normal suite and again under `pnpm test:compiler`,
 * where each component is first rewritten by the compiler: the reports must be the same.
 */
const isCompilerOn = process.env.ROCKET_REACT_COMPILER !== undefined;

/** A compiled component keeps its cached values in an array it indexes as `$[0]`, `$[1]`, ... */
function isCompiled(component: (props: never) => unknown): boolean {
  return /\$\[\d+\]/.test(component.toString());
}

type TodoAction = { type: 'add'; title: string } | { type: 'clear' };

function todoReducer(titles: string[], action: TodoAction): string[] {
  if (action.type === 'clear') {
    return [];
  }
  return [...titles, action.title];
}

function Counter() {
  const [count, setCount] = useState(0, { identify: 'Count' });
  return (
    <button type="button" id="count" onClick={() => setCount((value) => value + 1)}>
      {count}
    </button>
  );
}

function Todos({ prefix }: { prefix: string }) {
  const [titles, dispatch] = useReducer(todoReducer, [], { identify: 'Todos' });
  const longest = useMemo(
    () => titles.reduce((length, title) => Math.max(length, title.length), 0),
    [titles],
    { identify: 'Longest title' },
  );
  const addTwo = () => {
    dispatch({ type: 'add', title: `${prefix} one` });
    dispatch({ type: 'add', title: `${prefix} three` });
  };
  return (
    <div>
      <button type="button" id="add" onClick={addTwo}>
        add
      </button>
      <button type="button" id="clear" onClick={() => dispatch({ type: 'clear' })}>
        clear
      </button>
      <p>
        {titles.length} {longest}
      </p>
    </div>
  );
}

function click(container: HTMLElement, id: string): void {
  act(() => container.querySelector<HTMLElement>(`#${id}`)?.click());
}

afterEach(async () => {
  cleanup();
  // (An unmounted hook ends its report once the turn is over)
  await untilSent();
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

describe('the hooks in components an app writes', () => {
  it('report a state set from a click', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { container } = render(<Counter />);
    click(container, 'count');
    click(container, 'count');
    await untilSent();

    expect(container.textContent).toBe('2');
    expect(sentEvents(requests).map((event) => event.value)).toEqual([0, 1, 2]);
  });

  it('report the actions of a click that dispatched twice, and the value made from them', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { container } = render(<Todos prefix="Task" />);
    click(container, 'add');
    click(container, 'clear');
    await untilSent();

    expect(container.textContent).toContain('0 0');
    expect(
      sentEvents(requests).map(({ identify, value, action }) => [identify, value, action]),
    ).toEqual([
      ['Todos', [], undefined],
      ['Longest title', 0, undefined],
      [
        'Todos',
        ['Task one', 'Task three'],
        {
          batched: [
            { type: 'add', title: 'Task one' },
            { type: 'add', title: 'Task three' },
          ],
        },
      ],
      ['Longest title', 10, undefined],
      ['Todos', [], { type: 'clear' }],
      ['Longest title', 0, undefined],
    ]);
  });

  it.skipIf(!isCompilerOn)('are compiled by the React Compiler', () => {
    expect(isCompiled(Counter)).toBe(true);
    expect(isCompiled(Todos)).toBe(true);
  });
});
