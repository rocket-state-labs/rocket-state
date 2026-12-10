import React, { StrictMode } from 'react';
import { describe, it, expect, afterEach, expectTypeOf } from 'vitest';
import { launchPods, pod, restorePods, type ComputedPod, type ReadonlyPod } from '../src';
import { Satellite, type ListPod } from '../src/react';
import { act, cleanup, countSubscribers, render } from './helpers/reactHarness';

interface Todo {
  id: number;
  text: string;
  done: boolean;
}

/**
 * `<Satellite.Each>` over a computed list: a filtered, sorted or mapped list is
 * shown row by row like any other, and a row renders only for its own item.
 */
describe('<Satellite.Each> with a computed list', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  function createTodos() {
    const todos$ = pod<Todo[]>([
      { id: 1, text: 'Fuel', done: false },
      { id: 2, text: 'Board', done: true },
      { id: 3, text: 'Count down', done: false },
    ]);
    const open$ = pod(() => todos$.get().filter((todo) => !todo.done));
    const renderCounts = new Map<number, number>();
    function renderTodo(todo$: ReadonlyPod<Todo>) {
      const id = todo$.id.get();
      renderCounts.set(id, (renderCounts.get(id) ?? 0) + 1);
      return <li>{todo$.text.get()}</li>;
    }
    const keyOf = (todo: Todo) => todo.id;
    return { todos$, open$, renderCounts, renderTodo, keyOf };
  }

  it('renders one row per item of the computed list', () => {
    const { open$, renderTodo, keyOf } = createTodos();
    const { container } = render(
      <ul>
        <Satellite.Each pod={open$} keyExtractor={keyOf}>
          {renderTodo}
        </Satellite.Each>
      </ul>,
    );
    expect(container.innerHTML).toBe('<ul><li>Fuel</li><li>Count down</li></ul>');
  });

  it('adds and removes rows as the computed list changes, and leaves the other rows alone', () => {
    const { todos$, open$, renderCounts, renderTodo, keyOf } = createTodos();
    const { container } = render(
      <ul>
        <Satellite.Each pod={open$} keyExtractor={keyOf}>
          {renderTodo}
        </Satellite.Each>
      </ul>,
    );
    const fuelElement = container.querySelector('li');

    act(() => todos$[1].done.set(false));
    expect(container.textContent).toBe('FuelBoardCount down');

    act(() => todos$[2].done.set(true));
    expect(container.textContent).toBe('FuelBoard');

    // The first row was there throughout: the same element, rendered once
    expect(container.querySelector('li')).toBe(fuelElement);
    expect(renderCounts.get(1)).toBe(1);
  });

  it('renders only the row whose item changed', () => {
    const { todos$, open$, renderCounts, renderTodo, keyOf } = createTodos();
    const { container } = render(
      <ul>
        <Satellite.Each pod={open$} keyExtractor={keyOf}>
          {renderTodo}
        </Satellite.Each>
      </ul>,
    );

    act(() => todos$[2].text.set('Lift off'));

    expect(container.textContent).toBe('FuelLift off');
    expect(renderCounts.get(1)).toBe(1);
    expect(renderCounts.get(3)).toBe(2);
  });

  it('updates a <Satellite> inside a row without rendering the row', () => {
    const { todos$, open$, renderCounts, keyOf } = createTodos();
    const { container } = render(
      <ul>
        <Satellite.Each pod={open$} keyExtractor={keyOf}>
          {(todo$) => {
            const id = todo$.id.peek();
            renderCounts.set(id, (renderCounts.get(id) ?? 0) + 1);
            return (
              <li>
                <Satellite>{todo$.text}</Satellite>
              </li>
            );
          }}
        </Satellite.Each>
      </ul>,
    );

    act(() => todos$[0].text.set('Fuel up'));

    expect(container.textContent).toBe('Fuel upCount down');
    expect(renderCounts.get(1)).toBe(1);
  });

  it('follows a change the computed list does not come from a write to its list for', () => {
    // The list is worked out from two pods: a change to the other one changes the rows too
    const todos$ = pod<Todo[]>([
      { id: 1, text: 'Fuel', done: false },
      { id: 2, text: 'Board', done: true },
    ]);
    const showsDone$ = pod(false);
    const shown$ = pod(() => todos$.get().filter((todo) => showsDone$.get() || !todo.done));
    const { container } = render(
      <ul>
        <Satellite.Each pod={shown$} keyExtractor={(todo) => todo.id}>
          {(todo$) => <li>{todo$.text.get()}</li>}
        </Satellite.Each>
      </ul>,
    );
    expect(container.textContent).toBe('Fuel');

    act(() => showsDone$.set(true));
    expect(container.textContent).toBe('FuelBoard');
  });

  it('works without a key function', () => {
    const { todos$, open$, renderTodo } = createTodos();
    const { container } = render(
      <ul>
        <Satellite.Each pod={open$}>{renderTodo}</Satellite.Each>
      </ul>,
    );

    act(() => todos$[1].done.set(false));
    expect(container.textContent).toBe('FuelBoardCount down');

    act(() => todos$.remove((todo) => todo.id === 1));
    expect(container.textContent).toBe('BoardCount down');
  });

  it('renders once for a launch that changes the list several times', () => {
    const { todos$, open$, renderCounts, renderTodo, keyOf } = createTodos();
    const { container } = render(
      <ul>
        <Satellite.Each pod={open$} keyExtractor={keyOf}>
          {renderTodo}
        </Satellite.Each>
      </ul>,
    );

    act(() => {
      launchPods(() => {
        todos$[1].done.set(false);
        todos$[2].text.set('Lift off');
        todos$[2].text.set('Lift off!');
      });
    });

    expect(container.textContent).toBe('FuelBoardLift off!');
    // The untouched row is not rendered again, the new row once, the changed row once more
    expect([1, 2, 3].map((id) => renderCounts.get(id))).toEqual([1, 1, 2]);
  });

  it('shows a list that is a field of a computed pod', () => {
    const todos$ = pod<Todo[]>([
      { id: 1, text: 'Fuel', done: false },
      { id: 2, text: 'Board', done: true },
    ]);
    const board$ = pod(() => ({
      open: todos$.get().filter((todo) => !todo.done),
      doneCount: todos$.get().filter((todo) => todo.done).length,
    }));
    const { container } = render(
      <ul>
        <Satellite.Each pod={board$.open} keyExtractor={(todo) => todo.id}>
          {(todo$) => <li>{todo$.text.get()}</li>}
        </Satellite.Each>
      </ul>,
    );
    expect(container.textContent).toBe('Fuel');

    act(() => todos$[1].done.set(false));
    expect(container.textContent).toBe('FuelBoard');
  });

  it('shows the same computed list in two places', () => {
    const { todos$, open$, keyOf } = createTodos();
    const { container } = render(
      <div>
        <ul>
          <Satellite.Each pod={open$} keyExtractor={keyOf}>
            {(todo$) => <li>{todo$.text.get()}</li>}
          </Satellite.Each>
        </ul>
        <ol>
          <Satellite.Each pod={open$}>{(todo$) => <li>{todo$.id.get()}</li>}</Satellite.Each>
        </ol>
      </div>,
    );
    expect(container.textContent).toBe('FuelCount down13');

    act(() => todos$[1].done.set(false));
    expect(container.textContent).toBe('FuelBoardCount down123');
  });

  it('goes from a plain list to a computed one and back when the pod prop changes', () => {
    const { todos$, open$, keyOf } = createTodos();
    function Todos({ showsAll }: { showsAll: boolean }) {
      return (
        <ul>
          <Satellite.Each pod={showsAll ? todos$.readonly() : open$} keyExtractor={keyOf}>
            {(todo$) => <li>{todo$.text.get()}</li>}
          </Satellite.Each>
        </ul>
      );
    }
    const { container, rerender } = render(<Todos showsAll={false} />);
    expect(container.textContent).toBe('FuelCount down');

    rerender(<Todos showsAll />);
    expect(container.textContent).toBe('FuelBoardCount down');

    rerender(<Todos showsAll={false} />);
    act(() => todos$[0].done.set(true));
    expect(container.textContent).toBe('Count down');
  });

  it('gives its rows read-only pods', () => {
    const { open$, keyOf } = createTodos();
    const received: object[] = [];
    render(
      <ul>
        <Satellite.Each pod={open$} keyExtractor={keyOf}>
          {(todo$) => {
            received.push(todo$);
            return <li>{todo$.text.get()}</li>;
          }}
        </Satellite.Each>
      </ul>,
    );
    expect((received[0] as { set?: unknown }).set).toBeUndefined();
    expect((received[0] as { text: { set?: unknown } }).text.set).toBeUndefined();
  });

  it('shows no rows for a computed pod that holds no list, and rows once it does', () => {
    const todos$ = pod<Todo[] | null>(null);
    const open$ = pod(() => todos$.get()?.filter((todo) => !todo.done));
    const { container } = render(
      <ul>
        <Satellite.Each pod={open$} keyExtractor={(todo) => todo.id}>
          {(todo$) => <li>{todo$.text.get()}</li>}
        </Satellite.Each>
      </ul>,
    );
    expect(container.innerHTML).toBe('<ul></ul>');

    act(() => todos$.set([{ id: 1, text: 'Fuel', done: false }]));
    expect(container.textContent).toBe('Fuel');
  });

  it('is right after a change made while it was not on screen', () => {
    const { todos$, open$, renderTodo, keyOf } = createTodos();
    const list = (
      <ul>
        <Satellite.Each pod={open$} keyExtractor={keyOf}>
          {renderTodo}
        </Satellite.Each>
      </ul>
    );
    const first = render(list);
    first.unmount();
    todos$[1].done.set(false);

    const second = render(list);
    expect(second.container.textContent).toBe('FuelBoardCount down');
  });

  it('works in <StrictMode>, which subscribes twice', () => {
    const { todos$, open$, keyOf } = createTodos();
    const { container } = render(
      <StrictMode>
        <ul>
          <Satellite.Each pod={open$} keyExtractor={keyOf}>
            {(todo$) => <li>{todo$.text.get()}</li>}
          </Satellite.Each>
        </ul>
      </StrictMode>,
    );

    act(() => todos$[1].done.set(false));
    expect(container.textContent).toBe('FuelBoardCount down');
  });

  it('stops listening to the sources when the list leaves the screen', () => {
    const { todos$, open$, renderTodo, keyOf } = createTodos();
    const { unmount } = render(
      <ul>
        <Satellite.Each pod={open$} keyExtractor={keyOf}>
          {renderTodo}
        </Satellite.Each>
      </ul>,
    );
    expect(countSubscribers(todos$)).toBe(1);
    expect(countSubscribers(open$)).toBe(1);

    unmount();
    expect(countSubscribers(todos$)).toBe(0);
    expect(countSubscribers(open$)).toBe(0);
  });

  it('is left as it is by restorePods(), which resets the list it comes from', () => {
    const { todos$, open$, renderTodo, keyOf } = createTodos();
    const { container } = render(
      <ul>
        <Satellite.Each pod={open$} keyExtractor={keyOf}>
          {renderTodo}
        </Satellite.Each>
      </ul>,
    );
    act(() => todos$[1].done.set(false));
    expect(container.textContent).toBe('FuelBoardCount down');

    act(() => restorePods());
    expect(container.textContent).toBe('FuelCount down');
  });

  it('accepts a computed list in its types, and gives a row the pod of an item', () => {
    expectTypeOf<ComputedPod<Todo[]>>().toMatchTypeOf<ListPod>();
    expectTypeOf<ComputedPod<{ open: Todo[] }>['open']>().toMatchTypeOf<ListPod>();
    expectTypeOf<ComputedPod<Todo[]>[number]>().toEqualTypeOf<ReadonlyPod<Todo>>();
  });
});
