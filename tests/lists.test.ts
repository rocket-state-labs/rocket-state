import { describe, it, expect, vi, afterEach } from 'vitest';
import { pod, satellite, restorePods } from '../src';
import { getPodNode } from '../src/handle';

interface Todo {
  title: string;
}

/** Fresh item objects for every test, so no test shares state with another. */
function createTodos(...titles: string[]): Todo[] {
  return titles.map((title) => ({ title }));
}

/**
 * Pod handles are compared with `===` inside `toBe(true)`: a failed `toBe()` on a
 * Proxy pod deep-compares it, and pods expose endless child keys.
 */
describe('list item pods following their items', () => {
  afterEach(() => {
    restorePods();
  });

  describe('removing an item from the middle', () => {
    it('keeps the same pod for each surviving item, at its new index', () => {
      const [first, second, third, fourth] = createTodos('a', 'b', 'c', 'd');
      const todos$ = pod([first, second, third, fourth]);
      const firstTodo$ = todos$[0];
      const thirdTodo$ = todos$[2];
      const fourthTodo$ = todos$[3];
      todos$[1].get();

      todos$.remove((todo) => todo === second);

      expect(todos$[0] === firstTodo$).toBe(true);
      expect(todos$[1] === thirdTodo$).toBe(true);
      expect(todos$[2] === fourthTodo$).toBe(true);
      expect(thirdTodo$.get()).toBe(third);
      expect(fourthTodo$.get()).toBe(fourth);
    });

    it('re-keys the node of a moved item to its new index', () => {
      const [first, second, third] = createTodos('a', 'b', 'c');
      const todos$ = pod([first, second, third]);
      const thirdTodo$ = todos$[2];
      todos$[1].get();

      todos$.remove((todo) => todo === second);

      expect(getPodNode(thirdTodo$).keyInParent).toBe(1);
      expect(getPodNode(thirdTodo$).parent).toBe(getPodNode(todos$));
    });

    it('does not re-run satellites reading a surviving item', () => {
      const [first, second, third] = createTodos('a', 'b', 'c');
      const todos$ = pod([first, second, third]);
      const firstTodo$ = todos$[0];
      const thirdTodo$ = todos$[2];
      const firstReader = vi.fn();
      const thirdReader = vi.fn();
      const thirdTitleReader = vi.fn();
      todos$[1].get();

      satellite(() => {
        firstReader(firstTodo$.get());
      });
      satellite(() => {
        thirdReader(thirdTodo$.get());
      });
      satellite(() => {
        thirdTitleReader(thirdTodo$.title.get());
      });
      todos$.remove((todo) => todo === second);

      expect(firstReader).toHaveBeenCalledTimes(1);
      expect(thirdReader).toHaveBeenCalledTimes(1);
      expect(thirdTitleReader).toHaveBeenCalledTimes(1);
    });

    it('does not call onChange listeners of surviving items', () => {
      const [first, second, third] = createTodos('a', 'b', 'c');
      const todos$ = pod([first, second, third]);
      const firstListener = vi.fn();
      const thirdListener = vi.fn();
      todos$[1].get();

      todos$[0].onChange(firstListener);
      todos$[2].onChange(thirdListener);
      todos$.remove((todo) => todo === second);

      expect(firstListener).not.toHaveBeenCalled();
      expect(thirdListener).not.toHaveBeenCalled();
    });

    it('notifies readers of the length once', () => {
      const [first, second, third] = createTodos('a', 'b', 'c');
      const todos$ = pod([first, second, third]);
      const lengthReader = vi.fn();
      todos$[2].get();

      satellite(() => {
        lengthReader(todos$.length.get());
      });
      todos$.remove((todo) => todo === second);

      expect(lengthReader).toHaveBeenCalledTimes(2);
      expect(lengthReader).toHaveBeenLastCalledWith(2);
    });

    it('notifies readers of the whole list once', () => {
      const [first, second, third] = createTodos('a', 'b', 'c');
      const todos$ = pod([first, second, third]);
      const listReader = vi.fn();
      todos$[2].get();

      satellite(() => {
        listReader(todos$.get());
      });
      todos$.remove((todo) => todo === second);

      expect(listReader).toHaveBeenCalledTimes(2);
      expect(listReader).toHaveBeenLastCalledWith([first, third]);
    });

    it('writes through a moved item pod into the item’s new index', () => {
      const [first, second, third] = createTodos('a', 'b', 'c');
      const todos$ = pod([first, second, third]);
      const thirdTodo$ = todos$[2];
      todos$[1].get();

      todos$.remove((todo) => todo === second);
      thirdTodo$.title.set('c, edited');

      expect(todos$.get()).toEqual([{ title: 'a' }, { title: 'c, edited' }]);
      expect(todos$[1].title.get()).toBe('c, edited');
    });

    it('moves the pods of items whose neighbours have no pod', () => {
      const [first, second, third, fourth, fifth] = createTodos('a', 'b', 'c', 'd', 'e');
      const todos$ = pod([first, second, third, fourth, fifth]);
      const secondTodo$ = todos$[1];
      const fifthTodo$ = todos$[4];

      todos$.remove((todo) => todo === first);

      expect(todos$[0] === secondTodo$).toBe(true);
      expect(todos$[3] === fifthTodo$).toBe(true);
      expect(todos$[1].get()).toBe(third);
      expect(todos$[2].get()).toBe(fourth);
    });
  });

  describe('inserting items', () => {
    it('moves every existing item pod one index along after an insertion at the front', () => {
      const [first, second, inserted] = createTodos('a', 'b', 'new');
      const todos$ = pod([first, second]);
      const firstTodo$ = todos$[0];
      const secondTodo$ = todos$[1];

      todos$.set([inserted, ...todos$.peek()]);

      expect(todos$[1] === firstTodo$).toBe(true);
      expect(todos$[2] === secondTodo$).toBe(true);
      expect(todos$[0].get()).toBe(inserted);
    });

    it('does not notify readers of the existing items after an insertion at the front', () => {
      const [first, second, inserted] = createTodos('a', 'b', 'new');
      const todos$ = pod([first, second]);
      const firstReader = vi.fn();
      const secondReader = vi.fn();
      const firstTodo$ = todos$[0];
      const secondTodo$ = todos$[1];

      satellite(() => {
        firstReader(firstTodo$.get());
      });
      satellite(() => {
        secondReader(secondTodo$.title.get());
      });
      todos$.set([inserted, ...todos$.peek()]);

      expect(firstReader).toHaveBeenCalledTimes(1);
      expect(secondReader).toHaveBeenCalledTimes(1);
    });

    it('moves only the item pods after an insertion in the middle', () => {
      const [first, second, third, inserted] = createTodos('a', 'b', 'c', 'new');
      const todos$ = pod([first, second, third]);
      const firstTodo$ = todos$[0];
      const secondTodo$ = todos$[1];
      const thirdTodo$ = todos$[2];

      todos$.set([first, inserted, second, third]);

      expect(todos$[0] === firstTodo$).toBe(true);
      expect(todos$[2] === secondTodo$).toBe(true);
      expect(todos$[3] === thirdTodo$).toBe(true);
      expect(getPodNode(firstTodo$).keyInParent).toBe(0);
      expect(todos$[1].get()).toBe(inserted);
    });
  });

  describe('appending and truncating', () => {
    it('keeps every item pod at its index after push()', () => {
      const [first, second, appended] = createTodos('a', 'b', 'new');
      const todos$ = pod([first, second]);
      const firstTodo$ = todos$[0];
      const secondTodo$ = todos$[1];
      const secondReader = vi.fn();

      satellite(() => {
        secondReader(secondTodo$.get());
      });
      todos$.push(appended);

      expect(todos$[0] === firstTodo$).toBe(true);
      expect(todos$[1] === secondTodo$).toBe(true);
      expect(todos$[2].get()).toBe(appended);
      expect(secondReader).toHaveBeenCalledTimes(1);
    });

    it('keeps every item pod at its index after set() with a longer array', () => {
      const [first, second, appended] = createTodos('a', 'b', 'new');
      const todos$ = pod([first, second]);
      const firstTodo$ = todos$[0];
      const firstReader = vi.fn();

      satellite(() => {
        firstReader(firstTodo$.title.get());
      });
      todos$.set(todos$.peek().concat(appended));

      expect(todos$[0] === firstTodo$).toBe(true);
      expect(getPodNode(firstTodo$).keyInParent).toBe(0);
      expect(firstReader).toHaveBeenCalledTimes(1);
    });

    it('keeps the surviving item pods at their index after a truncation', () => {
      const [first, second, third] = createTodos('a', 'b', 'c');
      const todos$ = pod([first, second, third]);
      const firstTodo$ = todos$[0];
      const secondTodo$ = todos$[1];
      const secondReader = vi.fn();
      todos$[2].get();

      satellite(() => {
        secondReader(secondTodo$.get());
      });
      todos$.set(todos$.peek().slice(0, 2));

      expect(todos$[0] === firstTodo$).toBe(true);
      expect(todos$[1] === secondTodo$).toBe(true);
      expect(secondReader).toHaveBeenCalledTimes(1);
    });

    it('detaches the pod of a truncated item', () => {
      const [first, second, third] = createTodos('a', 'b', 'c');
      const todos$ = pod([first, second, third]);
      const thirdTodo$ = todos$[2];

      todos$.set(todos$.peek().slice(0, 2));

      expect(thirdTodo$.get()).toBeUndefined();
      expect(getPodNode(thirdTodo$).parent).toBeUndefined();
    });

    it('re-keys nothing on a pure append', () => {
      const [first, second, appended] = createTodos('a', 'b', 'new');
      const todos$ = pod([first, second]);
      todos$[0].get();
      const itemNodesBeforeAppend = getPodNode(todos$).itemNodes;

      todos$.push(appended);

      // The fast path keeps the very same list of item nodes
      expect(getPodNode(todos$).itemNodes).toBe(itemNodesBeforeAppend);
    });
  });

  describe('the pod of a removed item', () => {
    it('reads undefined', () => {
      const [first, second, third] = createTodos('a', 'b', 'c');
      const todos$ = pod([first, second, third]);
      const removedTodo$ = todos$[1];
      todos$[2].get();

      todos$.remove((todo) => todo === second);

      expect(removedTodo$.get()).toBeUndefined();
    });

    it('notifies its readers once', () => {
      const [first, second, third] = createTodos('a', 'b', 'c');
      const todos$ = pod([first, second, third]);
      const removedReader = vi.fn();
      const removedTodo$ = todos$[1];
      todos$[2].get();

      satellite(() => {
        removedReader(removedTodo$.get());
      });
      todos$.remove((todo) => todo === second);

      expect(removedReader).toHaveBeenCalledTimes(2);
      expect(removedReader).toHaveBeenLastCalledWith(undefined);
    });

    it('is detached from the list', () => {
      const [first, second, third] = createTodos('a', 'b', 'c');
      const todos$ = pod([first, second, third]);
      const removedTodo$ = todos$[1];
      todos$[2].get();

      todos$.remove((todo) => todo === second);

      expect(getPodNode(removedTodo$).parent).toBeUndefined();
      expect(todos$[1] === removedTodo$).toBe(false);
    });

    it('makes the child pods of the removed item read undefined and notifies their readers once', () => {
      const [first, second, third] = createTodos('a', 'b', 'c');
      const todos$ = pod([first, second, third]);
      const titleReader = vi.fn();
      const removedTitle$ = todos$[1].title;
      todos$[2].get();

      satellite(() => {
        titleReader(removedTitle$.get());
      });
      todos$.remove((todo) => todo === second);

      expect(removedTitle$.get()).toBeUndefined();
      expect(titleReader).toHaveBeenCalledTimes(2);
      expect(titleReader).toHaveBeenLastCalledWith(undefined);
    });

    it('changes only itself, never the list, when it is set later', () => {
      const [first, second, third, replacement] = createTodos('a', 'b', 'c', 'replacement');
      const todos$ = pod([first, second, third]);
      const listReader = vi.fn();
      const removedTodo$ = todos$[1];
      todos$[2].get();

      todos$.remove((todo) => todo === second);
      const listAfterRemoval = todos$.peek();
      satellite(() => {
        listReader(todos$.get());
      });
      removedTodo$.set(replacement);

      expect(removedTodo$.get()).toBe(replacement);
      expect(todos$.peek()).toBe(listAfterRemoval);
      expect(listReader).toHaveBeenCalledTimes(1);
    });

    it('keeps a value set on it later through a bare restorePods()', () => {
      const [first, second, third, replacement] = createTodos('a', 'b', 'c', 'replacement');
      const todos$ = pod([first, second, third]);
      const removedTodo$ = todos$[1];
      const thirdTodo$ = todos$[2];

      todos$.remove((todo) => todo === second);
      removedTodo$.set(replacement);
      restorePods();

      expect(removedTodo$.get()).toBe(replacement);
      // The list itself is restored, and the surviving item's pod is back at its old index
      expect(todos$.get()).toEqual([first, second, third]);
      expect(todos$[2] === thirdTodo$).toBe(true);
      expect(todos$[1] === removedTodo$).toBe(false);
    });

    it('is not restorable, like every child node', () => {
      const [first, second, third] = createTodos('a', 'b', 'c');
      const todos$ = pod([first, second, third]);
      const removedTodo$ = todos$[1];
      todos$[2].get();

      todos$.remove((todo) => todo === second);

      expect(getPodNode(removedTodo$).modifiedReference).toBeUndefined();
    });
  });

  describe('a removed item whose index nobody takes over', () => {
    it('detaches the pod of a removed last item and notifies its readers once', () => {
      const [first, second, third] = createTodos('a', 'b', 'c');
      const todos$ = pod([first, second, third]);
      const lastTodo$ = todos$[2];
      const lastReader = vi.fn();

      satellite(() => {
        lastReader(lastTodo$.get());
      });
      todos$.remove((todo) => todo === third);

      expect(lastTodo$.get()).toBeUndefined();
      expect(getPodNode(lastTodo$).parent).toBeUndefined();
      expect(lastReader).toHaveBeenCalledTimes(2);
      expect(lastReader).toHaveBeenLastCalledWith(undefined);
    });

    it('never reuses the pod of a removed last item for the next item pushed at its index', () => {
      const [first, second, third, appended] = createTodos('a', 'b', 'c', 'new');
      const todos$ = pod([first, second, third]);
      const lastTodo$ = todos$[2];

      todos$.remove((todo) => todo === third);
      todos$.push(appended);

      expect(lastTodo$.get()).toBeUndefined();
      expect(todos$[2] === lastTodo$).toBe(false);
      expect(todos$[2].get()).toBe(appended);
    });

    it('changes only the detached pod of a removed last item when it is set later', () => {
      const [first, second, replacement] = createTodos('a', 'b', 'replacement');
      const todos$ = pod([first, second]);
      const lastTodo$ = todos$[1];
      const listReader = vi.fn();

      todos$.remove((todo) => todo === second);
      satellite(() => {
        listReader(todos$.get());
      });
      lastTodo$.set(replacement);

      expect(lastTodo$.get()).toBe(replacement);
      expect(todos$.get()).toEqual([first]);
      expect(listReader).toHaveBeenCalledTimes(1);
    });

    it('detaches the pod of a removed item whose successor has no pod yet', () => {
      const [first, second, third] = createTodos('a', 'b', 'c');
      const todos$ = pod([first, second, third]);
      const secondTodo$ = todos$[1];
      const secondReader = vi.fn();

      satellite(() => {
        secondReader(secondTodo$.get());
      });
      todos$.remove((todo) => todo === second);

      expect(secondTodo$.get()).toBeUndefined();
      expect(getPodNode(secondTodo$).parent).toBeUndefined();
      expect(secondReader).toHaveBeenCalledTimes(2);
      expect(todos$[1] === secondTodo$).toBe(false);
      expect(todos$[1].get()).toBe(third);
    });
  });

  describe('clearing a list', () => {
    it('detaches the pod of every object item', () => {
      const [first, second] = createTodos('a', 'b');
      const todos$ = pod([first, second]);
      const firstTodo$ = todos$[0];
      const secondTodo$ = todos$[1];

      todos$.set([]);

      expect(firstTodo$.get()).toBeUndefined();
      expect(secondTodo$.get()).toBeUndefined();
      expect(getPodNode(firstTodo$).parent).toBeUndefined();
      expect(getPodNode(secondTodo$).parent).toBeUndefined();
    });

    it('keeps no item nodes among the list’s children', () => {
      const [first, second] = createTodos('a', 'b');
      const todos$ = pod([first, second]);
      todos$[0].get();
      todos$[1].get();

      todos$.set([]);

      expect(getPodNode(todos$).itemNodes).toEqual([]);
      expect(getPodNode(todos$).namedChildren).toBeUndefined();
    });

    it('gives items pushed after a clear fresh pods', () => {
      const [first, appended] = createTodos('a', 'new');
      const todos$ = pod([first]);
      const firstTodo$ = todos$[0];

      todos$.set([]);
      todos$.push(appended);

      expect(todos$[0] === firstTodo$).toBe(false);
      expect(todos$[0].get()).toBe(appended);
      expect(firstTodo$.get()).toBeUndefined();
    });
  });

  describe('lists of primitives', () => {
    it('keeps index pods positional when an item is removed', () => {
      const letters$ = pod(['a', 'b', 'c']);
      const firstLetter$ = letters$[0];
      const lastLetter$ = letters$[2];

      letters$.remove((letter) => letter === 'a');

      expect(letters$[0] === firstLetter$).toBe(true);
      expect(firstLetter$.get()).toBe('b');
      expect(lastLetter$.get()).toBeUndefined();
    });

    it('notifies the readers of every index whose value changed', () => {
      const letters$ = pod(['a', 'b', 'c']);
      const firstReader = vi.fn();
      const secondReader = vi.fn();

      satellite(() => {
        firstReader(letters$[0].get());
      });
      satellite(() => {
        secondReader(letters$[1].get());
      });
      letters$.remove((letter) => letter === 'a');

      expect(firstReader).toHaveBeenLastCalledWith('b');
      expect(secondReader).toHaveBeenLastCalledWith('c');
    });
  });

  describe('the same object appearing twice', () => {
    it('lets the first pod follow the object and detaches the other one', () => {
      const [removed, shared] = createTodos('removed', 'shared');
      const todos$ = pod([removed, shared, shared]);
      const firstSharedTodo$ = todos$[1];
      const secondSharedTodo$ = todos$[2];

      todos$.remove((todo) => todo === removed);

      expect(todos$[0] === firstSharedTodo$).toBe(true);
      expect(getPodNode(secondSharedTodo$).parent).toBeUndefined();
      expect(secondSharedTodo$.get()).toBeUndefined();
      expect(todos$[1] === secondSharedTodo$).toBe(false);
      expect(todos$[1].get()).toBe(shared);
    });

    it('reads the correct value at every index after a removal elsewhere', () => {
      const [removed, shared] = createTodos('removed', 'shared');
      const todos$ = pod([removed, shared, shared]);
      const removedTodo$ = todos$[0];
      todos$[1].get();
      todos$[2].get();

      todos$.remove((todo) => todo === removed);

      expect(todos$.get()).toEqual([shared, shared]);
      expect(todos$[0].get()).toBe(shared);
      expect(todos$[1].get()).toBe(shared);
      expect(todos$[0] === todos$[1]).toBe(false);
      expect(removedTodo$.get()).toBeUndefined();
    });

    it('keeps one pod per index, so writing one occurrence changes only that index', () => {
      const [removed, shared] = createTodos('removed', 'shared');
      const todos$ = pod([removed, shared, shared]);
      todos$[1].get();
      todos$[2].get();

      todos$.remove((todo) => todo === removed);
      todos$[0].title.set('first copy');

      expect(todos$.get()).toEqual([{ title: 'first copy' }, { title: 'shared' }]);
      expect(todos$[1].get()).toBe(shared);
    });
  });

  describe('mixed lists', () => {
    it('moves object items while primitive and null items stay positional', () => {
      const [removed, kept] = createTodos('removed', 'kept');
      const entries$ = pod<Array<Todo | string | null>>([removed, kept, 'text', null]);
      const keptEntry$ = entries$[1];
      const textEntry$ = entries$[2];
      const nullEntry$ = entries$[3];
      entries$[0].get();

      entries$.remove((entry) => entry === removed);

      expect(entries$[0] === keptEntry$).toBe(true);
      // Same node at the same index; its handle became a Proxy because the node now holds null
      expect(getPodNode(entries$[2])).toBe(getPodNode(textEntry$));
      expect(getPodNode(textEntry$).parent).toBe(getPodNode(entries$));
      expect(entries$[3] === nullEntry$).toBe(true);
      expect(textEntry$.get()).toBeNull();
      expect(nullEntry$.get()).toBeUndefined();
      expect(entries$[1].get()).toBe('text');
    });

    it('detaches the pod of a primitive item when an object’s pod moves onto its index', () => {
      const [removed, moved] = createTodos('removed', 'moved');
      const entries$ = pod<Array<Todo | string>>([removed, 'text', moved]);
      const textEntry$ = entries$[1];
      const movedEntry$ = entries$[2];
      entries$[0].get();

      entries$.remove((entry) => entry === removed);

      // An index can have only one pod: the moved object's pod owns index 1 now
      expect(getPodNode(textEntry$).parent).toBeUndefined();
      expect(textEntry$.get()).toBeUndefined();
      expect(entries$[1] === movedEntry$).toBe(true);
      expect(entries$[0].get()).toBe('text');
      expect(entries$[1].get()).toBe(moved);
    });

    it('keeps a null item positional when no object’s pod moves onto its index', () => {
      const [removed, kept] = createTodos('removed', 'kept');
      const entries$ = pod<Array<Todo | null>>([kept, removed, null]);
      const nullEntry$ = entries$[2];
      entries$[1].get();

      entries$.remove((entry) => entry === removed);

      expect(entries$[2] === nullEntry$).toBe(true);
      expect(getPodNode(nullEntry$).parent).toBe(getPodNode(entries$));
      expect(nullEntry$.get()).toBeUndefined();
      expect(entries$[1].get()).toBeNull();
    });

    it('detaches the pod of a removed object whose index another object takes', () => {
      const [removed, kept] = createTodos('removed', 'kept');
      const entries$ = pod<Array<Todo | string | null>>([removed, kept, 'text', null]);
      const removedEntry$ = entries$[0];
      entries$[1].get();

      entries$.remove((entry) => entry === removed);

      expect(removedEntry$.get()).toBeUndefined();
      expect(getPodNode(removedEntry$).parent).toBeUndefined();
    });
  });

  describe('same-length replacements', () => {
    it('keeps item pods positional when two items are swapped', () => {
      const [first, second, third] = createTodos('a', 'b', 'c');
      const todos$ = pod([first, second, third]);
      const secondTodo$ = todos$[1];
      const thirdTodo$ = todos$[2];

      todos$.set([first, third, second]);

      expect(todos$[1] === secondTodo$).toBe(true);
      expect(secondTodo$.get()).toBe(third);
      expect(thirdTodo$.get()).toBe(second);
    });

    it('notifies exactly the two swapped positions', () => {
      const [first, second, third] = createTodos('a', 'b', 'c');
      const todos$ = pod([first, second, third]);
      const positionReaders = [vi.fn(), vi.fn(), vi.fn()];

      positionReaders.forEach((positionReader, index) => {
        satellite(() => {
          positionReader(todos$[index].get());
        });
      });
      todos$.set([first, third, second]);

      expect(positionReaders[0]).toHaveBeenCalledTimes(1);
      expect(positionReaders[1]).toHaveBeenCalledTimes(2);
      expect(positionReaders[2]).toHaveBeenCalledTimes(2);
    });

    it('keeps item pods positional when the list is replaced by a whole new array', () => {
      const [first, second, nextFirst, nextSecond] = createTodos('a', 'b', 'x', 'y');
      const todos$ = pod([first, second]);
      const firstTodo$ = todos$[0];

      todos$.set([nextFirst, nextSecond]);

      expect(todos$[0] === firstTodo$).toBe(true);
      expect(firstTodo$.get()).toBe(nextFirst);
    });
  });

  describe('nested lists', () => {
    it('moves item pods inside a nested list when an item is removed from it', () => {
      const [first, second, third] = createTodos('a', 'b', 'c');
      const state$ = pod({ groups: [{ items: [first, second, third] }] });
      const thirdItem$ = state$.groups[0].items[2];
      const thirdReader = vi.fn();
      state$.groups[0].items[1].get();

      satellite(() => {
        thirdReader(thirdItem$.title.get());
      });
      state$.groups[0].items.remove((item) => item === second);

      expect(state$.groups[0].items[1] === thirdItem$).toBe(true);
      expect(thirdReader).toHaveBeenCalledTimes(1);
      expect(state$.get()).toEqual({ groups: [{ items: [first, third] }] });
    });

    it('moves nested item pods when the root receives a value with a shorter nested list', () => {
      const [first, second, third] = createTodos('a', 'b', 'c');
      const state$ = pod({ groups: [{ items: [first, second, third] }] });
      const thirdItem$ = state$.groups[0].items[2];
      const removedItem$ = state$.groups[0].items[1];

      state$.set({ groups: [{ items: [first, third] }] });

      expect(state$.groups[0].items[1] === thirdItem$).toBe(true);
      expect(thirdItem$.get()).toBe(third);
      expect(removedItem$.get()).toBeUndefined();
    });
  });

  describe('reading an item by position inside a tracked context', () => {
    it('re-runs a satellite reading the first position after an insertion at the front', () => {
      const [first, second, inserted] = createTodos('a', 'b', 'new');
      const todos$ = pod([first, second]);
      const seenTitles: Array<string | undefined> = [];

      satellite(() => {
        seenTitles.push(todos$[0].get()?.title);
      });
      todos$.set([inserted, ...todos$.peek()]);

      expect(seenTitles).toEqual(['a', 'new']);
    });

    it('re-runs a satellite reading a position that a middle removal left empty', () => {
      const [first, second, third] = createTodos('a', 'b', 'c');
      const todos$ = pod([first, second, third]);
      const thirdPositionReader = vi.fn();
      todos$[1].get();

      satellite(() => {
        thirdPositionReader(todos$[2].get());
      });
      todos$.remove((todo) => todo === second);

      expect(thirdPositionReader).toHaveBeenCalledTimes(2);
      expect(thirdPositionReader).toHaveBeenLastCalledWith(undefined);
    });

    it('re-runs a satellite reading a surviving position after a middle removal', () => {
      const [first, second, third] = createTodos('a', 'b', 'c');
      const todos$ = pod([first, second, third]);
      const secondPositionReader = vi.fn();

      satellite(() => {
        secondPositionReader(todos$[1].get());
      });
      todos$.remove((todo) => todo === second);

      expect(secondPositionReader).toHaveBeenLastCalledWith(third);
    });

    it('re-runs a satellite reading a truncated position', () => {
      const [first, second, third] = createTodos('a', 'b', 'c');
      const todos$ = pod([first, second, third]);
      const lastPositionReader = vi.fn();

      satellite(() => {
        lastPositionReader(todos$[2].get());
      });
      todos$.set(todos$.peek().slice(0, 2));

      expect(lastPositionReader).toHaveBeenCalledTimes(2);
      expect(lastPositionReader).toHaveBeenLastCalledWith(undefined);
    });

    it('recomputes a computed pod reading by position after an insertion at the front', () => {
      const [first, second, inserted] = createTodos('a', 'b', 'new');
      const todos$ = pod([first, second]);
      const firstTitle$ = pod(() => todos$[0].get()?.title);
      const seenTitles: Array<string | undefined> = [];

      satellite(() => {
        seenTitles.push(firstTitle$.get());
      });
      todos$.set([inserted, ...todos$.peek()]);

      expect(seenTitles).toEqual(['a', 'new']);
      expect(firstTitle$.peek()).toBe('new');
    });

    it('recomputes an unobserved computed pod reading by position on its next read', () => {
      const [first, second, third] = createTodos('a', 'b', 'c');
      const todos$ = pod([first, second, third]);
      const lastTitle$ = pod(() => todos$[2].get()?.title);
      todos$[1].get();

      expect(lastTitle$.get()).toBe('c');
      todos$.remove((todo) => todo === second);

      expect(lastTitle$.get()).toBeUndefined();
    });

    it('re-runs a satellite reading by position through a read-only view', () => {
      const [first, second, inserted] = createTodos('a', 'b', 'new');
      const todos$ = pod([first, second]);
      const view$ = todos$.readonly();
      const seenTitles: Array<string | undefined> = [];

      satellite(() => {
        seenTitles.push(view$[0].get()?.title);
      });
      todos$.set([inserted, ...todos$.peek()]);

      expect(seenTitles).toEqual(['a', 'new']);
    });

    it('re-runs a satellite reading by position through a nested path', () => {
      const [first, second, inserted] = createTodos('a', 'b', 'new');
      const state$ = pod({ todos: [first, second] });
      const seenTitles: Array<string | undefined> = [];

      satellite(() => {
        seenTitles.push(state$.todos[0].get()?.title);
      });
      state$.todos.set([inserted, ...state$.todos.peek()]);

      expect(seenTitles).toEqual(['a', 'new']);
    });

    it('makes the reading satellite depend on the length of the list', () => {
      const [first] = createTodos('a');
      const todos$ = pod([first]);

      satellite(() => {
        todos$[0].get();
      });

      expect(getPodNode(todos$).namedChildren?.has('length')).toBe(true);
      expect(getPodNode(todos$.length).subscribers).toBeDefined();
    });

    it('does not create the length pod when an item is accessed outside tracking', () => {
      const [first] = createTodos('a');
      const todos$ = pod([first]);

      todos$[0].get();

      expect(getPodNode(todos$).namedChildren).toBeUndefined();
    });

    it('does not create the length pod when an item is accessed inside an untracked cleanup', () => {
      const [first] = createTodos('a');
      const todos$ = pod([first]);
      const [disconnect] = satellite(() => () => {
        todos$[0].peek();
      });

      disconnect();

      expect(getPodNode(todos$).namedChildren).toBeUndefined();
    });

    it('adds nothing extra when the length itself is read', () => {
      const [first] = createTodos('a');
      const todos$ = pod([first]);
      const lengthReader = vi.fn();

      satellite(() => {
        lengthReader(todos$.length.get());
      });

      expect(Array.from(getPodNode(todos$).namedChildren?.keys() ?? [])).toEqual(['length']);
      expect(lengthReader).toHaveBeenCalledTimes(1);
    });

    it('adds no length dependency when the parent is not an array', () => {
      const state$ = pod({ user: { name: 'Ada' } });

      satellite(() => {
        state$.user.get();
      });

      expect(Array.from(getPodNode(state$).namedChildren?.keys() ?? [])).toEqual(['user']);
    });

    it('lets a reader of an item pod obtained outside tracking follow the item', () => {
      const [first, second, inserted] = createTodos('a', 'b', 'new');
      const todos$ = pod([first, second]);
      const firstTodo$ = todos$[0];
      const itemReader = vi.fn();

      satellite(() => {
        itemReader(firstTodo$.get());
      });
      todos$.set([inserted, ...todos$.peek()]);

      expect(itemReader).toHaveBeenCalledTimes(1);
      expect(firstTodo$.get()).toBe(first);
    });

    it('re-runs positional readers only for the changed positions on a same-length swap', () => {
      const [first, second, third] = createTodos('a', 'b', 'c');
      const todos$ = pod([first, second, third]);
      const positionReaders = [vi.fn(), vi.fn(), vi.fn()];

      positionReaders.forEach((positionReader, index) => {
        satellite(() => {
          positionReader(todos$[index].get());
        });
      });
      todos$.set([third, second, first]);

      expect(positionReaders[0]).toHaveBeenCalledTimes(2);
      expect(positionReaders[1]).toHaveBeenCalledTimes(1);
      expect(positionReaders[2]).toHaveBeenCalledTimes(2);
    });
  });

  describe('.reset() on an item pod', () => {
    it('restores what the list initially held at the pod’s current index', () => {
      const [first, second, third] = createTodos('a', 'b', 'c');
      const todos$ = pod([first, second, third]);
      const thirdTodo$ = todos$[2];
      todos$[1].get();

      todos$.remove((todo) => todo === second);
      thirdTodo$.reset();

      // The pod now sits at index 1, and the list initially held `second` there
      expect(thirdTodo$.get()).toBe(second);
      expect(todos$.get()).toEqual([first, second]);
    });
  });

  describe('a list replaced by a non-array and then an array again', () => {
    for (const emptyValue of [null, undefined]) {
      it(`lets go of every item pod when the list is replaced by ${String(emptyValue)}, as [] does`, () => {
        const [first, second] = createTodos('a', 'b');
        const todos$ = pod<Todo[] | null | undefined>([first, second]);
        const firstTodo$ = todos$[0];

        todos$.set(emptyValue);

        expect(firstTodo$.get()).toBeUndefined();
        expect(getPodNode(firstTodo$).parent).toBeUndefined();
      });

      it(`never lets a pod kept from before ${String(emptyValue)} write into the list that comes next`, () => {
        const [first, second] = createTodos('a', 'b');
        const todos$ = pod<Todo[] | null | undefined>([first]);
        const firstTodo$ = todos$[0];

        todos$.set(emptyValue);
        todos$.set([second]);
        firstTodo$.title.set('saved late');

        expect(todos$[0] === firstTodo$).toBe(false);
        expect(todos$.get()).toEqual([second]);
        expect(todos$[0].get()).toBe(second);
      });
    }

    it('gives the new items new pods, which then follow their items on a removal', () => {
      const [first, second, third] = createTodos('a', 'b', 'c');
      const todos$ = pod<Todo[] | null>([first]);

      todos$.set(null);
      todos$.set([first, second, third]);
      const firstTodo$ = todos$[0];
      const secondTodo$ = todos$[1];
      const thirdTodo$ = todos$[2];
      todos$.remove((todo) => todo === second);

      expect(todos$[0] === firstTodo$).toBe(true);
      expect(todos$[1] === thirdTodo$).toBe(true);
      expect(secondTodo$.get()).toBeUndefined();
      expect(getPodNode(secondTodo$).parent).toBeUndefined();
    });

    it('keeps a position that was asked for while there was no list', () => {
      const [first] = createTodos('a');
      const todos$ = pod<Todo[] | null>([first]);

      todos$.set(null);
      const firstTodo$ = todos$[0];
      todos$.set([first]);

      expect(todos$[0] === firstTodo$).toBe(true);
      expect(firstTodo$.get()).toBe(first);
    });
  });
  describe('a position asked for before the list reached it', () => {
    it('gives the same pod once the list has grown that far', () => {
      const [first, second, third] = createTodos('a', 'b', 'c');
      const todos$ = pod([first]);
      const thirdTodo$ = todos$[2];

      todos$.set([first, second, third]);

      expect(thirdTodo$.get()).toBe(third);
      expect(todos$[2] === thirdTodo$).toBe(true);
    });

    it('gives the same pod once a list that was not there yet has arrived', () => {
      const [first] = createTodos('a');
      const todos$ = pod<Todo[] | undefined>(undefined);
      const firstTodo$ = todos$[0];

      todos$.set([first]);

      expect(firstTodo$.get()).toBe(first);
      expect(todos$[0] === firstTodo$).toBe(true);
    });

    it('wakes a satellite that read the position when an item arrives there', () => {
      const [first, second] = createTodos('a', 'b');
      const todos$ = pod([first]);
      const titlesSeen: Array<string | undefined> = [];
      satellite(() => {
        titlesSeen.push(todos$[1].title.get());
      });

      todos$.push(second);

      expect(titlesSeen).toEqual([undefined, 'b']);
    });

    it('lets that pod follow its item like every other pod when an earlier item is removed', () => {
      const [first, second, third] = createTodos('a', 'b', 'c');
      const todos$ = pod([first]);
      const thirdTodo$ = todos$[2];
      todos$.set([first, second, third]);

      todos$.remove((todo) => todo === first);

      expect(thirdTodo$.get()).toBe(third);
      expect(todos$[1] === thirdTodo$).toBe(true);
      expect(getPodNode(thirdTodo$).keyInParent).toBe(1);
    });

    it('never has two pods for one position: a write through either is read through the other', () => {
      const [first, second, third] = createTodos('a', 'b', 'c');
      const todos$ = pod([first]);
      const earlySecondTodo$ = todos$[1];
      todos$.set([first, second, third]);
      todos$.remove((todo) => todo === first);
      // `second` is now at position 0 and `third` at position 1

      todos$[0].title.set('written by position');
      const titleThroughEarlyPod = earlySecondTodo$.title.get();
      earlySecondTodo$.title.set('written through the early pod');

      expect(titleThroughEarlyPod).toBe('written by position');
      expect(todos$[0].title.get()).toBe('written through the early pod');
      expect(todos$.get()[0].title).toBe('written through the early pod');
    });

    it('gives the position to the pod of the item that an insertion moves there', () => {
      const [first, second, third, inserted] = createTodos('a', 'b', 'c', 'new');
      const todos$ = pod([first, second, third]);
      const thirdTodo$ = todos$[2];
      const earlyFourthTodo$ = todos$[3];

      todos$.set([inserted, first, second, third]);
      todos$[3].title.set('written by position');

      expect(todos$[3] === thirdTodo$).toBe(true);
      expect(thirdTodo$.title.get()).toBe('written by position');
      // The pod that only stood for "whatever comes fourth" gave way to the item's own pod
      expect(earlyFourthTodo$.get()).toBeUndefined();
      expect(getPodNode(earlyFourthTodo$).parent).toBeUndefined();
    });

    it('keeps the pod asked for early at its position when an insertion moves no pod there', () => {
      const [first, second, inserted] = createTodos('a', 'b', 'new');
      const todos$ = pod([first, second]);
      const earlyThirdTodo$ = todos$[2];

      todos$.set([inserted, first, second]);

      expect(todos$[2] === earlyThirdTodo$).toBe(true);
      expect(earlyThirdTodo$.get()).toBe(second);
    });

    it('writes an item into the list through a pod asked for one past its end', () => {
      const [first, second] = createTodos('a', 'b');
      const todos$ = pod([first]);
      const secondTodo$ = todos$[1];

      secondTodo$.set(second);

      expect(todos$.get()).toEqual([first, second]);
      expect(todos$[1] === secondTodo$).toBe(true);
    });
  });

  describe('what counts as a position', () => {
    it('reads a key that a list would not write that way as a name, not as a position', () => {
      const [first, second] = createTodos('a', 'b');
      const todos$ = pod([first, second]);
      const byOddKey = todos$ as unknown as Record<string, { get(): unknown }>;

      expect(byOddKey['01'].get()).toBeUndefined();
      expect(byOddKey['1.0'].get()).toBeUndefined();
      expect(byOddKey['-1'].get()).toBeUndefined();
      expect(byOddKey['1e0'].get()).toBeUndefined();
      expect(byOddKey[''].get()).toBeUndefined();
      expect(byOddKey['1'].get()).toBe(second);
    });

    it('gives one pod for a position, whether it is asked for as a number or as text', () => {
      const [first, second] = createTodos('a', 'b');
      const todos$ = pod([first, second]);

      expect((todos$ as unknown as Record<string, unknown>)['1'] === todos$[1]).toBe(true);
    });

    it('keeps the pods of an object with number-like keys by name', () => {
      const scores$ = pod<Record<string, number>>({ 7: 10, 12: 20 });

      scores$[12].set(21);

      expect(scores$[12].get()).toBe(21);
      expect(scores$.get()).toEqual({ 7: 10, 12: 21 });
      expect(getPodNode(scores$).itemNodes).toBeUndefined();
      expect(Array.from(getPodNode(scores$).namedChildren?.keys() ?? [])).toEqual(['12']);
    });
  });

  describe('a list in which only some positions have a pod', () => {
    it('moves the pods that exist and leaves the gaps alone when an item is removed', () => {
      const [first, second, third, fourth, fifth] = createTodos('a', 'b', 'c', 'd', 'e');
      const todos$ = pod([first, second, third, fourth, fifth]);
      const fifthTodo$ = todos$[4];

      todos$.remove((todo) => todo === second);

      expect(todos$[3] === fifthTodo$).toBe(true);
      expect(fifthTodo$.get()).toBe(fifth);
      expect(getPodNode(todos$).itemNodes?.filter((node) => node !== undefined)).toHaveLength(1);
    });

    it('moves the pods that exist when items are inserted before them', () => {
      const [first, second, third, inserted] = createTodos('a', 'b', 'c', 'new');
      const todos$ = pod([first, second, third]);
      const thirdTodo$ = todos$[2];

      todos$.set([inserted, first, second, third]);

      expect(todos$[3] === thirdTodo$).toBe(true);
      expect(thirdTodo$.get()).toBe(third);
    });

    it('updates the pods that exist when the list is replaced by one of the same length', () => {
      const [first, second, third, replacement] = createTodos('a', 'b', 'c', 'new');
      const todos$ = pod([first, second, third]);
      const thirdTodo$ = todos$[2];

      todos$.set([first, second, replacement]);

      expect(thirdTodo$.get()).toBe(replacement);
    });
  });
});
