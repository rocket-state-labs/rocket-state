// @vitest-environment jsdom
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { pod, restorePods } from 'rocket-state';
import { observer } from './observer';
import { act, render } from './testing';

describe('observer(): a component that follows whatever it reads', () => {
  afterEach(() => {
    restorePods();
    document.body.innerHTML = '';
  });

  it('re-renders for the pods its body read, and only those', () => {
    const user$ = pod({ name: 'Ada', visits: 0 });
    let renders = 0;
    const Greeting = observer(function Greeting({ greeting }: { greeting: string }) {
      renders += 1;
      return (
        <p>
          {greeting} {user$.name.get()}
        </p>
      );
    });
    const { container } = render(<Greeting greeting="Hello" />);

    act(() => user$.visits.set(1));
    expect(renders).toBe(1);

    act(() => user$.name.set('Grace'));
    expect(container.textContent).toBe('Hello Grace');
    expect(renders).toBe(2);
  });

  it('follows a pod it reads only some of the time', () => {
    const showsDetails$ = pod(false);
    const details$ = pod('launch at dawn');
    const Panel = observer(function Panel() {
      return <p>{showsDetails$.get() ? details$.get() : 'hidden'}</p>;
    });
    const { container } = render(<Panel />);

    act(() => showsDetails$.set(true));
    act(() => details$.set('launch at noon'));

    expect(container.textContent).toBe('launch at noon');
  });

  it("keeps the component's own hooks working", () => {
    const step$ = pod(2);
    const Stepper = observer(function Stepper() {
      const [count, setCount] = useState(0);
      return <button onClick={() => setCount(count + step$.get())}>{count}</button>;
    });
    const { container } = render(<Stepper />);

    act(() => container.querySelector('button')?.click());
    act(() => step$.set(10));
    act(() => container.querySelector('button')?.click());

    expect(container.textContent).toBe('12');
  });
});
