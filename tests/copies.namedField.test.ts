import { afterEach, describe, expect, it } from 'vitest';
import { launchPods, pod, restorePods } from '../src';
import { POD_NODE } from '../src/handle';

/**
 * A field with a name on a list (`note`, not a position) is not state: a copy of the
 * list leaves it out, and a change made in place keeps it. Copies the engine owns are
 * changed in place until a value is handed out, so which write copies such a list
 * must not depend on whether anybody read in between. It is
 * copied where it always was: by a `push`, and by the first write of a later launch.
 */
afterEach(() => {
  restorePods();
});

// (A named field on a list is outside what a list pod's type allows)
type Loose = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** What a pod holds, read without handing it out (a read would let go of the copies). */
function heldValue(pod$: object): unknown {
  return (pod$ as Loose)[POD_NODE].currentValue;
}

function keysOf(value: unknown): string[] {
  return Object.keys(value as object);
}

describe.each([false, true])('a named field on a list (read in between: %s)', (readsBetween) => {
  const readIfAsked = (state$: { peek(): unknown }) => {
    if (readsBetween) {
      state$.peek();
    }
  };

  it('is left out by a push in a launch of its own', () => {
    const state$ = pod({ tags: ['a'] });
    (state$.tags as Loose).note.set('draft');
    readIfAsked(state$);
    state$.tags.push('b');
    expect(keysOf(state$.tags.peek())).toEqual(['0', '1']);
  });

  it('is left out by a write to an item in a later launch', () => {
    const state$ = pod({ tags: ['a', 'b'] });
    (state$.tags as Loose).note.set('draft');
    readIfAsked(state$);
    state$.tags[0].set('z');
    expect(state$.tags.peek()).toEqual(['z', 'b']);
    expect(keysOf(state$.tags.peek())).toEqual(['0', '1']);
  });

  it('is left out by a write to an item in a later launch, after writes that made it the engine’s own', () => {
    const state$ = pod({ tags: ['a', 'b'] });
    state$.tags[1].set('c');
    state$.tags.push('d');
    (state$.tags as Loose).note.set('draft');
    readIfAsked(state$);
    state$.tags[0].set('z');
    expect(keysOf(state$.tags.peek())).toEqual(['0', '1', '2']);
  });

  it('written deep down (`tags.note.text`), is left out by a later write all the same', () => {
    const state$ = pod({ tags: ['a'] });
    (state$.tags as Loose).note.text.set('draft');
    readIfAsked(state$);
    state$.tags[0].set('z');
    expect(keysOf(state$.tags.peek())).toEqual(['0']);
  });
});

describe('a named field on a list, inside one launch', () => {
  it('is kept by a later write to an item of the same launch', () => {
    const state$ = pod({ tags: ['a', 'b'] });
    launchPods(() => {
      (state$.tags as Loose).note.set('draft');
      state$.tags[0].set('z');
    });
    expect(keysOf(state$.tags.peek())).toEqual(['0', '1', 'note']);
    state$.tags[1].set('y');
    expect(keysOf(state$.tags.peek())).toEqual(['0', '1']);
  });

  it('is left out by a push of the same launch, and the list takes the next pushes as usual', () => {
    const state$ = pod({ tags: ['a'] });
    launchPods(() => {
      (state$.tags as Loose).note.set('draft');
      state$.tags.push('b');
      state$.tags.push('c');
    });
    expect(keysOf(state$.tags.peek())).toEqual(['0', '1', '2']);
  });

  it('costs nothing after the launch: the next pushes go into the list as it is', () => {
    const state$ = pod({ tags: ['a'], other: [1] });
    launchPods(() => {
      (state$.tags as Loose).note.set('draft');
      state$.other.push(2);
    });
    state$.other.push(3);
    const listAfterFirstPush = heldValue(state$.other);
    state$.other.push(4);
    expect(heldValue(state$.other)).toBe(listAfterFirstPush);
    expect(state$.other.peek()).toEqual([1, 2, 3, 4]);
    expect(keysOf(state$.tags.peek())).toEqual(['0', 'note']);
  });
});
