import { describe, it, expect, vi, afterEach } from 'vitest';
import { pod, persist, satellite, launchPods, restorePods, type Pod } from '../src';

/** In-memory synchronous storage (behaves like `localStorage`). */
function createMemoryStorage() {
  const entries = new Map<string, string>();
  return {
    getItem: (key: string): string | null => entries.get(key) ?? null,
    setItem: (key: string, value: string): void => {
      entries.set(key, value);
    },
  };
}

describe('pod()', () => {
  afterEach(() => {
    restorePods();
  });

  describe('primitive values', () => {
    it('returns the initial value from .get() and .peek()', () => {
      const count$ = pod(1);

      expect(count$.get()).toBe(1);
      expect(count$.peek()).toBe(1);
    });

    it('stores a value passed to .set()', () => {
      const count$ = pod(1);

      count$.set(2);

      expect(count$.get()).toBe(2);
    });

    it('derives the next value from an updater passed to .set()', () => {
      const count$ = pod(1);
      const receivedPreviousValues: number[] = [];

      count$.set((previousValue) => {
        receivedPreviousValues.push(previousValue);
        return previousValue + 10;
      });

      expect(receivedPreviousValues).toEqual([1]);
      expect(count$.get()).toBe(11);
    });

    it('notifies readers when the value changes', () => {
      const count$ = pod(1);
      const observedValues: number[] = [];

      satellite(() => {
        observedValues.push(count$.get());
      });
      count$.set(2);

      expect(observedValues).toEqual([1, 2]);
    });

    it('does not notify readers when the new value is Object.is-equal', () => {
      const count$ = pod(1);
      const reader = vi.fn();

      satellite(() => {
        reader(count$.get());
      });
      count$.set(1);

      expect(reader).toHaveBeenCalledTimes(1);
    });

    it('treats NaN as equal to NaN', () => {
      const ratio$ = pod(Number.NaN);
      const reader = vi.fn();

      satellite(() => {
        reader(ratio$.get());
      });
      ratio$.set(Number.NaN);

      expect(reader).toHaveBeenCalledTimes(1);
    });

    it('does not subscribe a satellite that reads with .peek()', () => {
      const count$ = pod(1);
      const reader = vi.fn();

      satellite(() => {
        reader(count$.peek());
      });
      count$.set(2);

      expect(reader).toHaveBeenCalledTimes(1);
    });
  });

  describe('nested objects', () => {
    it('reads nested values through child pods', () => {
      const state$ = pod({ user: { name: 'Grace', age: 36 } });

      expect(state$.user.get()).toEqual({ name: 'Grace', age: 36 });
      expect(state$.user.name.get()).toBe('Grace');
    });

    it('notifies readers of the changed child, its parent, and the root', () => {
      const state$ = pod({ user: { name: 'Grace', age: 36 } });
      const nameReader = vi.fn();
      const userReader = vi.fn();
      const rootReader = vi.fn();

      satellite(() => {
        nameReader(state$.user.name.get());
      });
      satellite(() => {
        userReader(state$.user.get());
      });
      satellite(() => {
        rootReader(state$.get());
      });
      state$.user.name.set('Ada');

      expect(nameReader).toHaveBeenCalledTimes(2);
      expect(nameReader).toHaveBeenLastCalledWith('Ada');
      expect(userReader).toHaveBeenCalledTimes(2);
      expect(userReader).toHaveBeenLastCalledWith({ name: 'Ada', age: 36 });
      expect(rootReader).toHaveBeenCalledTimes(2);
      expect(rootReader).toHaveBeenLastCalledWith({ user: { name: 'Ada', age: 36 } });
    });

    it('does not notify readers of a sibling path', () => {
      const state$ = pod({ user: { name: 'Grace', age: 36 } });
      const ageReader = vi.fn();

      satellite(() => {
        ageReader(state$.user.age.get());
      });
      state$.user.name.set('Ada');

      expect(ageReader).toHaveBeenCalledTimes(1);
    });

    it('does not notify readers of a child whose value is unchanged when its parent is replaced', () => {
      const state$ = pod({ user: { name: 'Grace', age: 36 } });
      const nameReader = vi.fn();

      satellite(() => {
        nameReader(state$.user.name.get());
      });
      state$.user.set({ name: 'Grace', age: 37 });

      expect(nameReader).toHaveBeenCalledTimes(1);
    });

    it('notifies readers of a child whose value changed when its parent is replaced', () => {
      const state$ = pod({ user: { name: 'Grace', age: 36 } });
      const ageReader = vi.fn();

      satellite(() => {
        ageReader(state$.user.age.get());
      });
      state$.user.set({ name: 'Grace', age: 37 });

      expect(ageReader).toHaveBeenCalledTimes(2);
      expect(ageReader).toHaveBeenLastCalledWith(37);
    });

    it('updates child pods when the root is replaced', () => {
      const state$ = pod({ user: { name: 'Grace' } });
      const nameReader = vi.fn();

      satellite(() => {
        nameReader(state$.user.name.get());
      });
      state$.set({ user: { name: 'Ada' } });

      expect(state$.user.name.get()).toBe('Ada');
      expect(nameReader).toHaveBeenLastCalledWith('Ada');
    });
  });

  describe('copy-on-write', () => {
    it('gives the root a new reference after a nested change', () => {
      const state$ = pod({ user: { name: 'Grace' }, settings: { theme: 'dark' } });
      const previousRoot = state$.peek();

      state$.user.name.set('Ada');

      expect(state$.peek()).not.toBe(previousRoot);
      expect(state$.user.peek()).not.toBe(previousRoot.user);
    });

    it('keeps the reference of every untouched branch', () => {
      const state$ = pod({ user: { name: 'Grace' }, settings: { theme: 'dark' } });
      const previousRoot = state$.peek();

      state$.user.name.set('Ada');

      expect(state$.peek().settings).toBe(previousRoot.settings);
    });

    it('never mutates the previous value object', () => {
      const state$ = pod({ user: { name: 'Grace' }, settings: { theme: 'dark' } });
      const previousRoot = state$.peek();

      state$.user.name.set('Ada');

      expect(previousRoot).toEqual({ user: { name: 'Grace' }, settings: { theme: 'dark' } });
    });

    it('never mutates the previous array on push', () => {
      const tags$ = pod(['a']);
      const previousTags = tags$.peek();

      tags$.push('b');

      expect(previousTags).toEqual(['a']);
      expect(tags$.peek()).not.toBe(previousTags);
    });
  });

  describe('nullable parents', () => {
    it('yields undefined when reading a child of a null parent', () => {
      const state$ = pod<{ user: { name: string } | null }>({ user: null });

      expect(state$.user.name.get()).toBeUndefined();
    });

    it('yields undefined when reading a child of an undefined parent', () => {
      const state$ = pod<{ profile?: { bio: string } }>({});

      expect(state$.profile.bio.get()).toBeUndefined();
    });

    it('creates the parent object when a child of a null parent is set', () => {
      const state$ = pod<{ user: { name: string } | null }>({ user: null });

      state$.user.name.set('Ada');

      expect(state$.get()).toEqual({ user: { name: 'Ada' } });
    });

    it('creates the parent object when a child of an undefined parent is set', () => {
      const state$ = pod<{ profile?: { bio: string } }>({});

      state$.profile.bio.set('Mathematician');

      expect(state$.get()).toEqual({ profile: { bio: 'Mathematician' } });
    });
  });

  describe('arrays', () => {
    it('reads items through index child pods', () => {
      const tags$ = pod(['a', 'b']);

      expect(tags$[0].get()).toBe('a');
      expect(tags$[1].get()).toBe('b');
    });

    it('writes an item through an index child pod', () => {
      const tags$ = pod(['a', 'b']);

      tags$[0].set('z');

      expect(tags$.get()).toEqual(['z', 'b']);
    });

    it('notifies readers of the array and of the index when an index is written', () => {
      const tags$ = pod(['a', 'b']);
      const arrayReader = vi.fn();
      const indexReader = vi.fn();

      satellite(() => {
        arrayReader(tags$.get());
      });
      satellite(() => {
        indexReader(tags$[0].get());
      });
      tags$[0].set('z');

      expect(arrayReader).toHaveBeenLastCalledWith(['z', 'b']);
      expect(indexReader).toHaveBeenLastCalledWith('z');
    });

    it('appends items with push() and returns the new length', () => {
      const tags$ = pod(['a']);

      const newLength = tags$.push('b');

      expect(newLength).toBe(2);
      expect(tags$.get()).toEqual(['a', 'b']);
    });

    it('appends several items with one push()', () => {
      const tags$ = pod(['a']);

      const newLength = tags$.push('b', 'c');

      expect(newLength).toBe(3);
      expect(tags$.get()).toEqual(['a', 'b', 'c']);
    });

    it('notifies array readers once per push()', () => {
      const tags$ = pod(['a']);
      const arrayReader = vi.fn();

      satellite(() => {
        arrayReader(tags$.get());
      });
      tags$.push('b', 'c');

      expect(arrayReader).toHaveBeenCalledTimes(2);
    });

    it('removes matching items with remove() and returns them', () => {
      const scores$ = pod([1, 2, 3, 4]);

      const removedScores = scores$.remove((score) => score % 2 === 0);

      expect(removedScores).toEqual([2, 4]);
      expect(scores$.get()).toEqual([1, 3]);
    });

    it('passes each item and its index to the remove() predicate', () => {
      const tags$ = pod(['a', 'b', 'c']);

      const removedTags = tags$.remove((_tag, index) => index === 1);

      expect(removedTags).toEqual(['b']);
      expect(tags$.get()).toEqual(['a', 'c']);
    });

    it('does not notify readers when remove() matches nothing', () => {
      const tags$ = pod(['a', 'b']);
      const arrayReader = vi.fn();
      const previousTags = tags$.peek();

      satellite(() => {
        arrayReader(tags$.get());
      });
      const removedTags = tags$.remove((tag) => tag === 'missing');

      expect(removedTags).toEqual([]);
      expect(arrayReader).toHaveBeenCalledTimes(1);
      expect(tags$.peek()).toBe(previousTags);
    });

    it('pushes into a null slot by creating the array', () => {
      const state$ = pod<{ tags: string[] | null }>({ tags: null });

      const newLength = state$.tags.push('a');

      expect(newLength).toBe(1);
      expect(state$.get()).toEqual({ tags: ['a'] });
    });

    it('pushes into an undefined slot by creating the array', () => {
      const state$ = pod<{ tags?: string[] }>({});

      state$.tags.push('a', 'b');

      expect(state$.tags.get()).toEqual(['a', 'b']);
    });

    it('removes nothing from a null slot and leaves it null', () => {
      const state$ = pod<{ tags: string[] | null }>({ tags: null });
      const tagsReader = vi.fn();

      satellite(() => {
        tagsReader(state$.tags.get());
      });
      const removedTags = state$.tags.remove(() => true);

      expect(removedTags).toEqual([]);
      expect(state$.tags.get()).toBeNull();
      expect(tagsReader).toHaveBeenCalledTimes(1);
    });

    it('works with push() and remove() on a nested array', () => {
      const state$ = pod({ todo: { items: ['write tests'] } });

      state$.todo.items.push('ship');
      state$.todo.items.remove((item) => item === 'write tests');

      expect(state$.get()).toEqual({ todo: { items: ['ship'] } });
    });
  });

  describe('the length child pod of an array', () => {
    it('reads the current length', () => {
      const tags$ = pod(['a', 'b']);

      expect(tags$.length.get()).toBe(2);
    });

    it('reacts to push()', () => {
      const tags$ = pod(['a']);
      const observedLengths: number[] = [];

      satellite(() => {
        observedLengths.push(tags$.length.get());
      });
      tags$.push('b');

      expect(observedLengths).toEqual([1, 2]);
    });

    it('reacts to remove()', () => {
      const tags$ = pod(['a', 'b']);
      const observedLengths: number[] = [];

      satellite(() => {
        observedLengths.push(tags$.length.get());
      });
      tags$.remove((tag) => tag === 'a');

      expect(observedLengths).toEqual([2, 1]);
    });

    it('reacts to the array being replaced with set()', () => {
      const tags$ = pod(['a']);
      const observedLengths: number[] = [];

      satellite(() => {
        observedLengths.push(tags$.length.get());
      });
      tags$.set(['x', 'y', 'z']);

      expect(observedLengths).toEqual([1, 3]);
    });

    it('reacts to an index write that grows the array', () => {
      const tags$ = pod(['a']);
      const observedLengths: number[] = [];

      satellite(() => {
        observedLengths.push(tags$.length.get());
      });
      tags$[3].set('d');

      expect(observedLengths).toEqual([1, 4]);
      expect(tags$.get()).toHaveLength(4);
    });

    it('does not notify length readers when an index write keeps the length', () => {
      const tags$ = pod(['a', 'b']);
      const lengthReader = vi.fn();

      satellite(() => {
        lengthReader(tags$.length.get());
      });
      tags$[0].set('z');

      expect(lengthReader).toHaveBeenCalledTimes(1);
    });

    it('reacts to an index write on a nested array', () => {
      const state$ = pod({ list: ['a'] });
      const observedLengths: number[] = [];

      satellite(() => {
        observedLengths.push(state$.list.length.get());
      });
      state$.list[1].set('b');

      expect(observedLengths).toEqual([1, 2]);
    });
  });

  describe('Date, Map and Set values', () => {
    it('replaces a Date with set() and notifies readers', () => {
      const launchDate$ = pod(new Date(0));
      const reader = vi.fn();

      satellite(() => {
        reader(launchDate$.get());
      });
      launchDate$.set(new Date(1000));

      expect(launchDate$.get().getTime()).toBe(1000);
      expect(reader).toHaveBeenCalledTimes(2);
    });

    it('replaces a Map with set() and notifies readers', () => {
      const scores$ = pod(new Map([['ada', 1]]));
      const reader = vi.fn();

      satellite(() => {
        reader(scores$.get());
      });
      scores$.set(new Map([['ada', 2]]));

      expect(scores$.get().get('ada')).toBe(2);
      expect(reader).toHaveBeenCalledTimes(2);
    });

    it('replaces a Set with set() and notifies readers', () => {
      const members$ = pod(new Set(['ada']));
      const reader = vi.fn();

      satellite(() => {
        reader(members$.get());
      });
      members$.set(new Set(['ada', 'grace']));

      expect(members$.get().has('grace')).toBe(true);
      expect(reader).toHaveBeenCalledTimes(2);
    });

    it('treats a Map as atomic: a key reached through it is a pod holding undefined', () => {
      const state$ = pod({ scores: new Map([['size', 1]]) });
      // Runtime guard: the types already forbid key access on a Map pod
      const scoresProperties = state$.scores as unknown as Record<string, Pod<unknown>>;

      expect(scoresProperties.size.get()).toBeUndefined();
      expect(scoresProperties.ada.get()).toBeUndefined();
      expect(state$.scores.get().get('size')).toBe(1);
    });

    it('treats a Date as atomic: a method name reached through it is a pod holding undefined', () => {
      const state$ = pod({ launchDate: new Date(0) });
      // Runtime guard: the types already forbid key access on a Date pod
      const launchDateProperties = state$.launchDate as unknown as Record<string, Pod<unknown>>;

      expect(launchDateProperties.getTime.get()).toBeUndefined();
      expect(state$.launchDate.get().getTime()).toBe(0);
    });

    it('treats a Set as atomic: a key reached through it is a pod holding undefined', () => {
      const members$ = pod(new Set(['ada']));
      // Runtime guard: the types already forbid key access on a Set pod
      const membersProperties = members$ as unknown as Record<string, Pod<unknown>>;

      expect(membersProperties.size.get()).toBeUndefined();
      expect(members$.get().has('ada')).toBe(true);
    });

    it('keeps a key pod reached through a Map at undefined after the Map is replaced', () => {
      const scoresMap = new Map([['ada', 1]]);
      const state$ = pod({ scores: scoresMap });
      const scoresProperties = state$.scores as unknown as Record<string, Pod<unknown>>;

      scoresProperties.ada.get();
      state$.scores.set(new Map([['ada', 2]]));

      expect(scoresProperties.ada.get()).toBeUndefined();
      expect(state$.scores.get().get('ada')).toBe(2);
    });

    it('notifies parent readers when a nested Date is replaced', () => {
      const state$ = pod({ launchDate: new Date(0) });
      const rootReader = vi.fn();

      satellite(() => {
        rootReader(state$.get());
      });
      state$.launchDate.set(new Date(5));

      expect(rootReader).toHaveBeenCalledTimes(2);
      expect(state$.get().launchDate.getTime()).toBe(5);
    });
  });

  describe('.onChange()', () => {
    it('receives the new value and the previous value', () => {
      const count$ = pod(1);
      const listener = vi.fn();

      count$.onChange(listener);
      count$.set(2);

      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener).toHaveBeenCalledWith(2, 1);
    });

    it('is not called when it is registered', () => {
      const count$ = pod(1);
      const listener = vi.fn();

      count$.onChange(listener);

      expect(listener).not.toHaveBeenCalled();
    });

    it('fires for a descendant change with the new and old ancestor objects', () => {
      const state$ = pod({ user: { name: 'Grace' } });
      const previousRoot = state$.peek();
      const listener = vi.fn();

      state$.onChange(listener);
      state$.user.name.set('Ada');

      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener.mock.calls[0][0]).toEqual({ user: { name: 'Ada' } });
      expect(listener.mock.calls[0][1]).toBe(previousRoot);
    });

    it('does not fire for a change to a sibling path', () => {
      const state$ = pod({ user: { name: 'Grace' }, theme: 'dark' });
      const listener = vi.fn();

      state$.user.onChange(listener);
      state$.theme.set('light');

      expect(listener).not.toHaveBeenCalled();
    });

    it('fires once per launchPods() with the value from before the launch', () => {
      const state$ = pod({ name: 'Grace', age: 36 });
      const listener = vi.fn();

      state$.onChange(listener);
      launchPods(() => {
        state$.name.set('Ada');
        state$.age.set(37);
      });

      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener).toHaveBeenCalledWith({ name: 'Ada', age: 37 }, { name: 'Grace', age: 36 });
    });

    it('reports the previous value of the latest change on each later call', () => {
      const count$ = pod(1);
      const listener = vi.fn();

      count$.onChange(listener);
      count$.set(2);
      count$.set(3);

      expect(listener).toHaveBeenLastCalledWith(3, 2);
    });

    it('stops firing after unsubscribe is called', () => {
      const count$ = pod(1);
      const listener = vi.fn();

      const [unsubscribe] = count$.onChange(listener);
      unsubscribe();
      count$.set(2);

      expect(listener).not.toHaveBeenCalled();
    });

    it('does not subscribe to pods read inside the listener', () => {
      const count$ = pod(1);
      const other$ = pod('a');
      const listener = vi.fn(() => {
        other$.get();
      });

      count$.onChange(listener);
      count$.set(2);
      other$.set('b');

      expect(listener).toHaveBeenCalledTimes(1);
    });

    it('accepts an { identify } option', () => {
      const count$ = pod(1);
      const listener = vi.fn();

      count$.onChange(listener, { identify: 'Count listener' });
      count$.set(2);

      expect(listener).toHaveBeenCalledWith(2, 1);
    });
  });

  describe('custom comparators', () => {
    it('accepts a comparator function as the second argument', () => {
      const highScore$ = pod(0, (nextValue, previousValue) => nextValue > previousValue);

      highScore$.set(5);
      highScore$.set(3);

      expect(highScore$.get()).toBe(5);
    });

    it('accepts a comparator as the shouldUpdate option', () => {
      const highScore$ = pod(0, {
        shouldUpdate: (nextValue, previousValue) => nextValue > previousValue,
      });

      highScore$.set(5);
      highScore$.set(3);

      expect(highScore$.get()).toBe(5);
    });

    it('calls the comparator with the next and the previous value', () => {
      const shouldUpdate = vi.fn(
        (nextValue: number, previousValue: number) => nextValue !== previousValue,
      );
      const count$ = pod<number>(1, shouldUpdate);

      count$.set(2);

      expect(shouldUpdate).toHaveBeenCalledWith(2, 1);
    });

    it('re-notifies readers of an identical value when the comparator always accepts', () => {
      const count$ = pod(1, () => true);
      const reader = vi.fn();

      satellite(() => {
        reader(count$.get());
      });
      count$.set(1);

      expect(reader).toHaveBeenCalledTimes(2);
    });

    it('does not notify readers when the comparator rejects the update', () => {
      const highScore$ = pod(5, (nextValue, previousValue) => nextValue > previousValue);
      const reader = vi.fn();

      satellite(() => {
        reader(highScore$.get());
      });
      highScore$.set(3);

      expect(reader).toHaveBeenCalledTimes(1);
    });

    it('uses Object.is for child pods regardless of the root comparator', () => {
      const state$ = pod({ count: 0 }, () => true);
      const countReader = vi.fn();

      satellite(() => {
        countReader(state$.count.get());
      });
      state$.count.set(0);

      expect(countReader).toHaveBeenCalledTimes(1);
    });

    it('is not consulted by restore()', () => {
      const rejectEverything = vi.fn(() => false);
      const count$ = pod<number>(0, rejectEverything);

      count$.restore(7);

      expect(count$.get()).toBe(7);
      expect(rejectEverything).not.toHaveBeenCalled();
    });

    it('is not consulted by reset()', () => {
      const onlyIfGreater = vi.fn(
        (nextValue: number, previousValue: number) => nextValue > previousValue,
      );
      const highScore$ = pod<number>(0, onlyIfGreater);
      highScore$.set(5);
      onlyIfGreater.mockClear();

      highScore$.reset();

      expect(highScore$.get()).toBe(0);
      expect(onlyIfGreater).not.toHaveBeenCalled();
    });

    it('is not consulted by hydrate()', () => {
      const rejectEverything = vi.fn(() => false);
      const count$ = pod<number>(0, rejectEverything);

      count$.hydrate(5);

      expect(count$.get()).toBe(5);
      expect(rejectEverything).not.toHaveBeenCalled();
    });
  });

  describe('.readonly()', () => {
    it('reads the same value as the writable pod, including child pods', () => {
      const state$ = pod({ user: { name: 'Grace' } });
      const view$ = state$.readonly();

      expect(view$.get()).toBe(state$.get());
      expect(view$.peek()).toBe(state$.peek());
      expect(view$.user.name.get()).toBe('Grace');
    });

    it('notifies readers of the view when the writable pod changes', () => {
      const state$ = pod({ user: { name: 'Grace' } });
      const view$ = state$.readonly();
      const observedNames: string[] = [];

      satellite(() => {
        observedNames.push(view$.user.name.get());
      });
      state$.user.name.set('Ada');

      expect(observedNames).toEqual(['Grace', 'Ada']);
    });

    it('supports onChange() and snapshot() on the view', () => {
      const state$ = pod({ count: 1 });
      const view$ = state$.readonly();
      const listener = vi.fn();

      view$.onChange(listener);
      state$.count.set(2);

      expect(listener).toHaveBeenCalledWith({ count: 2 }, { count: 1 });
      expect(view$.snapshot()).toEqual({ count: 2 });
    });

    it.each(['set', 'restore', 'reset', 'hydrate', 'readonly'])(
      'has no %s method at runtime',
      (methodName) => {
        const state$ = pod({ user: { name: 'Grace' } });
        // Runtime guard: the ReadonlyPod type already hides these methods
        const viewProperties = state$.readonly() as unknown as Record<string, unknown>;

        expect(viewProperties[methodName]).toBeUndefined();
      },
    );

    it.each(['set', 'restore', 'reset', 'hydrate', 'readonly'])(
      'has no %s method on child pods of the view',
      (methodName) => {
        const state$ = pod({ user: { name: 'Grace' } });
        // Runtime guard: the ReadonlyPod type already hides these methods
        const childViewProperties = state$.readonly().user.name as unknown as Record<
          string,
          unknown
        >;

        expect(childViewProperties[methodName]).toBeUndefined();
      },
    );

    it.each(['push', 'remove'])('has no %s method on an array view', (methodName) => {
      const state$ = pod({ tags: ['a'] });
      // Runtime guard: the ReadonlyPod type already hides these methods
      const tagsViewProperties = state$.readonly().tags as unknown as Record<string, unknown>;

      expect(tagsViewProperties[methodName]).toBeUndefined();
    });

    it('returns the same view on every call', () => {
      const state$ = pod({ user: { name: 'Grace' } });

      expect(state$.readonly()).toBe(state$.readonly());
    });

    it('returns the same child view on every access', () => {
      const state$ = pod({ user: { name: 'Grace' } });
      const view$ = state$.readonly();

      expect(view$.user).toBe(view$.user);
      // Compared with === because a failed toBe() deep-compares, and pods expose endless child keys
      expect(view$.user === (state$.user as unknown)).toBe(false);
    });

    it('works on a pod holding a primitive', () => {
      const count$ = pod(1);
      const view$ = count$.readonly();
      const observedValues: number[] = [];

      satellite(() => {
        observedValues.push(view$.get());
      });
      count$.set(2);

      expect(observedValues).toEqual([1, 2]);
      // Runtime guard: the ReadonlyPod type already hides `set`
      expect((view$ as unknown as Record<string, unknown>).set).toBeUndefined();
    });

    it('works on a child pod', () => {
      const state$ = pod({ user: { name: 'Grace' } });
      const nameView$ = state$.user.name.readonly();

      state$.user.name.set('Ada');

      expect(nameView$.get()).toBe('Ada');
    });
  });

  describe('.snapshot() and .restore()', () => {
    it('deep-copies plain objects and arrays', () => {
      const original = { user: { name: 'Grace' }, tags: [{ label: 'math' }] };
      const state$ = pod(original);

      const savepoint = state$.snapshot();

      expect(savepoint).toEqual(original);
      expect(savepoint).not.toBe(original);
      expect(savepoint.user).not.toBe(original.user);
      expect(savepoint.tags).not.toBe(original.tags);
      expect(savepoint.tags[0]).not.toBe(original.tags[0]);
    });

    it('deep-copies a Map, including its values', () => {
      const original = new Map([['ada', { score: 1 }]]);
      const scores$ = pod(original);

      const savepoint = scores$.snapshot();

      expect(savepoint).toEqual(original);
      expect(savepoint).not.toBe(original);
      expect(savepoint.get('ada')).not.toBe(original.get('ada'));
    });

    it('deep-copies a Set, including its items', () => {
      const originalMember = { name: 'Ada' };
      const members$ = pod(new Set([originalMember]));

      const savepoint = members$.snapshot();
      const [copiedMember] = Array.from(savepoint);

      expect(copiedMember).toEqual(originalMember);
      expect(copiedMember).not.toBe(originalMember);
    });

    it('deep-copies a Date', () => {
      const original = new Date(1000);
      const launchDate$ = pod(original);

      const savepoint = launchDate$.snapshot();

      expect(savepoint.getTime()).toBe(1000);
      expect(savepoint).not.toBe(original);
    });

    it('deep-copies Map, Set and Date nested inside plain objects', () => {
      const original = {
        lookup: new Map([['key', { value: 1 }]]),
        members: new Set(['ada']),
        createdAt: new Date(0),
      };
      const state$ = pod(original);

      const savepoint = state$.snapshot();

      expect(savepoint).toEqual(original);
      expect(savepoint.lookup).not.toBe(original.lookup);
      expect(savepoint.members).not.toBe(original.members);
      expect(savepoint.createdAt).not.toBe(original.createdAt);
    });

    it('deep-copies both the keys and the values of a Map', () => {
      const originalKey = { id: 1 };
      const originalValue = { score: 1 };
      const scores$ = pod(new Map([[originalKey, originalValue]]));

      const savepoint = scores$.snapshot();
      const [[copiedKey, copiedValue]] = Array.from(savepoint);

      expect(copiedKey).toEqual(originalKey);
      expect(copiedKey).not.toBe(originalKey);
      expect(copiedValue).toEqual(originalValue);
      expect(copiedValue).not.toBe(originalValue);
    });

    it('deep-copies Dates nested inside arrays and Maps', () => {
      const originalDate = new Date(5000);
      const original = { history: [originalDate], byName: new Map([['ada', originalDate]]) };
      const state$ = pod(original);

      const savepoint = state$.snapshot();

      expect(savepoint.history[0].getTime()).toBe(5000);
      expect(savepoint.history[0]).not.toBe(originalDate);
      expect(savepoint.byName.get('ada')?.getTime()).toBe(5000);
      expect(savepoint.byName.get('ada')).not.toBe(originalDate);
    });

    it('copies an invalid Date as another invalid Date', () => {
      const original = new Date('not a date');
      const launchDate$ = pod(original);

      const savepoint = launchDate$.snapshot();

      expect(savepoint).toBeInstanceOf(Date);
      expect(savepoint).not.toBe(original);
      expect(Number.isNaN(savepoint.getTime())).toBe(true);
    });

    it('deep-copies a Set of objects nested inside an array', () => {
      const originalMember = { name: 'Ada' };
      const state$ = pod({ teams: [new Set([originalMember])] });

      const savepoint = state$.snapshot();
      const [copiedMember] = Array.from(savepoint.teams[0]);

      expect(copiedMember).toEqual(originalMember);
      expect(copiedMember).not.toBe(originalMember);
    });

    it('keeps class instances by reference', () => {
      class Coordinates {
        constructor(readonly latitude: number) {}
      }
      const origin = new Coordinates(51);
      const location$ = pod({ origin });

      const savepoint = location$.snapshot();

      expect(savepoint.origin).toBe(origin);
    });

    it('returns a primitive value as is', () => {
      const count$ = pod(3);

      expect(count$.snapshot()).toBe(3);
    });

    it('rolls back to a snapshot with restore()', () => {
      const profile$ = pod({ username: 'rocket_dev', bio: 'Building fast apps' });
      const savepoint = profile$.snapshot();

      profile$.username.set('new_handle');
      profile$.restore(savepoint);

      expect(profile$.get()).toEqual({ username: 'rocket_dev', bio: 'Building fast apps' });
      expect(profile$.username.get()).toBe('rocket_dev');
    });

    it('is not affected by later changes to the pod', () => {
      const profile$ = pod({ username: 'rocket_dev' });
      const savepoint = profile$.snapshot();

      profile$.username.set('new_handle');

      expect(savepoint).toEqual({ username: 'rocket_dev' });
    });

    it('does not notify readers when restore() receives the current value', () => {
      const profile$ = pod({ username: 'rocket_dev' });
      const reader = vi.fn();

      satellite(() => {
        reader(profile$.get());
      });
      profile$.restore(profile$.peek());

      expect(reader).toHaveBeenCalledTimes(1);
    });
  });

  describe('.reset()', () => {
    it('returns a root pod to the exact value it was created with', () => {
      const initialState = { user: { name: 'Grace' } };
      const state$ = pod(initialState);

      state$.user.name.set('Ada');
      state$.reset();

      expect(state$.get()).toBe(initialState);
    });

    it('returns a child pod to its creation-time value without touching siblings', () => {
      const state$ = pod({ user: { name: 'Grace' }, theme: 'dark' });

      state$.user.name.set('Ada');
      state$.theme.set('light');
      state$.user.reset();

      expect(state$.get()).toEqual({ user: { name: 'Grace' }, theme: 'light' });
    });

    it('notifies readers once when a root is reset', () => {
      const count$ = pod(1);
      const reader = vi.fn();
      count$.set(2);

      satellite(() => {
        reader(count$.get());
      });
      count$.reset();

      expect(reader).toHaveBeenCalledTimes(2);
      expect(reader).toHaveBeenLastCalledWith(1);
    });

    it('does nothing when the pod still holds its creation-time value', () => {
      const state$ = pod({ user: { name: 'Grace' } });
      const reader = vi.fn();

      satellite(() => {
        reader(state$.user.get());
      });
      state$.reset();
      state$.user.reset();

      expect(reader).toHaveBeenCalledTimes(1);
    });
  });

  describe('.hydrate()', () => {
    it('loads an externally sourced value', () => {
      const appState$ = pod({ selected: 1, theme: 'dark' });

      appState$.hydrate({ selected: 2, theme: 'light' });

      expect(appState$.get()).toEqual({ selected: 2, theme: 'light' });
      expect(appState$.theme.get()).toBe('light');
    });

    it('wakes a satellite reading several changed children only once', () => {
      const appState$ = pod({ selected: 1, theme: 'dark' });
      const reader = vi.fn();

      satellite(() => {
        reader(appState$.selected.get(), appState$.theme.get());
      });
      appState$.hydrate({ selected: 2, theme: 'light' });

      expect(reader).toHaveBeenCalledTimes(2);
      expect(reader).toHaveBeenLastCalledWith(2, 'light');
    });

    it('does nothing when given the current value', () => {
      const appState$ = pod({ selected: 1 });
      const reader = vi.fn();

      satellite(() => {
        reader(appState$.get());
      });
      appState$.hydrate(appState$.peek());

      expect(reader).toHaveBeenCalledTimes(1);
    });
  });

  describe('options', () => {
    it('accepts an { identify } label', () => {
      const count$ = pod(0, { identify: 'Counter' });

      count$.set(1);

      expect(count$.get()).toBe(1);
    });

    it('exposes a read-only isHydrated pod when created with persist', () => {
      const storage = createMemoryStorage();

      const settings$ = pod({ theme: 'dark' }, { persist: persist({ key: 'settings', storage }) });

      expect(settings$.isHydrated.get()).toBe(true);
      // Runtime guard: the ReadonlyPod type already hides `set`
      expect((settings$.isHydrated as unknown as Record<string, unknown>).set).toBeUndefined();
    });
  });

  describe('pod(compute)', () => {
    it('creates a computed pod whose value is derived from other pods', () => {
      const subtotal$ = pod(100);

      const total$ = pod(() => subtotal$.get() * 2);

      expect(total$.get()).toBe(200);
    });

    it('creates a computed pod that follows its dependencies', () => {
      const subtotal$ = pod(100);
      const total$ = pod(() => subtotal$.get() * 2);

      subtotal$.set(5);

      expect(total$.get()).toBe(10);
    });

    it('ignores a pod the computed pod no longer reads', () => {
      const useFirst$ = pod(true);
      const first$ = pod('first');
      const second$ = pod('second');
      const chosen$ = pod(() => (useFirst$.get() ? first$.get() : second$.get()));

      expect(chosen$.get()).toBe('first');
      useFirst$.set(false);
      expect(chosen$.get()).toBe('second');
      first$.set('changed');

      expect(chosen$.get()).toBe('second');
    });
  });
});
