import { describe, it, expect, afterEach } from 'vitest';
import { pod, satellite, launchPods, restorePods } from '../src';
import { holdSubscribers, queueSubscriber, type QueuedSubscriber } from '../src/tracking';

/** What `useSyncedPod` does at commit: hands the held subscribers back to the scheduler. */
function release(heldSubscribers: Set<QueuedSubscriber>): void {
  launchPods(() => {
    heldSubscribers.forEach(queueSubscriber);
    heldSubscribers.clear();
  });
}

describe('holdSubscribers() (internal: updates pods now, lets the caller decide when reactions run)', () => {
  afterEach(() => {
    restorePods();
  });

  it('updates the pod immediately', () => {
    const count$ = pod(0);

    holdSubscribers(new Set(), () => count$.set(1));

    expect(count$.peek()).toBe(1);
  });

  it('does not run the satellites and listeners it woke', () => {
    const count$ = pod(0);
    const observedValues: number[] = [];
    const receivedValues: number[] = [];
    satellite(() => {
      observedValues.push(count$.get());
    });
    count$.onChange((value) => receivedValues.push(value));
    const heldSubscribers = new Set<QueuedSubscriber>();

    holdSubscribers(heldSubscribers, () => count$.set(1));

    expect(observedValues).toEqual([0]);
    expect(receivedValues).toEqual([]);
    expect(heldSubscribers.size).toBe(2);
  });

  it('runs each held subscriber once when the caller queues them', () => {
    const count$ = pod(0);
    const observedValues: number[] = [];
    satellite(() => {
      observedValues.push(count$.get());
    });
    const heldSubscribers = new Set<QueuedSubscriber>();
    holdSubscribers(heldSubscribers, () => count$.set(1));
    holdSubscribers(heldSubscribers, () => count$.set(2));

    release(heldSubscribers);

    expect(observedValues).toEqual([0, 2]);
  });

  it('brings a computed pod up to date for reads made while its readers are held', () => {
    const count$ = pod(1);
    const doubled$ = pod(() => count$.get() * 2);
    const observedValues: number[] = [];
    satellite(() => {
      observedValues.push(doubled$.get());
    });
    const heldSubscribers = new Set<QueuedSubscriber>();

    holdSubscribers(heldSubscribers, () => count$.set(5));

    expect(doubled$.peek()).toBe(10);
    expect(observedValues).toEqual([2]);
    release(heldSubscribers);
    expect(observedValues).toEqual([2, 10]);
  });

  it('skips a held subscriber that already saw the new value', () => {
    const count$ = pod(0);
    const other$ = pod('a');
    const observedValues: string[] = [];
    satellite(() => {
      observedValues.push(`${count$.get()}${other$.get()}`);
    });
    const heldSubscribers = new Set<QueuedSubscriber>();
    holdSubscribers(heldSubscribers, () => count$.set(1));
    // An ordinary update wakes the same satellite, which now reads both new values
    other$.set('b');
    expect(observedValues).toEqual(['0a', '1b']);

    release(heldSubscribers);

    expect(observedValues).toEqual(['0a', '1b']);
  });

  it('leaves the subscribers of an enclosing launch to that launch', () => {
    const outer$ = pod(0);
    const inner$ = pod(0);
    const observedOuterValues: number[] = [];
    const observedInnerValues: number[] = [];
    satellite(() => {
      observedOuterValues.push(outer$.get());
    });
    satellite(() => {
      observedInnerValues.push(inner$.get());
    });
    const heldSubscribers = new Set<QueuedSubscriber>();

    launchPods(() => {
      outer$.set(1);
      holdSubscribers(heldSubscribers, () => inner$.set(1));
    });

    expect(observedOuterValues).toEqual([0, 1]);
    expect(observedInnerValues).toEqual([0]);
    expect(heldSubscribers.size).toBe(1);
  });

  it('returns to normal scheduling after the work throws', () => {
    const count$ = pod(0);
    const observedValues: number[] = [];
    satellite(() => {
      observedValues.push(count$.get());
    });

    expect(() =>
      holdSubscribers(new Set(), () => {
        throw new Error('work failed');
      }),
    ).toThrow('work failed');
    count$.set(1);

    expect(observedValues).toEqual([0, 1]);
  });
});
