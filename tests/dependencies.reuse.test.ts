import { afterEach, describe, expect, it } from 'vitest';
import { launchPods, pod, restorePods, satellite } from '../src';

/**
 * A satellite or a computed pod whose reads change from run to run lets go of every pod
 * a run no longer reads: each run records into a map of its own (`runWithTracking`).
 * Only an `onChange` listener, whose effect reads its one pod on every run, records
 * into the map it has (`tests/dependencies.shared.test.tsx`). Keeping one map for
 * every reaction and marking what a run read again was tried and not kept: it cost
 * what the map saves.
 */
afterEach(() => {
  restorePods();
});

describe('a reaction whose reads change from run to run', () => {
  it('lets go of the pods a run no longer reads', () => {
    const sources = Array.from({ length: 10 }, () => pod(0));
    const count$ = pod(10);
    let runs = 0;
    const [stop] = satellite(() => {
      runs += 1;
      for (let index = 0; index < count$.get(); index += 1) {
        sources[index].get();
      }
    });
    count$.set(4);
    expect(runs).toBe(2);
    sources[7].set(1);
    sources[9].set(1);
    expect(runs).toBe(2);
    sources[3].set(1);
    expect(runs).toBe(3);
    count$.set(8);
    sources[7].set(2);
    expect(runs).toBe(5);
    stop();
  });

  it('keeps a pod read twice in one run, and reads in another order', () => {
    const first$ = pod(1);
    const second$ = pod(2);
    const isSwapped$ = pod(false);
    let runs = 0;
    const [stop] = satellite(() => {
      runs += 1;
      if (isSwapped$.get()) {
        second$.get();
        first$.get();
        second$.get();
      } else {
        first$.get();
        second$.get();
      }
    });
    isSwapped$.set(true);
    first$.set(10);
    second$.set(20);
    expect(runs).toBe(4);
    stop();
  });

  it('lets go of what a run that threw did not reach', () => {
    const shouldThrow$ = pod(false);
    const later$ = pod(0);
    let runs = 0;
    const [stop] = satellite(() => {
      runs += 1;
      if (shouldThrow$.get()) {
        throw new Error('stop here');
      }
      later$.get();
    });
    expect(() => shouldThrow$.set(true)).toThrow('stop here');
    later$.set(1);
    expect(runs).toBe(2);
    stop();
  });

  it('lets a satellite that stops itself in its run hold on to nothing', () => {
    const source$ = pod(0);
    const other$ = pod(0);
    let runs = 0;
    const [stop] = satellite(() => {
      runs += 1;
      if (source$.get() > 0) {
        stop();
      }
      other$.get();
    });
    source$.set(1);
    other$.set(1);
    source$.set(2);
    expect(runs).toBe(2);
  });

  it('works out a computed pod whose reads change, glitch-free, in one launch', () => {
    const useFirst$ = pod(true);
    const first$ = pod(1);
    const second$ = pod(2);
    const picked$ = pod(() => (useFirst$.get() ? first$.get() : second$.get()));
    const seen: number[] = [];
    const [stop] = satellite(() => {
      seen.push(picked$.get());
    });
    launchPods(() => {
      useFirst$.set(false);
      first$.set(100);
    });
    first$.set(1000);
    second$.set(3);
    stop();
    expect(seen).toEqual([1, 2, 3]);
  });
});
