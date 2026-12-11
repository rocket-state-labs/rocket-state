import { describe, expect, it } from 'vitest';
import {
  noteStepsOf,
  takeActionsBetween,
  type ReducerStep,
} from '../src/adapters/react/reducerSteps';

/**
 * How a reducer hook finds the actions that led to a commit, without React: React may
 * call a reducer more often than it commits, and these are the cases that leaves.
 */

const add = (total: number, step: unknown) => total + (step as number);

describe('the steps a reducer hook notes', () => {
  it('follows only the steps that lead to the committed state, skipping a render thrown away', () => {
    const steps: ReducerStep[] = [];
    const reducer = noteStepsOf(add, steps);
    // (A render that was thrown away, then the one React committed)
    reducer(0, 5);
    reducer(0, 1);
    reducer(1, 2);

    expect(takeActionsBetween(steps, 0, 3)).toEqual({ batched: [1, 2] });
  });

  it('keeps the steps noted after the newest one a commit used, for the commit to come', () => {
    const steps: ReducerStep[] = [];
    const reducer = noteStepsOf(add, steps);
    reducer(0, 1);
    reducer(1, 4);

    expect(takeActionsBetween(steps, 0, 1)).toBe(1);
    expect(takeActionsBetween(steps, 1, 5)).toBe(4);
    expect(steps).toEqual([]);
  });

  it('says nothing of a change no step leads to', () => {
    const steps: ReducerStep[] = [];

    expect(takeActionsBetween(steps, 0, 7)).toBeUndefined();
  });

  it('keeps no more than a hundred steps no commit has used', () => {
    const steps: ReducerStep[] = [];
    const reducer = noteStepsOf(add, steps);
    for (let step = 1; step <= 150; step += 1) {
      reducer(1000, step);
    }

    expect(steps).toHaveLength(100);
    expect(steps[0].action).toBe(51);
  });
});
