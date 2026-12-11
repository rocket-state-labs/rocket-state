import * as React from 'react';
import { readCallerName } from './callerName';
import { describeActions, MOST_ACTIONS_LISTED } from './reducerSteps';

/** A function a hook of React returns to be called with one value: a dispatch, a setter. */
export type Setter = (argument?: unknown) => void;

/** What one hook's dispatch or setter was called with, from commit to commit. */
export type SetterCalls = [
  /**
   * `setter`, noting what each call is given, and the component that made it
   * (`readCallerName`), before it calls `setter` once. A call that throws (React throws for
   * a dispatch made during render) is not noted.
   */
  noteCallsOf: (setter: Setter) => Setter,
  /**
   * The action of a report: what the calls since the last commit were given (`true`), or
   * all those kept (`false`), as `describeActions` lists them. (A `FormData` is written as its
   * fields by the sender, as anywhere: `toWireJson`)
   */
  describe: (sinceLastCommit: boolean) => unknown,
  /** `true` when it was called since the last commit. */
  wasCalledSinceCommit: () => boolean,
  /**
   * Called by every commit of the hook, after its report: the calls are kept for a later
   * report (`true`), or forgotten, also when the commit changed nothing (`false`).
   */
  endCommit: (keepsCalls: boolean) => void,
  /**
   * The origin of a report: the components that made the calls `describe` lists, each once,
   * in the order of their first call (`'AddButton'`, `'AddButton, Sidebar'`), or `undefined`
   * when none was named. A call whose component cannot be read adds no name.
   */
  nameCallers: (sinceLastCommit: boolean) => string | undefined,
];

export function createSetterCalls(): SetterCalls {
  // The first hundred arguments, oldest first, and how many calls there were in all
  const calls: unknown[] = [];
  // The component that made each of them, where one was named
  const callerNames: Array<string | undefined> = [];
  let callCount = 0;
  // How many calls there were at the last commit
  let callCountAtCommit = 0;

  const noteCallsOf =
    (setter: Setter): Setter =>
    (argument) => {
      if (calls.length < MOST_ACTIONS_LISTED) {
        calls.push(argument);
        callerNames.push(readCallerName());
      }
      callCount += 1;
      try {
        setter(argument);
      } catch (error) {
        callCount -= 1;
        // (The argument goes too, if it was kept)
        calls.length = callerNames.length = Math.min(calls.length, callCount);
        throw error;
      }
    };

  const describe = (sinceLastCommit: boolean): unknown =>
    describeActions(
      calls.slice(sinceLastCommit ? callCountAtCommit : 0),
      sinceLastCommit ? 0 : callCount - calls.length,
    );

  const wasCalledSinceCommit = () => callCount > callCountAtCommit;

  const nameCallers = (sinceLastCommit: boolean): string | undefined => {
    const names = callerNames.slice(sinceLastCommit ? callCountAtCommit : 0).filter(Boolean);
    return [...new Set(names)].join(', ') || undefined;
  };

  const endCommit = (keepsCalls: boolean): void => {
    if (keepsCalls) {
      callCountAtCommit = callCount;
      return;
    }
    calls.length = callerNames.length = 0;
    callCount = 0;
    callCountAtCommit = 0;
  };

  return [noteCallsOf, describe, wasCalledSinceCommit, endCommit, nameCallers];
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
