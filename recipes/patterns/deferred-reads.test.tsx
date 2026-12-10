// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { pod, restorePods } from 'rocket-state';
import { usePodValue } from 'rocket-state/react';
import { useDeferredPodValue, useIsBehind } from './deferred-reads';
import { act, render } from './testing';

describe('a reader that may lag behind its pod', () => {
  afterEach(() => {
    restorePods();
    document.body.innerHTML = '';
  });

  it("shows the pod's value, and catches up after a write", () => {
    const query$ = pod('fuel');
    function Results() {
      const query = useDeferredPodValue(query$);
      const isBehind = useIsBehind(query$, query);
      return <p className={isBehind ? 'stale' : ''}>results for {query}</p>;
    }
    function Input() {
      return <input readOnly value={usePodValue(query$)} />;
    }
    const { container } = render(
      <>
        <Input />
        <Results />
      </>,
    );

    act(() => query$.set('oxygen'));

    expect(container.querySelector('input')?.value).toBe('oxygen');
    expect(container.querySelector('p')?.textContent).toBe('results for oxygen');
    expect(container.querySelector('p')?.className).toBe('');
  });
});
