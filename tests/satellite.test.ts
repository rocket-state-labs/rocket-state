import { describe, it, expect, vi, afterEach } from 'vitest';
import { pod, satellite, launchPods, restorePods } from '../src';
import { getPodNode } from '../src/handle';
import { runFirstTime, Satellite } from '../src/satellite';
import { NO_DEPENDENCIES, runWithTracking } from '../src/tracking';

/** Number of subscribers currently attached to a pod (0 when none were ever attached). */
function countSubscribers(pod$: object): number {
  const subscribers = getPodNode(pod$).subscribers;
  if (subscribers === undefined) {
    return 0;
  }
  return subscribers instanceof Set ? subscribers.size : 1;
}

describe('satellite()', () => {
  afterEach(() => {
    restorePods();
  });

  describe('tracking', () => {
    it('runs immediately upon creation', () => {
      const count$ = pod(0);
      const observedValues: number[] = [];

      satellite(() => {
        observedValues.push(count$.get());
      });

      expect(observedValues).toEqual([0]);
    });

    it('re-runs when a pod read with .get() changes', () => {
      const count$ = pod(0);
      const observedValues: number[] = [];
      satellite(() => {
        observedValues.push(count$.get());
      });

      count$.set(1);
      count$.set(2);

      expect(observedValues).toEqual([0, 1, 2]);
    });

    it('does not subscribe to pods read with .peek()', () => {
      const tracked$ = pod('a');
      const peeked$ = pod(100);
      const satelliteRun = vi.fn();
      satellite(() => {
        satelliteRun(tracked$.get(), peeked$.peek());
      });

      peeked$.set(200);
      expect(satelliteRun).toHaveBeenCalledTimes(1);

      tracked$.set('b');
      expect(satelliteRun).toHaveBeenCalledTimes(2);
      expect(satelliteRun).toHaveBeenLastCalledWith('b', 200);
    });

    it('does not re-run when a pod is set to an identical value', () => {
      const status$ = pod('idle');
      const satelliteRun = vi.fn();
      satellite(() => {
        satelliteRun(status$.get());
      });

      status$.set('idle');

      expect(satelliteRun).toHaveBeenCalledTimes(1);
    });

    it('re-runs when a child pod it reads changes', () => {
      const rocket$ = pod({ fuel: 100, crew: 3 });
      const observedFuel: number[] = [];
      satellite(() => {
        observedFuel.push(rocket$.fuel.get());
      });

      rocket$.crew.set(4);
      rocket$.fuel.set(80);

      expect(observedFuel).toEqual([100, 80]);
    });
  });

  describe('disconnect()', () => {
    it('stops the satellite from re-running', () => {
      const status$ = pod('idle');
      const satelliteRun = vi.fn();
      const [disconnect] = satellite(() => {
        satelliteRun(status$.get());
      });

      disconnect();
      status$.set('launched');

      expect(satelliteRun).toHaveBeenCalledTimes(1);
      expect(satelliteRun).toHaveBeenCalledWith('idle');
    });

    it('removes the satellite from every pod it read', () => {
      const first$ = pod(1);
      const second$ = pod(2);
      const [disconnect] = satellite(() => {
        first$.get();
        second$.get();
      });

      disconnect();

      expect(countSubscribers(first$)).toBe(0);
      expect(countSubscribers(second$)).toBe(0);
    });

    it('is idempotent', () => {
      const status$ = pod('idle');
      const cleanup = vi.fn();
      const [disconnect] = satellite(() => {
        status$.get();
        return cleanup;
      });

      disconnect();
      disconnect();

      expect(cleanup).toHaveBeenCalledTimes(1);
    });

    it('cancels a re-run already queued inside a launch', () => {
      const status$ = pod('idle');
      const satelliteRun = vi.fn();
      const [disconnect] = satellite(() => {
        satelliteRun(status$.get());
      });

      launchPods(() => {
        status$.set('launched');
        disconnect();
      });

      expect(satelliteRun).toHaveBeenCalledTimes(1);
    });
  });

  describe('conditional dependencies', () => {
    it('stops reacting to the first branch after switching to the second', () => {
      const useFirst$ = pod(true);
      const first$ = pod('first');
      const second$ = pod('second');
      const observedValues: string[] = [];
      satellite(() => {
        observedValues.push(useFirst$.get() ? first$.get() : second$.get());
      });

      useFirst$.set(false);
      first$.set('first changed');

      expect(observedValues).toEqual(['first', 'second']);
      expect(countSubscribers(first$)).toBe(0);
    });

    it('reacts to the second branch after switching to it', () => {
      const useFirst$ = pod(true);
      const first$ = pod('first');
      const second$ = pod('second');
      const observedValues: string[] = [];
      satellite(() => {
        observedValues.push(useFirst$.get() ? first$.get() : second$.get());
      });

      second$.set('ignored while unread');
      useFirst$.set(false);
      second$.set('second changed');

      expect(observedValues).toEqual(['first', 'ignored while unread', 'second changed']);
    });

    it('stops reacting to the second branch after switching back to the first', () => {
      const useFirst$ = pod(false);
      const first$ = pod('first');
      const second$ = pod('second');
      const observedValues: string[] = [];
      satellite(() => {
        observedValues.push(useFirst$.get() ? first$.get() : second$.get());
      });

      useFirst$.set(true);
      second$.set('second changed');
      first$.set('first changed');

      expect(observedValues).toEqual(['second', 'first', 'first changed']);
      expect(countSubscribers(second$)).toBe(0);
    });
  });

  describe('nested satellites', () => {
    it('lets an inner satellite track only its own reads', () => {
      const outerSource$ = pod('outer');
      const innerSource$ = pod('inner');
      const outerRun = vi.fn();
      const innerRun = vi.fn();
      satellite(() => {
        outerRun(outerSource$.get());
        // The inner satellite's disconnect is the outer one's cleanup
        return satellite(() => {
          innerRun(innerSource$.get());
        })[0];
      });

      innerSource$.set('inner changed');

      expect(innerRun).toHaveBeenCalledTimes(2);
      expect(outerRun).toHaveBeenCalledTimes(1);
    });

    it('keeps tracking outer reads made after the inner satellite was created', () => {
      const innerSource$ = pod('inner');
      const lateOuterSource$ = pod('late');
      const outerRun = vi.fn();
      satellite(() => {
        const [disconnectInner] = satellite(() => {
          innerSource$.get();
        });
        outerRun(lateOuterSource$.get());
        return disconnectInner;
      });

      lateOuterSource$.set('late changed');

      expect(outerRun).toHaveBeenCalledTimes(2);
      expect(outerRun).toHaveBeenLastCalledWith('late changed');
    });
  });

  describe('cleanup functions', () => {
    it('runs the cleanup exactly once before each re-run', () => {
      const count$ = pod(0);
      const events: string[] = [];
      satellite(() => {
        const value = count$.get();
        events.push(`run ${value}`);
        return () => {
          events.push(`cleanup ${value}`);
        };
      });

      count$.set(1);
      count$.set(2);

      expect(events).toEqual(['run 0', 'cleanup 0', 'run 1', 'cleanup 1', 'run 2']);
    });

    it('runs the latest cleanup exactly once on disconnect()', () => {
      const count$ = pod(0);
      const cleanup = vi.fn();
      const [disconnect] = satellite(() => {
        count$.get();
        return cleanup;
      });

      disconnect();

      expect(cleanup).toHaveBeenCalledTimes(1);
    });

    it('does not subscribe anything to pods read inside a cleanup', () => {
      const readInCleanup$ = pod('cleanup value');
      const [disconnectInner] = satellite(() => () => {
        readInCleanup$.get();
      });
      const outerRun = vi.fn();
      // The inner cleanup runs while the outer satellite is tracking
      satellite(() => {
        outerRun();
        disconnectInner();
      });

      readInCleanup$.set('changed');

      expect(outerRun).toHaveBeenCalledTimes(1);
      expect(countSubscribers(readInCleanup$)).toBe(0);
    });

    it('ignores a return value that is not a function', () => {
      const count$ = pod(0);
      const observedValues: number[] = [];
      // Untyped callers can return anything; the runtime only calls real functions
      const effect = (() => {
        observedValues.push(count$.get());
        return 'not a cleanup';
      }) as unknown as () => void;
      const [disconnect] = satellite(effect);

      count$.set(1);

      expect(() => disconnect()).not.toThrow();
      expect(observedValues).toEqual([0, 1]);
    });
  });

  describe('batching and cascades', () => {
    it('runs once when five pods it reads are updated in one launchPods()', () => {
      const fivePods = [pod(1), pod(2), pod(3), pod(4), pod(5)];
      const observedSums: number[] = [];
      satellite(() => {
        observedSums.push(fivePods.reduce((sum, value$) => sum + value$.get(), 0));
      });

      launchPods(() => {
        fivePods.forEach((value$) => value$.set(value$.peek() * 10));
      });

      expect(observedSums).toEqual([15, 150]);
    });

    it('triggers the readers of a pod it writes within the same flush', () => {
      const celsius$ = pod(0);
      const fahrenheit$ = pod(32);
      satellite(() => {
        fahrenheit$.set(celsius$.get() * 1.8 + 32);
      });
      const observedFahrenheit: number[] = [];
      satellite(() => {
        observedFahrenheit.push(fahrenheit$.get());
      });

      celsius$.set(100);

      expect(observedFahrenheit).toEqual([32, 212]);
    });
  });

  describe('errors', () => {
    it('propagates an error thrown on the first run from satellite()', () => {
      const count$ = pod(0);

      expect(() =>
        satellite(() => {
          count$.get();
          throw new Error('first run failed');
        }),
      ).toThrow('first run failed');
    });

    it('fully disconnects a satellite whose first run threw', () => {
      const count$ = pod(0);
      const satelliteRun = vi.fn();
      expect(() =>
        satellite(() => {
          satelliteRun(count$.get());
          throw new Error('first run failed');
        }),
      ).toThrow();

      count$.set(1);

      expect(satelliteRun).toHaveBeenCalledTimes(1);
      expect(countSubscribers(count$)).toBe(0);
    });

    it('surfaces an error from a later re-run through the .set() that triggered it', () => {
      const count$ = pod(0);
      satellite(() => {
        if (count$.get() === 1) {
          throw new Error('re-run failed');
        }
      });

      expect(() => count$.set(1)).toThrow('re-run failed');
      expect(count$.get()).toBe(1);
    });

    it('still runs the other satellites subscribed to the same pod when one throws', () => {
      const count$ = pod(0);
      const observedByFirst: number[] = [];
      const observedByLast: number[] = [];
      satellite(() => {
        observedByFirst.push(count$.get());
      });
      satellite(() => {
        if (count$.get() === 1) {
          throw new Error('re-run failed');
        }
      });
      satellite(() => {
        observedByLast.push(count$.get());
      });

      expect(() => count$.set(1)).toThrow('re-run failed');

      expect(observedByFirst).toEqual([0, 1]);
      expect(observedByLast).toEqual([0, 1]);
    });

    it('keeps processing updates normally after a re-run threw', () => {
      const count$ = pod(0);
      const observedValues: number[] = [];
      satellite(() => {
        const value = count$.get();
        if (value === 1) {
          throw new Error('re-run failed');
        }
        observedValues.push(value);
      });
      expect(() => count$.set(1)).toThrow();

      count$.set(2);
      count$.set(3);

      expect(observedValues).toEqual([0, 2, 3]);
    });

    it('rethrows the first error when several satellites throw in one flush', () => {
      const count$ = pod(0);
      satellite(() => {
        if (count$.get() > 0) {
          throw new Error('first failure');
        }
      });
      satellite(() => {
        if (count$.get() > 0) {
          throw new Error('second failure');
        }
      });

      expect(() => count$.set(1)).toThrow('first failure');
    });

    it('throws instead of hanging when a satellite keeps updating a pod it reads', () => {
      const count$ = pod(0);

      expect(() =>
        satellite(() => {
          count$.set(count$.get() + 1);
        }),
      ).toThrow('Rocket State: a satellite keeps updating a pod it reads');
    });

    it('keeps working normally after the infinite-loop guard fired', () => {
      const count$ = pod(0);
      expect(() =>
        satellite(() => {
          count$.set(count$.get() + 1);
        }),
      ).toThrow();
      const other$ = pod('before');
      const observedValues: string[] = [];
      satellite(() => {
        observedValues.push(other$.get());
      });

      other$.set('after');

      expect(observedValues).toEqual(['before', 'after']);
    });
  });

  describe('options', () => {
    it('accepts an identify label', () => {
      const count$ = pod(0);
      const observedValues: number[] = [];

      satellite(
        () => {
          observedValues.push(count$.get());
        },
        { identify: 'Count Logger' },
      );
      count$.set(1);

      expect(observedValues).toEqual([0, 1]);
    });
  });

  describe('several satellites on one pod', () => {
    it('stores a lone subscriber directly, without allocating a Set', () => {
      const count$ = pod(0);

      satellite(() => {
        count$.get();
      });

      const subscribers = getPodNode(count$).subscribers;
      expect(subscribers).toBeDefined();
      expect(subscribers instanceof Set).toBe(false);
    });

    it('keeps a lone subscriber stored directly when it reads the same pod twice', () => {
      const count$ = pod(0);

      satellite(() => {
        count$.get();
        count$.get();
      });
      count$.set(1);

      expect(getPodNode(count$).subscribers instanceof Set).toBe(false);
      expect(countSubscribers(count$)).toBe(1);
    });

    it('switches to a Set once a second satellite subscribes', () => {
      const count$ = pod(0);

      satellite(() => {
        count$.get();
      });
      satellite(() => {
        count$.get();
      });

      expect(getPodNode(count$).subscribers instanceof Set).toBe(true);
      expect(countSubscribers(count$)).toBe(2);
    });

    it('re-runs every satellite subscribed to the pod', () => {
      const count$ = pod(0);
      const readers = [vi.fn(), vi.fn(), vi.fn()];

      readers.forEach((reader) => {
        satellite(() => {
          reader(count$.get());
        });
      });
      count$.set(1);

      readers.forEach((reader) => {
        expect(reader).toHaveBeenCalledTimes(2);
        expect(reader).toHaveBeenLastCalledWith(1);
      });
    });

    it('keeps notifying the remaining satellite after the other one disconnects', () => {
      const count$ = pod(0);
      const remainingReader = vi.fn();
      const [disconnectFirst] = satellite(() => {
        count$.get();
      });
      satellite(() => {
        remainingReader(count$.get());
      });

      disconnectFirst();
      count$.set(1);

      expect(countSubscribers(count$)).toBe(1);
      expect(remainingReader).toHaveBeenCalledTimes(2);
    });

    it('releases the Set once every satellite has disconnected in creation order', () => {
      const count$ = pod(0);
      const [disconnectFirst] = satellite(() => {
        count$.get();
      });
      const [disconnectSecond] = satellite(() => {
        count$.get();
      });

      disconnectFirst();
      disconnectSecond();

      expect(getPodNode(count$).subscribers).toBeUndefined();
    });

    it('releases the Set once every satellite has disconnected in reverse order', () => {
      const count$ = pod(0);
      const [disconnectFirst] = satellite(() => {
        count$.get();
      });
      const [disconnectSecond] = satellite(() => {
        count$.get();
      });

      disconnectSecond();
      disconnectFirst();

      expect(getPodNode(count$).subscribers).toBeUndefined();
    });

    it('clears a lone subscriber when it disconnects', () => {
      const count$ = pod(0);
      const [disconnect] = satellite(() => {
        count$.get();
      });

      disconnect();

      expect(getPodNode(count$).subscribers).toBeUndefined();
    });

    it('stores a satellite directly again after the released Set', () => {
      const count$ = pod(0);
      const [disconnectFirst] = satellite(() => {
        count$.get();
      });
      const [disconnectSecond] = satellite(() => {
        count$.get();
      });
      disconnectFirst();
      disconnectSecond();

      satellite(() => {
        count$.get();
      });

      expect(getPodNode(count$).subscribers instanceof Set).toBe(false);
      expect(countSubscribers(count$)).toBe(1);
    });

    it('ignores removing a subscriber that a lone-subscriber pod does not hold', () => {
      const count$ = pod(0);
      const reader = vi.fn();
      satellite(() => {
        reader(count$.get());
      });
      const stranger = new Satellite(() => {}, undefined);

      getPodNode(count$).removeSubscriber(stranger);
      count$.set(1);

      expect(countSubscribers(count$)).toBe(1);
      expect(reader).toHaveBeenCalledTimes(2);
    });

    it('ignores removing a subscriber that a Set of subscribers does not hold', () => {
      const count$ = pod(0);
      satellite(() => {
        count$.get();
      });
      satellite(() => {
        count$.get();
      });
      const stranger = new Satellite(() => {}, undefined);

      getPodNode(count$).removeSubscriber(stranger);

      expect(countSubscribers(count$)).toBe(2);
    });

    it('ignores removing a subscriber from a pod that has none', () => {
      const count$ = pod(0);
      const stranger = new Satellite(() => {}, undefined);

      getPodNode(count$).removeSubscriber(stranger);

      expect(getPodNode(count$).subscribers).toBeUndefined();
    });
  });

  describe('dependency bookkeeping', () => {
    it('starts every satellite with the shared empty NO_DEPENDENCIES map', () => {
      const instance = new Satellite(() => {}, undefined);

      expect(instance.dependencies).toBe(NO_DEPENDENCIES);
    });

    it('swaps in its own map on the first run', () => {
      const count$ = pod(0);
      const instance = new Satellite(() => {
        count$.get();
      }, undefined);

      runFirstTime(instance);

      expect(instance.dependencies === NO_DEPENDENCIES).toBe(false);
      expect(instance.dependencies.size).toBe(1);
      expect(NO_DEPENDENCIES.size).toBe(0);
    });

    it('holds on to no pod once disconnected', () => {
      const count$ = pod(0);
      const instance = new Satellite(() => {
        count$.get();
      }, undefined);
      runFirstTime(instance);

      instance.disconnectSubscriber();

      expect(instance.dependencies.size).toBe(0);
      expect(NO_DEPENDENCIES.size).toBe(0);
    });
  });
});

describe('runWithTracking()', () => {
  afterEach(() => {
    restorePods();
  });

  it('forwards two arguments to the work function', () => {
    const instance = new Satellite(() => {}, undefined);
    const work = vi.fn((label: string, amount: number) => `${label}:${amount}`);

    const result = runWithTracking(instance, work, 'total', 3);

    expect(result).toBe('total:3');
    expect(work).toHaveBeenCalledWith('total', 3);
  });

  it('passes undefined for arguments that were not given', () => {
    const instance = new Satellite(() => {}, undefined);
    const work = vi.fn((_first: unknown, _second: unknown) => 'done');

    runWithTracking(instance, work);

    expect(work).toHaveBeenCalledWith(undefined, undefined);
  });

  it('records the pods read by the work function as dependencies of the subscriber', () => {
    const count$ = pod(0);
    const instance = new Satellite(() => {}, undefined);

    runWithTracking(instance, (source$: typeof count$) => source$.get(), count$);

    expect(instance.dependencies.has(getPodNode(count$))).toBe(true);
    expect(countSubscribers(count$)).toBe(1);
  });
});
