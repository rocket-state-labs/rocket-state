import { afterEach, describe, expect, it } from 'vitest';
import { launchPods, pod, restorePods, satellite } from '../src';
import { POD_NODE } from '../src/handle';

/**
 * An `onChange` listener records into the map it has (its effect reads its one pod on
 * every run), and the flush takes turns with two sets and keeps one list of errors for
 * every flush. What either does is what it did before: these hold on both versions.
 */
afterEach(() => {
  restorePods();
});

function subscriberCount(pod$: object): number {
  const subscribers = (pod$ as Record<symbol, { subscribers: unknown }>)[POD_NODE].subscribers;
  if (subscribers === undefined) {
    return 0;
  }
  return subscribers instanceof Set ? subscribers.size : 1;
}

describe('an onChange listener', () => {
  it('follows its pod when the place of the pod is replaced by a write above it', () => {
    const state$ = pod({ user: { name: 'a' } as { name: string } | null });
    const calls: unknown[] = [];
    const [stop] = state$.user.onChange((value) => calls.push(value));
    state$.set({ user: null });
    state$.set({ user: { name: 'b' } });
    state$.user.name.set('c');
    stop();
    expect(calls).toEqual([null, { name: 'b' }, { name: 'c' }]);
    expect(subscriberCount(state$.user)).toBe(0);
  });

  it('subscribed again after a stop hears only later changes, and stopped holds nothing', () => {
    const count$ = pod(0);
    const calls: Array<[number, number]> = [];
    const [stop, start] = count$.onChange((value, previous) => calls.push([value, previous]));
    count$.set(1);
    stop();
    count$.set(2);
    expect(subscriberCount(count$)).toBe(0);
    start();
    start();
    count$.set(3);
    stop();
    stop();
    count$.set(4);
    expect(calls).toEqual([
      [1, 0],
      [3, 2],
    ]);
    expect(subscriberCount(count$)).toBe(0);
  });

  it('that stops itself is not called again, and one that starts itself again goes on', () => {
    const count$ = pod(0);
    const calls: number[] = [];
    const controls = count$.onChange((value) => {
      calls.push(value);
      if (value === 2) controls[0]();
      if (value === 4) controls[1]();
    });
    count$.set(1);
    count$.set(2);
    count$.set(3);
    expect(subscriberCount(count$)).toBe(0);
    controls[1]();
    count$.set(4);
    count$.set(5);
    controls[0]();
    expect(calls).toEqual([1, 2, 4, 5]);
  });

  it('that stops and starts itself in one call is still subscribed once', () => {
    const count$ = pod(0);
    const calls: number[] = [];
    const controls = count$.onChange((value) => {
      calls.push(value);
      if (value === 1) {
        controls[0]();
        controls[1]();
      }
    });
    count$.set(1);
    count$.set(2);
    count$.set(3);
    controls[0]();
    expect(calls).toEqual([1, 2, 3]);
    expect(subscriberCount(count$)).toBe(0);
  });

  it('that throws reports its error to the writer, and is called for the next change', () => {
    const count$ = pod(0);
    const calls: number[] = [];
    const [stop] = count$.onChange((value) => {
      calls.push(value);
      if (value === 1) throw new Error('listener failed');
    });
    expect(() => count$.set(1)).toThrow('listener failed');
    count$.set(2);
    stop();
    expect(calls).toEqual([1, 2]);
  });

  it('on a computed pod follows it, also through an error of the computed pod', () => {
    const source$ = pod(1);
    const doubled$ = pod(() => {
      if (source$.get() === 3) throw new Error('three');
      return source$.get() * 2;
    });
    const calls: number[] = [];
    const [stop] = doubled$.onChange((value) => calls.push(value));
    source$.set(2);
    expect(() => source$.set(3)).toThrow('three');
    source$.set(4);
    stop();
    expect(calls).toEqual([4, 8]);
    expect(subscriberCount(source$)).toBe(0);
  });
});

describe('the flush', () => {
  it('throws the first error once, and the next flush starts with none', () => {
    const count$ = pod(0);
    const [stopA] = satellite(() => {
      if (count$.get() === 1) throw new Error('first');
    });
    const [stopB] = satellite(() => {
      if (count$.get() === 1) throw new Error('second');
    });
    expect(() => count$.set(1)).toThrow('first');
    expect(() => count$.set(2)).not.toThrow();
    stopA();
    stopB();
  });

  it('keeps the error of launchPods work, and leaves no error for the next flush', () => {
    const count$ = pod(0);
    const [stop] = satellite(() => {
      if (count$.get() === 1) throw new Error('reaction');
    });
    expect(() =>
      launchPods(() => {
        count$.set(1);
        throw new Error('work');
      }),
    ).toThrow('work');
    expect(() => count$.set(2)).not.toThrow();
    stop();
  });

  it('runs a subscriber queued during a pass in the next pass, once', () => {
    const first$ = pod(0);
    const second$ = pod(0);
    const runs: string[] = [];
    const [stopA] = satellite(() => {
      runs.push(`a${first$.get()}`);
      if (first$.get() === 1) second$.set(1);
    });
    const [stopB] = satellite(() => {
      runs.push(`b${second$.get()}${first$.get()}`);
    });
    first$.set(1);
    stopA();
    stopB();
    expect(runs).toEqual(['a0', 'b00', 'a1', 'b11']);
  });

  it('runs every other subscriber when one loops, and throws the loop error once', () => {
    const loop$ = pod(0);
    const other$ = pod(0);
    let otherRuns = 0;
    const [stopLoop] = satellite(() => {
      const value = loop$.get();
      if (value >= 1000) loop$.set(value + 1);
    });
    const [stopOther] = satellite(() => {
      other$.get();
      otherRuns += 1;
    });
    expect(() =>
      launchPods(() => {
        loop$.set(1000);
        other$.set(1);
      }),
    ).toThrow('keeps updating');
    expect(otherRuns).toBe(2);
    stopLoop();
    expect(() => other$.set(2)).not.toThrow();
    stopOther();
  });

  it('a reaction that writes inside launchPods inside the flush still runs its readers', () => {
    const source$ = pod(0);
    const target$ = pod(0);
    const seen: number[] = [];
    const [stopWriter] = satellite(() => {
      const value = source$.get();
      launchPods(() => target$.set(value * 10));
    });
    const [stopReader] = satellite(() => {
      seen.push(target$.get());
    });
    source$.set(1);
    source$.set(2);
    stopWriter();
    stopReader();
    expect(seen).toEqual([0, 10, 20]);
  });
});
