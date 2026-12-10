import { afterEach, describe, expect, it, vi } from 'vitest';
import { pod, restorePods, satellite } from 'rocket-state';
import { computedFamily, podFamily } from './pod-family';

describe('a pod per id', () => {
  afterEach(() => {
    restorePods();
  });

  it('gives each id its own pod, and the same pod every time', () => {
    const draftOf = podFamily((documentId: string) => ({ text: '', documentId }));

    draftOf('a').text.set('Dear crew');

    expect(draftOf('a')).toBe(draftOf('a'));
    expect(draftOf('a').text.get()).toBe('Dear crew');
    expect(draftOf('b').text.get()).toBe('');
    expect(draftOf.keys()).toEqual(['a', 'b']);
  });

  it('wakes only the readers of the id that changed', () => {
    const isExpanded = podFamily((_nodeId: number) => false);
    const readFirst = vi.fn(() => void isExpanded(1).get());
    const [stop] = satellite(readFirst);

    isExpanded(2).set(true);
    expect(readFirst).toHaveBeenCalledTimes(1);

    isExpanded(1).set(true);
    expect(readFirst).toHaveBeenCalledTimes(2);
    stop();
  });

  it('derives a value per id', () => {
    const prices$ = pod<Record<string, number>>({ fuel: 10, oxygen: 30 });
    const priceWithTax = computedFamily((sku: string) => prices$[sku].get() * 1.2);

    expect(priceWithTax('fuel').get()).toBe(12);
    prices$.fuel.set(20);
    expect(priceWithTax('fuel').get()).toBe(24);
    expect(priceWithTax('oxygen').get()).toBe(36);
  });

  it('forgets an id that is removed', () => {
    const draftOf = podFamily((_id: string) => ({ text: '' }));
    const first$ = draftOf('a');
    first$.text.set('kept?');

    draftOf.remove('a');

    // (Compared here, not by `expect(pod).not.toBe(pod)`: a test runner that prints a
    // pod walks its child pods without end)
    expect(draftOf('a') === first$).toBe(false);
    expect(draftOf('a').text.get()).toBe('');
  });
});
