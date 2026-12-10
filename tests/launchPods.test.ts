import { describe, it, expect, vi, afterEach } from 'vitest';
import * as rocketState from '../src';
import { pod, satellite, launchPods, restorePods } from '../src';

describe('launchPods()', () => {
  afterEach(() => {
    restorePods();
  });

  describe('launchPods(callback)', () => {
    it('returns the return value of the callback', () => {
      const result = launchPods(() => 'launched');

      expect(result).toBe('launched');
    });

    it('runs a satellite reading several updated pods once, after the launch closes', () => {
      const firstName$ = pod('Ada');
      const lastName$ = pod('Lovelace');
      const fullNames: string[] = [];
      satellite(() => {
        fullNames.push(`${firstName$.get()} ${lastName$.get()}`);
      });

      launchPods(() => {
        firstName$.set('Grace');
        lastName$.set('Hopper');
        expect(fullNames).toEqual(['Ada Lovelace']);
      });

      expect(fullNames).toEqual(['Ada Lovelace', 'Grace Hopper']);
    });

    it('calls an onChange listener once with the first and final values', () => {
      const count$ = pod(0);
      const listener = vi.fn();
      count$.onChange(listener);

      launchPods(() => {
        count$.set(1);
        count$.set(2);
        count$.set(3);
      });

      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener).toHaveBeenCalledWith(3, 0);
    });

    it('flushes nested launches only when the outermost one closes', () => {
      const count$ = pod(0);
      const observedValues: number[] = [];
      satellite(() => {
        observedValues.push(count$.get());
      });

      launchPods(() => {
        launchPods(() => {
          count$.set(1);
        });
        expect(observedValues).toEqual([0]);
        count$.set(2);
      });

      expect(observedValues).toEqual([0, 2]);
    });

    it('makes writes visible to .get() and .peek() immediately inside the launch', () => {
      const count$ = pod(0);
      const doubled$ = pod(() => count$.get() * 2);

      launchPods(() => {
        count$.set(5);
        expect(count$.get()).toBe(5);
        expect(count$.peek()).toBe(5);
        expect(doubled$.get()).toBe(10);
      });
    });

    it('runs a satellite created inside the launch immediately', () => {
      const count$ = pod(0);
      const observedValues: number[] = [];

      launchPods(() => {
        satellite(() => {
          observedValues.push(count$.get());
        });
        expect(observedValues).toEqual([0]);
      });
    });
  });

  describe('the public API', () => {
    it('offers launchPods() as the only way to group updates', () => {
      const exportedNames = Object.keys(rocketState);

      expect(exportedNames).toContain('launchPods');
      expect(exportedNames.filter((name) => /^(begin|end|bundle)/.test(name))).toEqual([]);
    });
  });

  describe('exception safety', () => {
    it('propagates an error thrown inside the callback', () => {
      expect(() =>
        launchPods(() => {
          throw new Error('launch failed');
        }),
      ).toThrow('launch failed');
    });

    it('flushes the changes applied before the error', () => {
      const count$ = pod(0);
      const observedValues: number[] = [];
      satellite(() => {
        observedValues.push(count$.get());
      });

      expect(() =>
        launchPods(() => {
          count$.set(1);
          throw new Error('launch failed');
        }),
      ).toThrow();

      expect(observedValues).toEqual([0, 1]);
    });

    it('notifies normally on later updates after an error', () => {
      const count$ = pod(0);
      const observedValues: number[] = [];
      satellite(() => {
        observedValues.push(count$.get());
      });
      expect(() =>
        launchPods(() => {
          throw new Error('launch failed');
        }),
      ).toThrow();

      count$.set(1);

      expect(observedValues).toEqual([0, 1]);
    });
  });
});
