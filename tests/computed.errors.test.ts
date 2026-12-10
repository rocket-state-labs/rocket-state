import { describe, it, expect, vi, afterEach } from 'vitest';
import { liftoff, pod, restorePods, satellite } from '../src';

/**
 * A computed pod whose function throws hands the error to whoever reads it, at the
 * read. So the reader's own `try` / `catch` decides what happens, and a reader that
 * caught the error hears of it when the pod can be worked out again.
 */
describe('a computed pod that throws', () => {
  afterEach(() => {
    restorePods();
  });

  function createParser() {
    const text$ = pod('1');
    const parsed$ = pod(() => {
      const value = Number(text$.get());
      if (Number.isNaN(value)) {
        throw new Error(`not a number: ${text$.get()}`);
      }
      return value;
    });
    return { text$, parsed$ };
  }

  describe('read inside a try / catch', () => {
    it('is caught by a satellite when the pod starts to fail', () => {
      const { text$, parsed$ } = createParser();
      const seen: Array<number | string> = [];
      satellite(() => {
        try {
          seen.push(parsed$.get());
        } catch (error) {
          seen.push((error as Error).message);
        }
      });

      expect(() => text$.set('abc')).not.toThrow();

      expect(seen).toEqual([1, 'not a number: abc']);
    });

    it('is caught by another computed pod, which gives its fallback', () => {
      const { text$, parsed$ } = createParser();
      const safe$ = pod(() => {
        try {
          return parsed$.get();
        } catch {
          return -1;
        }
      });
      const seen: number[] = [];
      satellite(() => {
        seen.push(safe$.get());
      });

      text$.set('abc');
      text$.set('7');

      expect(seen).toEqual([1, -1, 7]);
    });

    it('wakes the satellite again when the failing input is fixed', () => {
      const { text$, parsed$ } = createParser();
      const seen: Array<number | string> = [];
      satellite(() => {
        try {
          seen.push(parsed$.get());
        } catch {
          seen.push('failed');
        }
      });

      text$.set('abc');
      text$.set('2');

      expect(seen).toEqual([1, 'failed', 2]);
    });

    it('wakes a satellite whose very first read failed', () => {
      const { text$, parsed$ } = createParser();
      text$.set('abc');
      const seen: Array<number | string> = [];
      satellite(() => {
        try {
          seen.push(parsed$.get());
        } catch {
          seen.push('failed');
        }
      });

      text$.set('3');

      expect(seen).toEqual(['failed', 3]);
    });

    it('tells the reader when the pod comes back to the value from before the failure', () => {
      const { text$, parsed$ } = createParser();
      const seen: Array<number | string> = [];
      satellite(() => {
        try {
          seen.push(parsed$.get());
        } catch {
          seen.push('failed');
        }
      });

      text$.set('abc');
      text$.set('1');

      expect(seen).toEqual([1, 'failed', 1]);
    });

    it('never serves the value from before the failure to a subscribed reader', () => {
      const { text$, parsed$ } = createParser();
      text$.set('abc');
      satellite(() => {
        try {
          parsed$.get();
        } catch {}
      });

      expect(() => parsed$.get()).toThrow('not a number: abc');
      expect(() => parsed$.peek()).toThrow('not a number: abc');
    });

    it('lets a liftoff selector that caught the error fire once the pod works', () => {
      const { text$, parsed$ } = createParser();
      text$.set('abc');
      const onReady = vi.fn();
      liftoff(() => {
        try {
          return parsed$.get() > 5;
        } catch {
          return false;
        }
      }, onReady);

      text$.set('9');

      expect(onReady).toHaveBeenCalledTimes(1);
    });
  });

  describe('read without a try / catch', () => {
    it('throws from the write that made it fail, and the satellite runs again after the fix', () => {
      const { text$, parsed$ } = createParser();
      const seen: number[] = [];
      satellite(() => {
        seen.push(parsed$.get());
      });

      expect(() => text$.set('abc')).toThrow('not a number: abc');
      text$.set('4');

      expect(seen).toEqual([1, 4]);
    });
  });
});
