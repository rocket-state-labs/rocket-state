import { describe, expect, it } from 'vitest';
import { createHookSteps, type RenderSteps } from '../src/adapters/react/reducerSteps';

/**
 * How a reducer hook finds the actions of the render a commit shows, without React: the
 * calls React makes of the reducer, render by render, as `useReducer.ts` notes them.
 */

const add = (total: number, step: unknown) => total + (step as number);
const keep = (total: number) => total;

/** One reducer hook's steps, and a way to run one render of it. */
function createHook(reducer: (total: number, step: unknown) => number = add) {
  const [noteStepsOf, generation, startRender] = createHookSteps();
  const reducerThatNotes = noteStepsOf(reducer);
  /**
   * A render React starts afresh, which calls the reducer once for each `[state, step]`
   * and reaches the state the last call returns (`reachedState` when it makes none).
   */
  function renderFresh(
    calls: Array<[number, number]>,
    { reachedState = 0, reducerOfRender = reducerThatNotes as unknown } = {},
  ) {
    const renderSteps = startRender(reducerOfRender);
    runAgain(renderSteps, calls, reachedState);
    return renderSteps;
  }
  /** The same render calling the component again (a dispatch during render). */
  function runAgain(renderSteps: RenderSteps, calls: Array<[number, number]>, reachedState = 0) {
    const [, finish, startNoting] = renderSteps;
    startNoting();
    let state = reachedState;
    for (const [previousState, step] of calls) {
      state = reducerThatNotes(previousState, step);
    }
    finish(state, false);
  }
  return { reducerThatNotes, generation, renderFresh, runAgain };
}

function describeRender(renderSteps: RenderSteps): unknown {
  return renderSteps[0]();
}

describe('the steps of one render of a reducer hook', () => {
  it('report the one action that changed the state', () => {
    const hook = createHook();

    expect(describeRender(hook.renderFresh([[0, 4]]))).toBe(4);
  });

  it('report every action in order, when the state comes back to a value it had', () => {
    const hook = createHook();
    const renderSteps = hook.renderFresh([
      [0, 1],
      [1, -1],
      [0, 1],
    ]);

    expect(describeRender(renderSteps)).toEqual({ batched: [1, -1, 1] });
  });

  it('leave out an action that changed nothing', () => {
    const hook = createHook();

    expect(describeRender(hook.renderFresh([[0, 0]]))).toBeUndefined();
  });

  it('are not those of a render thrown away before it, from the same state', () => {
    const hook = createHook();
    hook.renderFresh([[0, 5]]);
    const committed = hook.renderFresh([
      [0, 1],
      [1, 2],
    ]);

    expect(describeRender(committed)).toEqual({ batched: [1, 2] });
  });

  it('go on when React calls the component again in the same render', () => {
    const hook = createHook();
    const renderSteps = hook.renderFresh([[0, 1]]);
    hook.runAgain(renderSteps, [[1, 2]]);

    expect(describeRender(renderSteps)).toEqual({ batched: [1, 2] });
  });

  it('keep one action for the two calls React 19’s StrictMode makes for each update', () => {
    const hook = createHook();
    const renderSteps = hook.renderFresh([
      [0, 1],
      [0, 1],
      [1, -1],
      [1, -1],
    ]);

    expect(describeRender(renderSteps)).toEqual({ batched: [1, -1] });
  });

  it('list the first hundred actions and count those after them', () => {
    const hook = createHook();
    const calls: Array<[number, number]> = [];
    for (let state = 0; state < 150; state += 1) {
      calls.push([state, 1]);
    }

    expect(describeRender(hook.renderFresh(calls))).toEqual({
      batched: Array.from({ length: 100 }, () => 1),
      actionsNotListed: 50,
    });
  });

  it('count one action for StrictMode’s two calls after the first hundred', () => {
    const hook = createHook();
    const calls: Array<[number, number]> = [];
    for (let state = 0; state < 102; state += 1) {
      calls.push([state, 1], [state, 1]);
    }
    const description = describeRender(hook.renderFresh(calls)) as { actionsNotListed: number };

    expect(description.actionsNotListed).toBe(2);
  });
});

describe('when a render gets steps of its own', () => {
  it('after every commit', () => {
    const hook = createHook();
    const renderSteps = hook.renderFresh([[0, 1]]);
    const before = hook.generation();
    renderSteps[1](1, true);

    expect(hook.generation()).not.toBe(before);
  });

  it('after a render that ended at the committed state, which React may commit with no effect', () => {
    const hook = createHook();
    hook.renderFresh([[0, 1]])[1](1, true);
    const before = hook.generation();
    hook.renderFresh([
      [1, 1],
      [2, -1],
    ]);

    expect(hook.generation()).not.toBe(before);
  });

  it('not after a render that changed the state, which a commit or a render again follows', () => {
    const hook = createHook();
    hook.renderFresh([[0, 1]])[1](1, true);
    const before = hook.generation();
    hook.renderFresh([[1, 1]]);

    expect(hook.generation()).toBe(before);
  });
});

describe('a call React 16 and 17 make as an action is dispatched', () => {
  it('opens the steps of the renders after it, which use its state without calling again', () => {
    const hook = createHook();
    hook.reducerThatNotes(0, 3);

    expect(describeRender(hook.renderFresh([[3, 1]]))).toEqual({ batched: [3, 1] });
  });

  it('is in every render until a commit has applied it', () => {
    const hook = createHook();
    hook.reducerThatNotes(0, 3);
    hook.renderFresh([], { reachedState: 3 });
    const committed = hook.renderFresh([], { reachedState: 3 });
    committed[1](3, true);

    expect(describeRender(committed)).toBe(3);
    expect(describeRender(hook.renderFresh([], { reachedState: 3 }))).toBeUndefined();
  });

  it('is not in a render given another reducer, which React calls again instead', () => {
    const hook = createHook();
    hook.reducerThatNotes(0, 3);
    const renderSteps = hook.renderFresh([[0, 3]], { reducerOfRender: add });

    expect(describeRender(renderSteps)).toBe(3);
  });

  it('is kept for the next render when it was made after this one began', () => {
    const hook = createHook();
    const renderSteps = hook.renderFresh([[0, 1]]);
    hook.reducerThatNotes(1, 3);
    renderSteps[1](1, true);

    expect(describeRender(hook.renderFresh([], { reachedState: 4 }))).toBe(3);
  });

  it('is not kept when it changed nothing, as React then renders nothing', () => {
    const hook = createHook(keep);
    hook.reducerThatNotes(0, 3);

    expect(describeRender(hook.renderFresh([]))).toBeUndefined();
  });
});
