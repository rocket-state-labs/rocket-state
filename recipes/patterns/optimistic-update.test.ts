import { afterEach, describe, expect, it } from 'vitest';
import { restorePods } from 'rocket-state';
import { asyncPod } from 'rocket-state/async';
import { optimistic } from './optimistic-update';

interface Todo {
  id: number;
  text: string;
}

function createServer() {
  let todos: Todo[] = [{ id: 1, text: 'Fuel' }];
  return {
    load: async () => todos,
    add: async (todo: Todo) => {
      todos = [...todos, todo];
    },
    refuse: async () => {
      throw new Error('quota exceeded');
    },
  };
}

describe('an optimistic update over an async pod', () => {
  afterEach(() => {
    restorePods();
  });

  it('shows the change at once, then what the server holds', async () => {
    const server = createServer();
    const todos$ = asyncPod(server.load, { initialArgs: [] });
    await todos$.refetch();
    const todos = optimistic(todos$);
    const added = { id: 2, text: 'Board' };

    const saved = todos.mutate(
      (current) => [...(current ?? []), added],
      () => server.add(added),
    );

    expect(todos.data$.get()).toEqual([{ id: 1, text: 'Fuel' }, added]);
    expect(todos.isSaving$.get()).toBe(true);
    await saved;
    expect(todos.data$.get()).toEqual([{ id: 1, text: 'Fuel' }, added]);
    expect(todos.isSaving$.get()).toBe(false);
  });

  it('takes the change back when the server refuses it', async () => {
    const server = createServer();
    const todos$ = asyncPod(server.load, { initialArgs: [] });
    await todos$.refetch();
    const todos = optimistic(todos$);

    const saved = todos.mutate(
      (current) => [...(current ?? []), { id: 2, text: 'Board' }],
      server.refuse,
    );

    expect(todos.data$.get()).toHaveLength(2);
    await expect(saved).rejects.toThrow('quota exceeded');
    expect(todos.data$.get()).toEqual([{ id: 1, text: 'Fuel' }]);
  });
});
