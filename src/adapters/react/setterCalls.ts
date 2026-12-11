import * as React from 'react';
import { writePayload } from './formPayload';
import { describeActions, MOST_ACTIONS_LISTED } from './reducerSteps';

/** A function a hook of React returns to be called with one value: a dispatch, a setter. */
export type Setter = (argument?: unknown) => void;

/** What one hook's dispatch or setter was called with, from commit to commit. */
export type SetterCalls = [
  /**
   * `setter`, noting what each call is given before it calls `setter` once. A call that
   * throws (React throws for a dispatch made during render) is not noted.
   */
  noteCallsOf: (setter: Setter) => Setter,
  /**
   * The action of a report: what the calls since the last commit were given (`true`), or
   * all those kept (`false`), each written by `writePayload`, as `describeActions` lists them.
   */
  describe: (sinceLastCommit: boolean) => unknown,
  /** `true` when it was called since the last commit. */
  wasCalledSinceCommit: () => boolean,
  /**
   * Called by every commit of the hook, after its report: the calls are kept for a later
   * report (`true`), or forgotten, also when the commit changed nothing (`false`).
   */
  endCommit: (keepsCalls: boolean) => void,
];

export function createSetterCalls(): SetterCalls {
  // The first hundred arguments, oldest first, and how many calls there were in all
  const calls: unknown[] = [];
  let callCount = 0;
  // How many calls there were at the last commit
  let callCountAtCommit = 0;

  const noteCallsOf =
    (setter: Setter): Setter =>
    (argument) => {
      if (calls.length < MOST_ACTIONS_LISTED) {
        calls.push(argument);
      }
      callCount += 1;
      try {
        setter(argument);
      } catch (error) {
        callCount -= 1;
        // (The argument goes too, if it was kept)
        calls.length = Math.min(calls.length, callCount);
        throw error;
      }
    };

  const describe = (sinceLastCommit: boolean): unknown =>
    describeActions(
      calls.slice(sinceLastCommit ? callCountAtCommit : 0).map(writePayload),
      sinceLastCommit ? 0 : callCount - calls.length,
    );

  const wasCalledSinceCommit = () => callCount > callCountAtCommit;

  const endCommit = (keepsCalls: boolean): void => {
    if (keepsCalls) {
      callCountAtCommit = callCount;
      return;
    }
    calls.length = 0;
    callCount = 0;
    callCountAtCommit = 0;
  };

  return [noteCallsOf, describe, wasCalledSinceCommit, endCommit];
}

/**
 * The stable function a hook hands out in place of React's `setter` (which is the same
 * function for the life of the hook), with React's own fields copied onto it, and what
 * it was called with. Made at the first render.
 */
export function useSetterCalls(setter: Setter): [Setter, SetterCalls] {
  const holder = React.useRef<[Setter, SetterCalls] | undefined>(undefined);
  if (holder.current === undefined) {
    const setterCalls = createSetterCalls();
    holder.current = [Object.assign(setterCalls[0](setter), setter), setterCalls];
  }
  return holder.current;
}
