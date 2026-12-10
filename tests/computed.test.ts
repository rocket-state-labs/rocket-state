import { describe, it, expect, vi, afterEach } from 'vitest';
import { pod, satellite, launchPods, restorePods, type Comparator, type ComputedPod } from '../src';
import { getPodNode } from '../src/handle';
import { NO_DEPENDENCIES, runUntracked } from '../src/tracking';

/** Number of subscribers currently attached to a pod (0 when none were ever attached). */
function countSubscribers(pod$: object): number {
  const subscribers = getPodNode(pod$).subscribers;
  if (subscribers === undefined) {
    return 0;
  }
  return subscribers instanceof Set ? subscribers.size : 1;
}

describe('computed pods: pod(() => ...)', () => {
  afterEach(() => {
    restorePods();
  });

  describe('laziness and memoization', () => {
    it('does not run the compute function until the first read', () => {
      const price$ = pod(10);
      const compute = vi.fn(() => price$.get() * 2);

      const doubledPrice$ = pod(compute);
      expect(compute).not.toHaveBeenCalled();

      expect(doubledPrice$.get()).toBe(20);
      expect(compute).toHaveBeenCalledTimes(1);
    });

    it('does not recompute on repeated reads while unobserved and no dependency changed', () => {
      const price$ = pod(10);
      const compute = vi.fn(() => price$.get() * 2);
      const doubledPrice$ = pod(compute);

      doubledPrice$.get();
      doubledPrice$.get();
      doubledPrice$.peek();

      expect(compute).toHaveBeenCalledTimes(1);
    });

    it('does not recompute on repeated reads while observed by a satellite', () => {
      const price$ = pod(10);
      const compute = vi.fn(() => price$.get() * 2);
      const doubledPrice$ = pod(compute);
      satellite(() => {
        doubledPrice$.get();
      });

      doubledPrice$.get();
      doubledPrice$.peek();

      expect(compute).toHaveBeenCalledTimes(1);
    });
  });

  describe('recomputation', () => {
    it('recomputes after a dependency changes', () => {
      const price$ = pod(10);
      const compute = vi.fn(() => price$.get() * 2);
      const doubledPrice$ = pod(compute);
      doubledPrice$.get();

      price$.set(15);

      expect(doubledPrice$.get()).toBe(30);
      expect(compute).toHaveBeenCalledTimes(2);
    });

    it('returns the fresh value from .get() when read unobserved after a dependency change', () => {
      const price$ = pod(10);
      const doubledPrice$ = pod(() => price$.get() * 2);
      expect(doubledPrice$.get()).toBe(20);

      price$.set(11);

      expect(doubledPrice$.get()).toBe(22);
    });

    it('returns the fresh value from .peek() when read unobserved after a dependency change', () => {
      const price$ = pod(10);
      const doubledPrice$ = pod(() => price$.get() * 2);
      expect(doubledPrice$.peek()).toBe(20);

      price$.set(12);

      expect(doubledPrice$.peek()).toBe(24);
    });

    it('re-runs a satellite that reads it when its result changes', () => {
      const price$ = pod(10);
      const doubledPrice$ = pod(() => price$.get() * 2);
      const observedValues: number[] = [];
      satellite(() => {
        observedValues.push(doubledPrice$.get());
      });

      price$.set(20);

      expect(observedValues).toEqual([20, 40]);
    });

    it('recomputes once when several of its dependencies change in one launch', () => {
      const width$ = pod(2);
      const height$ = pod(3);
      const compute = vi.fn(() => width$.get() * height$.get());
      const area$ = pod(compute);
      const observedAreas: number[] = [];
      satellite(() => {
        observedAreas.push(area$.get());
      });

      launchPods(() => {
        width$.set(4);
        height$.set(5);
      });

      expect(observedAreas).toEqual([6, 20]);
      expect(compute).toHaveBeenCalledTimes(2);
    });
  });

  describe('glitch-free propagation', () => {
    it('runs a satellite reading a diamond exactly once per source update with a consistent pair', () => {
      const source$ = pod(1);
      const plusOne$ = pod(() => source$.get() + 1);
      const timesTwo$ = pod(() => source$.get() * 2);
      const observedPairs: Array<[number, number]> = [];
      satellite(() => {
        observedPairs.push([plusOne$.get(), timesTwo$.get()]);
      });

      source$.set(2);
      source$.set(10);

      expect(observedPairs).toEqual([
        [2, 2],
        [3, 4],
        [11, 20],
      ]);
    });

    it('propagates through a chain of three computed pods, computing each level once per update', () => {
      const base$ = pod(1);
      const computeLevelOne = vi.fn(() => base$.get() + 1);
      const levelOne$ = pod(computeLevelOne);
      const computeLevelTwo = vi.fn(() => levelOne$.get() * 10);
      const levelTwo$ = pod(computeLevelTwo);
      const computeLevelThree = vi.fn(() => `value: ${levelTwo$.get()}`);
      const levelThree$ = pod(computeLevelThree);
      const observedLabels: string[] = [];
      satellite(() => {
        observedLabels.push(levelThree$.get());
      });

      base$.set(2);
      base$.set(3);

      expect(observedLabels).toEqual(['value: 20', 'value: 30', 'value: 40']);
      expect(computeLevelOne).toHaveBeenCalledTimes(3);
      expect(computeLevelTwo).toHaveBeenCalledTimes(3);
      expect(computeLevelThree).toHaveBeenCalledTimes(3);
    });

    it('does not re-run its readers when recalculated to an equal value', () => {
      const counter$ = pod(1);
      const parity$ = pod(() => counter$.get() % 2);
      const observedParities: number[] = [];
      satellite(() => {
        observedParities.push(parity$.get());
      });

      counter$.set(3);
      counter$.set(5);
      expect(observedParities).toEqual([1]);

      counter$.set(6);
      expect(observedParities).toEqual([1, 0]);
    });

    it('does not recompute downstream computed pods when recalculated to an equal value', () => {
      const counter$ = pod(1);
      const parity$ = pod(() => counter$.get() % 2);
      const computeLabel = vi.fn(() => (parity$.get() === 0 ? 'even' : 'odd'));
      const parityLabel$ = pod(computeLabel);
      satellite(() => {
        parityLabel$.get();
      });

      counter$.set(3);

      expect(computeLabel).toHaveBeenCalledTimes(1);
      expect(parityLabel$.get()).toBe('odd');
    });
  });

  describe('conditional dependencies', () => {
    it('stops recomputing for a pod that the current branch no longer reads', () => {
      const useMetric$ = pod(true);
      const meters$ = pod(100);
      const feet$ = pod(328);
      const compute = vi.fn(() => (useMetric$.get() ? meters$.get() : feet$.get()));
      const distance$ = pod(compute);
      const observedDistances: number[] = [];
      satellite(() => {
        observedDistances.push(distance$.get());
      });

      useMetric$.set(false);
      expect(observedDistances).toEqual([100, 328]);
      const computeCountAfterSwitch = compute.mock.calls.length;

      meters$.set(200);
      expect(compute).toHaveBeenCalledTimes(computeCountAfterSwitch);
      expect(observedDistances).toEqual([100, 328]);

      feet$.set(656);
      expect(observedDistances).toEqual([100, 328, 656]);
    });

    it('stops recomputing for a computed pod that the current branch no longer reads, even while unobserved', () => {
      const useDiscount$ = pod(true);
      const price$ = pod(100);
      const computeDiscounted = vi.fn(() => price$.get() * 0.9);
      const discountedPrice$ = pod(computeDiscounted);
      const finalPrice$ = pod(() => (useDiscount$.get() ? discountedPrice$.get() : 50));
      expect(finalPrice$.get()).toBe(90);

      useDiscount$.set(false);
      expect(finalPrice$.get()).toBe(50);

      price$.set(200);
      expect(finalPrice$.get()).toBe(50);
      expect(computeDiscounted).toHaveBeenCalledTimes(1);
    });
  });

  describe('subscription lifecycle', () => {
    it('does not subscribe to its dependencies while nothing observes it', () => {
      const price$ = pod(10);
      const doubledPrice$ = pod(() => price$.get() * 2);

      doubledPrice$.get();

      expect(countSubscribers(price$)).toBe(0);
    });

    it('subscribes to its dependencies once a satellite reads it', () => {
      const price$ = pod(10);
      const doubledPrice$ = pod(() => price$.get() * 2);

      satellite(() => {
        doubledPrice$.get();
      });

      expect(countSubscribers(price$)).toBe(1);
      expect(countSubscribers(doubledPrice$)).toBe(1);
    });

    it('unsubscribes from its dependencies after its last reader disconnects', () => {
      const price$ = pod(10);
      const doubledPrice$ = pod(() => price$.get() * 2);
      const [disconnect] = satellite(() => {
        doubledPrice$.get();
      });

      disconnect();

      expect(countSubscribers(doubledPrice$)).toBe(0);
      expect(countSubscribers(price$)).toBe(0);
    });

    it('stays subscribed to its dependencies while at least one reader remains', () => {
      const price$ = pod(10);
      const doubledPrice$ = pod(() => price$.get() * 2);
      const [disconnectFirst] = satellite(() => {
        doubledPrice$.get();
      });
      const observedBySecond: number[] = [];
      satellite(() => {
        observedBySecond.push(doubledPrice$.get());
      });

      disconnectFirst();
      price$.set(11);

      expect(countSubscribers(price$)).toBe(1);
      expect(observedBySecond).toEqual([20, 22]);
    });

    it('returns correct values when read after its last reader disconnected', () => {
      const price$ = pod(10);
      const doubledPrice$ = pod(() => price$.get() * 2);
      const [disconnect] = satellite(() => {
        doubledPrice$.get();
      });
      disconnect();

      price$.set(30);

      expect(doubledPrice$.get()).toBe(60);
    });

    it('reacts to changes again when re-observed after being abandoned', () => {
      const price$ = pod(10);
      const doubledPrice$ = pod(() => price$.get() * 2);
      const [disconnect] = satellite(() => {
        doubledPrice$.get();
      });
      disconnect();
      price$.set(20);

      const observedValues: number[] = [];
      satellite(() => {
        observedValues.push(doubledPrice$.get());
      });
      price$.set(25);

      expect(observedValues).toEqual([40, 50]);
      expect(countSubscribers(price$)).toBe(1);
    });

    it('restores every tracking frame around an untracked region inside a satellite inside it', () => {
      const readBefore$ = pod(1);
      const readAfter$ = pod(2);
      const satelliteRead$ = pod(3);
      const untrackedRead$ = pod(4);
      const readAfterUntracked$ = pod(5);
      const innerDisconnects: Array<() => void> = [];
      const innerRuns = vi.fn();
      const total$ = pod(() => {
        const before = readBefore$.get();
        innerDisconnects.push(
          satellite(() => {
            innerRuns();
            satelliteRead$.get();
            runUntracked(() => untrackedRead$.get());
            readAfterUntracked$.get();
          })[0],
        );
        return before + readAfter$.get();
      });

      expect(total$.get()).toBe(3);
      const computedDependencies = (
        getPodNode(total$) as unknown as { dependencies: Map<object, number> }
      ).dependencies;
      expect(computedDependencies.size).toBe(2);
      expect(computedDependencies.has(getPodNode(readBefore$))).toBe(true);
      expect(computedDependencies.has(getPodNode(readAfter$))).toBe(true);
      expect(countSubscribers(satelliteRead$)).toBe(1);
      expect(countSubscribers(readAfterUntracked$)).toBe(1);
      expect(countSubscribers(untrackedRead$)).toBe(0);

      untrackedRead$.set(40);
      expect(innerRuns).toHaveBeenCalledTimes(1);
      readAfterUntracked$.set(50);
      expect(innerRuns).toHaveBeenCalledTimes(2);

      innerDisconnects.forEach((disconnect) => disconnect());
    });

    it('holds the shared NO_DEPENDENCIES map until it is first read', () => {
      const price$ = pod(10);
      const doubledPrice$ = pod(() => price$.get() * 2);
      const computedNode = getPodNode(doubledPrice$) as unknown as { dependencies: unknown };

      expect(computedNode.dependencies).toBe(NO_DEPENDENCIES);

      doubledPrice$.peek();

      expect(computedNode.dependencies === NO_DEPENDENCIES).toBe(false);
      expect(NO_DEPENDENCIES.size).toBe(0);
    });

    it('leaves the satellites of a pod it stops reading untouched while it is unobserved', () => {
      const useFirst$ = pod(true);
      const first$ = pod(1);
      const second$ = pod(2);
      const firstReader = vi.fn();
      const chosen$ = pod(() => (useFirst$.get() ? first$.get() : second$.get()));
      satellite(() => {
        firstReader(first$.get());
      });
      chosen$.peek();

      useFirst$.set(false);
      // The unobserved computed pod drops first$ without ever having subscribed to it
      expect(chosen$.peek()).toBe(2);
      first$.set(10);

      expect(countSubscribers(first$)).toBe(1);
      expect(firstReader).toHaveBeenCalledTimes(2);
    });

    it('stays subscribed to its dependencies while one of two readers remains', () => {
      const price$ = pod(10);
      const doubledPrice$ = pod(() => price$.get() * 2);
      const remainingReader = vi.fn();
      const [disconnectFirst] = satellite(() => {
        doubledPrice$.get();
      });
      satellite(() => {
        remainingReader(doubledPrice$.get());
      });

      disconnectFirst();
      price$.set(20);

      expect(countSubscribers(doubledPrice$)).toBe(1);
      expect(countSubscribers(price$)).toBe(1);
      expect(remainingReader).toHaveBeenLastCalledWith(40);
    });
  });

  describe('shouldUpdate comparator', () => {
    it('suppresses downstream notification when a comparator passed as the second argument returns false', () => {
      const scores$ = pod([3, 1, 2]);
      const lengthChanged: Comparator<number[]> = (nextScores, previousScores) =>
        nextScores.length !== previousScores.length;
      // The annotation proves the bare-comparator form type-checks as a computed pod
      const sortedScores$: ComputedPod<number[]> = pod(
        () => [...scores$.get()].sort((first, second) => first - second),
        lengthChanged,
      );
      const satelliteRun = vi.fn();
      satellite(() => {
        satelliteRun(sortedScores$.get());
      });

      scores$.set([9, 8, 7]);
      expect(satelliteRun).toHaveBeenCalledTimes(1);

      scores$.set([1, 2, 3, 4]);
      expect(satelliteRun).toHaveBeenCalledTimes(2);
      expect(satelliteRun).toHaveBeenLastCalledWith([1, 2, 3, 4]);
    });

    it('suppresses downstream notification when the options-form shouldUpdate returns false', () => {
      const temperature$ = pod(20);
      const steppedTemperature$ = pod(() => temperature$.get(), {
        shouldUpdate: (nextTemperature, previousTemperature) =>
          Math.abs(nextTemperature - previousTemperature) >= 5,
      });
      const observedTemperatures: number[] = [];
      satellite(() => {
        observedTemperatures.push(steppedTemperature$.get());
      });

      temperature$.set(22);
      expect(observedTemperatures).toEqual([20]);
      expect(steppedTemperature$.get()).toBe(20);

      temperature$.set(30);
      expect(observedTemperatures).toEqual([20, 30]);
    });
  });

  describe('reading methods', () => {
    it('calls onChange listeners with (value, previousValue) when its result changes', () => {
      const firstName$ = pod('Ada');
      const greeting$ = pod(() => `Hello, ${firstName$.get()}`);
      const listener = vi.fn();
      greeting$.onChange(listener);

      firstName$.set('Grace');

      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener).toHaveBeenCalledWith('Hello, Grace', 'Hello, Ada');
    });

    it('does not call onChange listeners when recalculated to an equal value', () => {
      const counter$ = pod(2);
      const parity$ = pod(() => counter$.get() % 2);
      const listener = vi.fn();
      parity$.onChange(listener);

      counter$.set(4);

      expect(listener).not.toHaveBeenCalled();
    });

    it('does not subscribe a satellite that reads it with .peek()', () => {
      const price$ = pod(10);
      const doubledPrice$ = pod(() => price$.get() * 2);
      const peekedValues: number[] = [];
      satellite(() => {
        peekedValues.push(doubledPrice$.peek());
      });

      price$.set(50);

      expect(peekedValues).toEqual([20]);
      expect(countSubscribers(doubledPrice$)).toBe(0);
    });

    it('returns a deep copy of its current value from .snapshot()', () => {
      const items$ = pod([{ name: 'fuel' }]);
      const itemNames$ = pod(() => ({ names: items$.get().map((item) => item.name) }));

      const snapshot = itemNames$.snapshot();

      expect(snapshot).toEqual({ names: ['fuel'] });
      expect(snapshot).not.toBe(itemNames$.get());
      expect(snapshot.names).not.toBe(itemNames$.get().names);
    });
  });

  describe('read-only guarantees', () => {
    const WRITE_METHODS = ['set', 'restore', 'reset', 'hydrate', 'readonly'];

    it('has no write methods, like every other read-only pod', () => {
      const price$ = pod(10);
      const readPrice$ = pod(() => price$.get() * 2);
      expect(readPrice$.get()).toBe(20);
      const doubledPrice$ = readPrice$ as unknown as Record<string, unknown>;

      for (const method of WRITE_METHODS) {
        expect(doubledPrice$[method], method).toBeUndefined();
      }
    });

    it('has none before its first read either, and asking for one computes nothing', () => {
      const price$ = pod(10);
      const compute = vi.fn(() => price$.get() * 2);
      const neverReadPrice$ = pod(compute) as unknown as Record<string, unknown>;

      for (const method of WRITE_METHODS) {
        expect(neverReadPrice$[method], method).toBeUndefined();
      }
      expect(compute).not.toHaveBeenCalled();
    });

    it('has no push() or remove() when its value is a list: the names are fields a list does not have', () => {
      const prices$ = pod([10, 20]);
      const doubledPrices$ = pod(() => prices$.get().map((price) => price * 2));
      const untyped = doubledPrices$ as unknown as Record<string, { get(): unknown }>;

      expect(doubledPrices$.get()).toEqual([20, 40]);
      expect(typeof untyped.push).not.toBe('function');
      expect(typeof untyped.remove).not.toBe('function');
      expect(untyped.push?.get()).toBeUndefined();
      expect(untyped.remove?.get()).toBeUndefined();
    });

    it('reads a field called push or remove like any other field', () => {
      const permissions$ = pod(() => ({ push: 'allowed', remove: 'denied' }));

      expect(permissions$.push.get()).toBe('allowed');
      expect(permissions$.remove.get()).toBe('denied');
    });

    it('refuses an assignment, and says why', () => {
      const price$ = pod(10);
      const doubledPrice$ = pod(() => ({ value: price$.get() * 2 }));

      expect(() => {
        (doubledPrice$ as unknown as { value: number }).value = 99;
      }).toThrow('Rocket State: this pod is read-only');
      expect(doubledPrice$.value.get()).toBe(20);
    });

    it('is left as it is by restorePods({ only }): it follows its sources, and has nothing to reset', () => {
      const price$ = pod(10);
      const doubledPrice$ = pod(() => price$.get() * 2);
      price$.set(15);

      restorePods({ only: [doubledPrice$] });
      expect(doubledPrice$.get()).toBe(30);

      restorePods({ only: [price$, doubledPrice$] });
      expect(doubledPrice$.get()).toBe(20);
    });

    it('may be listed in restorePods({ except }), itself or one of its fields', () => {
      const price$ = pod(10);
      const summary$ = pod(() => ({ doubled: price$.get() * 2 }));
      price$.set(15);
      expect(summary$.doubled.get()).toBe(30);

      restorePods({ except: [summary$, summary$.doubled] });

      expect(price$.get()).toBe(10);
      expect(summary$.doubled.get()).toBe(20);
    });

    it('cannot be written through its node either', () => {
      const price$ = pod(10);
      const doubledPrice$ = pod(() => price$.get() * 2);
      const node = getPodNode(doubledPrice$) as unknown as { set(value: number): void };

      expect(() => node.set(99)).toThrow('Rocket State: this pod is read-only');
      expect(doubledPrice$.get()).toBe(20);
    });
  });

  describe('errors', () => {
    it('propagates an error thrown by the compute function to the reader', () => {
      const divisor$ = pod(0);
      const quotient$ = pod(() => {
        if (divisor$.get() === 0) {
          throw new Error('division by zero');
        }
        return 100 / divisor$.get();
      });

      expect(() => quotient$.get()).toThrow('division by zero');
    });

    it('recovers on the next read once the failing dependency is fixed', () => {
      const divisor$ = pod(4);
      const quotient$ = pod(() => {
        if (divisor$.get() === 0) {
          throw new Error('division by zero');
        }
        return 100 / divisor$.get();
      });
      expect(quotient$.get()).toBe(25);

      divisor$.set(0);
      expect(() => quotient$.get()).toThrow('division by zero');

      divisor$.set(5);
      expect(quotient$.get()).toBe(20);
    });

    describe('after the compute function threw', () => {
      /** An unobserved quotient whose compute calls are counted; it has computed 100 / 4 once. */
      function createCountedQuotient() {
        const divisor$ = pod(4);
        const computeCalls = vi.fn();
        const quotient$ = pod(() => {
          computeCalls();
          if (divisor$.get() === 0) {
            throw new Error('division by zero');
          }
          return 100 / divisor$.get();
        });
        expect(quotient$.get()).toBe(25);
        return { divisor$, quotient$, computeCalls };
      }

      it('throws again from a second .get() with no further change', () => {
        const { divisor$, quotient$ } = createCountedQuotient();
        divisor$.set(0);

        expect(() => quotient$.get()).toThrow('division by zero');
        expect(() => quotient$.get()).toThrow('division by zero');
      });

      it('throws again from a second .peek() with no further change', () => {
        const { divisor$, quotient$ } = createCountedQuotient();
        divisor$.set(0);

        expect(() => quotient$.peek()).toThrow('division by zero');
        expect(() => quotient$.peek()).toThrow('division by zero');
      });

      it('runs the compute function again on every read while it keeps failing', () => {
        const { divisor$, quotient$, computeCalls } = createCountedQuotient();
        divisor$.set(0);

        expect(() => quotient$.get()).toThrow();
        expect(() => quotient$.peek()).toThrow();

        expect(computeCalls).toHaveBeenCalledTimes(3);
      });

      it('throws again when read directly after failing while observed by a satellite', () => {
        const divisor$ = pod(1);
        const quotient$ = pod(() => {
          if (divisor$.get() === 0) {
            throw new Error('division by zero');
          }
          return 10 / divisor$.get();
        });
        satellite(() => {
          quotient$.get();
        });

        expect(() => divisor$.set(0)).toThrow('division by zero');

        expect(() => quotient$.get()).toThrow('division by zero');
        expect(() => quotient$.peek()).toThrow('division by zero');
      });

      it('stops forcing recomputation once it has recovered', () => {
        const { divisor$, quotient$, computeCalls } = createCountedQuotient();
        divisor$.set(0);
        expect(() => quotient$.get()).toThrow();

        divisor$.set(5);
        expect(quotient$.get()).toBe(20);
        const callsAfterRecovery = computeCalls.mock.calls.length;
        satellite(() => {
          quotient$.get();
        });
        quotient$.get();
        quotient$.peek();

        expect(quotient$.get()).toBe(20);
        expect(computeCalls).toHaveBeenCalledTimes(callsAfterRecovery);
      });

      it('keeps throwing when its very first run threw and it is read again', () => {
        const divisor$ = pod(0);
        const quotient$ = pod(() => {
          if (divisor$.get() === 0) {
            throw new Error('division by zero');
          }
          return 100 / divisor$.get();
        });

        expect(() => quotient$.get()).toThrow('division by zero');
        expect(() => quotient$.get()).toThrow('division by zero');
        expect(() => quotient$.peek()).toThrow('division by zero');
      });

      it('recovers after its very first run threw once the dependency is fixed', () => {
        const divisor$ = pod(0);
        const quotient$ = pod(() => {
          if (divisor$.get() === 0) {
            throw new Error('division by zero');
          }
          return 100 / divisor$.get();
        });
        expect(() => quotient$.get()).toThrow();

        divisor$.set(10);

        expect(quotient$.get()).toBe(10);
        expect(quotient$.peek()).toBe(10);
      });
    });

    describe('while observed by a satellite', () => {
      /** A computed pod observed by a satellite that records every value it sees. */
      function createObservedQuotient() {
        const divisor$ = pod(1);
        const quotient$ = pod(() => {
          if (divisor$.get() === 0) {
            throw new Error('division by zero');
          }
          return 10 / divisor$.get();
        });
        const observedQuotients: number[] = [];
        satellite(() => {
          observedQuotients.push(quotient$.get());
        });
        return { divisor$, quotient$, observedQuotients };
      }

      it('surfaces the compute error through the .set() that caused it', () => {
        const { divisor$ } = createObservedQuotient();

        expect(() => divisor$.set(0)).toThrow('division by zero');
      });

      it('re-runs its readers as soon as the failing dependency is fixed', () => {
        const { divisor$, observedQuotients } = createObservedQuotient();
        expect(() => divisor$.set(0)).toThrow();

        divisor$.set(2);

        expect(observedQuotients).toEqual([10, 5]);
      });

      it('keeps re-running its readers on every change after the fix', () => {
        const { divisor$, observedQuotients } = createObservedQuotient();
        expect(() => divisor$.set(0)).toThrow();

        divisor$.set(2);
        divisor$.set(5);

        expect(observedQuotients).toEqual([10, 5, 2]);
      });

      it('recovers again after failing a second time', () => {
        const { divisor$, quotient$, observedQuotients } = createObservedQuotient();
        expect(() => divisor$.set(0)).toThrow();
        divisor$.set(2);

        expect(() => divisor$.set(0)).toThrow('division by zero');
        divisor$.set(4);

        expect(observedQuotients).toEqual([10, 5, 2.5]);
        expect(quotient$.peek()).toBe(2.5);
      });
    });
  });

  describe('options', () => {
    it('accepts an identify label', () => {
      const subtotal$ = pod(100);
      const total$ = pod(() => subtotal$.get() * 1.5, { identify: 'Cart Total' });

      expect(total$.get()).toBe(150);
    });
  });
});
