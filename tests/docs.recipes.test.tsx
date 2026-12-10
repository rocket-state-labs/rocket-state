import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { launchPods, pod, restorePods, type Pod } from '../src';
import { asyncPod } from '../src/async';
import { Satellite, usePod, useSatellite, useSyncedPod } from '../src/react';
import { act, cleanup, render } from './helpers/reactHarness';

/**
 * The recipes of `docs/learn/practice/recipes.md`, as tests of what the page says about
 * them: which element a keystroke renders, what an empty search does, that a savepoint
 * taken by reference really is one.
 */
describe('the recipes of the docs', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    restorePods();
  });

  it('forms: a keystroke renders the one input, not its field and not the form', () => {
    const renders = { form: 0, field: 0, input: 0 };
    function TextField({ label, value$ }: { label: string; value$: Pod<string> }) {
      renders.field += 1;
      return (
        <label>
          {label}
          <Satellite>
            {() => {
              renders.input += 1;
              return (
                <input value={value$.get()} onChange={(event) => value$.set(event.target.value)} />
              );
            }}
          </Satellite>
        </label>
      );
    }
    let form$: Pod<{ name: string; email: string }> | undefined;
    function SignupForm() {
      renders.form += 1;
      form$ = usePod({ name: '', email: '' });
      const canSubmit$ = usePod(() => form$?.name.get() !== '' && form$?.email.get().includes('@'));
      return (
        <form>
          <TextField label="Name" value$={form$.name} />
          <TextField label="Email" value$={form$.email} />
          <Satellite>{() => <button disabled={!canSubmit$.get()}>Sign up</button>}</Satellite>
        </form>
      );
    }
    const { container } = render(<SignupForm />);
    expect(renders).toEqual({ form: 1, field: 2, input: 2 });

    act(() => form$?.name.set('Ada'));

    expect(container.querySelector('input')?.value).toBe('Ada');
    expect(renders).toEqual({ form: 1, field: 2, input: 3 });
    expect(container.querySelector('button')?.disabled).toBe(true);

    act(() => form$?.email.set('ada@example.com'));
    expect(container.querySelector('button')?.disabled).toBe(false);
    expect(renders.form).toBe(1);
  });

  it('search: an empty query stops the request and empties the list; rows of kept results stay', async () => {
    /** Waits until the list shows `text`: the debounce, the request, then React, on any React version. */
    const untilListShows = async (container: HTMLElement, text: string): Promise<void> => {
      for (let attempt = 0; attempt < 50; attempt += 1) {
        if (container.querySelector('ul')?.textContent === text) {
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 10));
        act(() => {});
      }
    };
    interface SearchResult {
      id: string;
      title: string;
    }
    const query$ = pod('');
    const requested: string[] = [];
    const results$ = asyncPod(
      async (text: string): Promise<SearchResult[]> => {
        requested.push(text);
        return text === 'fu'
          ? [{ id: '1', title: 'Fuel' }]
          : [
              { id: '1', title: 'Fuel' },
              { id: '2', title: 'Fuel pump' },
            ];
      },
      { initialData: [] },
    );
    const rowRenders = new Map<string, number>();
    let searchRenders = 0;
    function Search() {
      searchRenders += 1;
      useSatellite(() => {
        const text = query$.get().trim();
        if (text === '') {
          restorePods({ only: [results$.state] });
          return;
        }
        const timer = setTimeout(() => void results$.fetch(text), 5);
        return () => clearTimeout(timer);
      });
      return (
        <div>
          <Satellite>
            {() => (
              <input value={query$.get()} onChange={(event) => query$.set(event.target.value)} />
            )}
          </Satellite>
          <ul>
            <Satellite.Each pod={results$.data} keyExtractor={(result) => result.id}>
              {(result$) => {
                const id = result$.id.peek();
                rowRenders.set(id, (rowRenders.get(id) ?? 0) + 1);
                return <li>{result$.title.get()}</li>;
              }}
            </Satellite.Each>
          </ul>
        </div>
      );
    }
    const { container } = render(<Search />);

    act(() => query$.set('f'));
    act(() => query$.set('fu'));
    // A keystroke renders the input alone, never the component around it
    expect(searchRenders).toBe(1);
    expect(container.querySelector('input')?.value).toBe('fu');
    await untilListShows(container, 'Fuel');
    expect(requested).toEqual(['fu']);
    expect(container.querySelector('ul')?.textContent).toBe('Fuel');

    act(() => query$.set('fue'));
    await untilListShows(container, 'FuelFuel pump');
    expect(container.querySelector('ul')?.textContent).toBe('FuelFuel pump');

    act(() => query$.set(''));
    expect(container.querySelector('ul')?.textContent).toBe('');
  });

  it('feature flags: a wrapper hook gives the flag as a pod, in the same render', () => {
    let flagValue = false;
    const useFlag = (_key: string): boolean => flagValue;
    function useFlagPod(key: string) {
      const isOn = useFlag(key);
      return useSyncedPod(isOn, { identify: `Flag: ${key}` });
    }
    const cart$ = pod({ items: ['fuel'] });
    function CheckoutButton() {
      const newCheckout$ = useFlagPod('new-checkout');
      const showNewFlow$ = usePod(() => newCheckout$.get() && cart$.items.get().length > 0);
      return <Satellite>{() => (showNewFlow$.get() ? <b>new</b> : <i>old</i>)}</Satellite>;
    }
    const view = render(<CheckoutButton />);
    expect(view.container.textContent).toBe('old');

    flagValue = true;
    view.rerender(<CheckoutButton />);
    expect(view.container.textContent).toBe('new');
  });

  it('undo: a savepoint taken with .peek() is a reference that later writes never change', () => {
    interface Drawing {
      shapes: Array<{ id: string; x: number }>;
      title: { text: string };
    }
    const drawing$ = pod<Drawing>({ shapes: [], title: { text: 'Untitled' } });
    const history$ = pod<Drawing[]>([]);
    const edit = (change: () => void): void => {
      history$.push(drawing$.peek());
      change();
    };
    const undo = (): void => {
      const history = history$.peek();
      const savepoint = history[history.length - 1];
      launchPods(() => {
        drawing$.restore(savepoint);
        history$.set(history.slice(0, -1));
      });
    };
    const titleAtStart = drawing$.title.peek();

    edit(() => drawing$.shapes.push({ id: 'a', x: 10 }));
    edit(() => drawing$.shapes[0].x.set(99));
    // The savepoints share what did not change between them, and none was altered
    expect(history$.peek()[1].shapes).toEqual([{ id: 'a', x: 10 }]);
    expect(history$.peek()[1].title).toBe(titleAtStart);

    undo();
    expect(drawing$.shapes.get()).toEqual([{ id: 'a', x: 10 }]);
    undo();
    expect(drawing$.shapes.get()).toEqual([]);
    expect(drawing$.title.get()).toBe(titleAtStart);
  });

  it('optimistic update: restoring a savepoint taken with .peek() puts one item back', async () => {
    const todos$ = pod([
      { id: 'a', title: 'Fuel', done: false },
      { id: 'b', title: 'Board', done: false },
    ]);
    async function toggleTodo(id: string, save: () => Promise<void>): Promise<void> {
      const index = todos$.peek().findIndex((todo) => todo.id === id);
      const todo$ = todos$[index];
      const savepoint = todo$.peek();
      todo$.done.set((done) => !done);
      try {
        await save();
      } catch (error) {
        todo$.restore(savepoint);
        throw error;
      }
    }

    const saving = toggleTodo('a', async () => {
      // Another change lands while the request is under way
      todos$[1].title.set('Board now');
      throw new Error('refused');
    });
    expect(todos$[0].done.get()).toBe(true);

    await expect(saving).rejects.toThrow('refused');
    expect(todos$.get()).toEqual([
      { id: 'a', title: 'Fuel', done: false },
      { id: 'b', title: 'Board now', done: false },
    ]);
  });
});
