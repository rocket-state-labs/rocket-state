import { afterEach, describe, expect, it, vi } from 'vitest';
import { pod, restorePods, satellite } from 'rocket-state';
import { list, update } from './draft-writes';

describe('writing to a draft', () => {
  afterEach(() => {
    restorePods();
  });

  function createBoard() {
    return pod({
      title: 'Launch',
      owner: { name: 'Ada', seat: 1 },
      todos: [
        { id: 1, text: 'Fuel', done: false },
        { id: 2, text: 'Board', done: false },
      ],
    });
  }

  it('writes what the draft changed', () => {
    const board$ = createBoard();

    update(board$, (draft) => {
      draft.title = 'Launch day';
      draft.todos[1].done = true;
    });

    expect(board$.title.get()).toBe('Launch day');
    expect(board$.todos[1].done.get()).toBe(true);
  });

  it('wakes only the readers of what changed, once', () => {
    const board$ = createBoard();
    const readOwner = vi.fn(() => void board$.owner.get());
    const readFirstTodo = vi.fn(() => void board$.todos[0].get());
    const readSecondDone = vi.fn(() => void board$.todos[1].done.get());
    const stops = [readOwner, readFirstTodo, readSecondDone].map((read) => satellite(read)[0]);

    update(board$, (draft) => {
      draft.title = 'Launch day';
      draft.todos[1].done = true;
      draft.todos[1].done = false;
      draft.todos[1].done = true;
    });

    expect(readOwner).toHaveBeenCalledTimes(1);
    expect(readFirstTodo).toHaveBeenCalledTimes(1);
    expect(readSecondDone).toHaveBeenCalledTimes(2);
    stops.forEach((stop) => stop());
  });

  it('keeps the reference of everything the draft left alone', () => {
    const board$ = createBoard();
    const ownerBefore = board$.owner.get();
    const firstTodoBefore = board$.todos[0].get();

    update(board$, (draft) => {
      draft.todos[1].text = 'Board the rocket';
    });

    expect(board$.owner.get()).toBe(ownerBefore);
    expect(board$.todos[0].get()).toBe(firstTodoBefore);
  });

  it('takes array methods on the draft: push, splice, sort', () => {
    const board$ = createBoard();

    update(board$, (draft) => {
      draft.todos.push({ id: 3, text: 'Count down', done: false });
      draft.todos.splice(0, 1);
      draft.todos.sort((first, second) => second.id - first.id);
    });

    expect(board$.todos.get().map((todo) => todo.id)).toEqual([3, 2]);
  });

  it('never changes the value a reader already holds', () => {
    const board$ = createBoard();
    const before = board$.get();

    update(board$, (draft) => {
      draft.owner.name = 'Grace';
    });

    expect(before.owner.name).toBe('Ada');
    expect(board$.owner.name.get()).toBe('Grace');
  });

  it('moves, inserts, removes and sorts a list with one write each', () => {
    const names$ = pod(['Ada', 'Grace', 'Margaret']);
    const reads = vi.fn(() => void names$.get());
    const [stop] = satellite(reads);

    list.move(names$, 2, 0);
    expect(names$.get()).toEqual(['Margaret', 'Ada', 'Grace']);
    list.insert(names$, 1, 'Katherine');
    expect(names$.get()).toEqual(['Margaret', 'Katherine', 'Ada', 'Grace']);
    list.removeAt(names$, 0);
    expect(names$.get()).toEqual(['Katherine', 'Ada', 'Grace']);
    list.sort(names$, (first, second) => first.localeCompare(second));
    expect(names$.get()).toEqual(['Ada', 'Grace', 'Katherine']);

    expect(reads).toHaveBeenCalledTimes(5);
    stop();
  });
});
