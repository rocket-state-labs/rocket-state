// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { pod, restorePods } from 'rocket-state';
import { usePodValue } from 'rocket-state/react';
import { createScope } from './scoped-state';
import { act, render } from './testing';

const Counter = createScope(() => ({ count$: pod(0, { restorable: false }) }), 'Counter');

function Count() {
  return <output>{usePodValue(Counter.useScope().count$)}</output>;
}
function Increment() {
  const { count$ } = Counter.useScope();
  return <button onClick={() => count$.set((count) => count + 1)}>+</button>;
}

describe('state that belongs to one part of the tree', () => {
  afterEach(() => {
    restorePods();
    document.body.innerHTML = '';
  });

  it('gives each provider its own state', () => {
    const { container } = render(
      <>
        <Counter.Provider>
          <Increment />
          <Count />
        </Counter.Provider>
        <Counter.Provider>
          <Count />
        </Counter.Provider>
      </>,
    );

    act(() => container.querySelector('button')?.click());

    expect(
      Array.from(container.querySelectorAll('output'), (output) => output.textContent),
    ).toEqual(['1', '0']);
  });

  it('says so when used outside its provider', () => {
    const consoleError = console.error;
    console.error = () => {};
    expect(() => render(<Count />)).toThrow('useCounter() was called outside its <Provider>');
    console.error = consoleError;
  });
});
