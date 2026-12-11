import { afterEach, describe, expect, it, vi } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { createSetterCalls } from '../src/adapters/react/setterCalls';
import { captureRequests } from './helpers/mcpRequests';

/**
 * What a labelled hook notes of the calls of the setter it hands out: what each was given,
 * and the component that made it, from commit to commit. Here outside React, where no owner
 * stack names a component, and with React's owner stack stood in for.
 */
const ownerStack = vi.hoisted(() => ({
  replacement: undefined as (() => string | null) | undefined,
}));

vi.mock('react', async (importOriginal) => {
  const namespace = await importOriginal<{ default: typeof import('react') }>();
  // (React's exports, read from `default`: those of React 16 and 17 are not found by name)
  const actual = namespace.default as typeof import('react') & Record<string, unknown>;
  return {
    ...namespace,
    ...actual,
    get captureOwnerStack() {
      return ownerStack.replacement;
    },
  };
});

/** An owner stack of a click on a button `component` rendered. */
const clickIn = (component: string) => () =>
  `\n    at button (<anonymous>)\n    at ${component} (src/${component}.tsx:3:5)`;

afterEach(() => {
  rocketStateMcp.disable();
  ownerStack.replacement = undefined;
  vi.unstubAllGlobals();
});

describe('the calls a labelled hook notes', () => {
  it('lists what the calls since the last commit were given, or all of those kept', () => {
    const [noteCallsOf, describe, , endCommit] = createSetterCalls();
    const setter = noteCallsOf(() => {});
    setter('first');
    endCommit(true);
    setter('second');

    expect(describe(true)).toBe('second');
    expect(describe(false)).toEqual({ batched: ['first', 'second'] });
  });

  it('forgets a call that threw, and lets the error through', () => {
    const [noteCallsOf, describe, wasCalledSinceCommit] = createSetterCalls();
    const setter = noteCallsOf((argument) => {
      if (argument === 'bad') {
        throw new Error('Not during render');
      }
    });
    setter('good');

    expect(() => setter('bad')).toThrow('Not during render');
    expect(describe(true)).toBe('good');
    expect(wasCalledSinceCommit()).toBe(true);
  });

  it('names each component that made a call once, in the order of their first call', () => {
    captureRequests();
    rocketStateMcp.enable();
    const [noteCallsOf, , , endCommit, nameCallers] = createSetterCalls();
    const setter = noteCallsOf(() => {});
    for (const component of ['AddButton', 'Sidebar', 'AddButton']) {
      ownerStack.replacement = clickIn(component);
      setter(1);
    }

    expect(nameCallers(true)).toBe('AddButton, Sidebar');
    endCommit(true);
    expect(nameCallers(true)).toBeUndefined();
    expect(nameCallers(false)).toBe('AddButton, Sidebar');
    endCommit(false);
    expect(nameCallers(false)).toBeUndefined();
  });

  it('names no one for a call whose owner stack is `null`, as React gives outside a handler', () => {
    captureRequests();
    rocketStateMcp.enable();
    ownerStack.replacement = () => null;
    const [noteCallsOf, , , , nameCallers] = createSetterCalls();
    noteCallsOf(() => {})(1);

    expect(nameCallers(true)).toBeUndefined();
  });
});
