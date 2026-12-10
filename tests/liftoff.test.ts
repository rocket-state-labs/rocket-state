import { describe, it, expect, vi, afterEach } from 'vitest';
import { pod, satellite, liftoff, restorePods } from '../src';
import { getPodNode } from '../src/handle';

/** Number of subscribers currently attached to a pod (0 when none were ever attached). */
function countSubscribers(pod$: object): number {
  const subscribers = getPodNode(pod$).subscribers;
  if (subscribers === undefined) {
    return 0;
  }
  return subscribers instanceof Set ? subscribers.size : 1;
}

describe('liftoff()', () => {
  afterEach(() => {
    restorePods();
  });

  describe('promise form', () => {
    it('resolves with the truthy value once a pod becomes truthy', async () => {
      const userName$ = pod('');

      const ready = liftoff(userName$);
      userName$.set('Ada');

      await expect(ready).resolves.toBe('Ada');
    });

    it('resolves with the truthy value returned by a selector function', async () => {
      const count$ = pod(0);

      const ready = liftoff(() => count$.get() >= 3 && `reached ${count$.get()}`);
      count$.set(1);
      count$.set(3);

      await expect(ready).resolves.toBe('reached 3');
    });

    it('resolves immediately when the pod is already truthy', async () => {
      const isReady$ = pod(true);

      await expect(liftoff(isReady$)).resolves.toBe(true);
    });

    it('resolves only once, with the first truthy value', async () => {
      const count$ = pod(0);
      const resolvedValues: number[] = [];

      const ready = liftoff(count$).then((value) => {
        resolvedValues.push(value);
      });
      count$.set(1);
      count$.set(2);
      await ready;

      expect(resolvedValues).toEqual([1]);
      expect(countSubscribers(count$)).toBe(0);
    });

    it('rejects when the selector throws on its first run', async () => {
      const ready = liftoff(() => {
        throw new Error('selector failed');
      });

      await expect(ready).rejects.toThrow('selector failed');
    });

    it('leaves no subscriber behind when the selector throws on its first run', async () => {
      const count$ = pod(0);

      const ready = liftoff(() => {
        if (count$.get() === 0) {
          throw new Error('selector failed');
        }
        return count$.get();
      });

      await expect(ready).rejects.toThrow('selector failed');
      expect(countSubscribers(count$)).toBe(0);
    });
  });

  describe('callback form', () => {
    it('fires the callback once the pod becomes truthy', () => {
      const isReady$ = pod(false);
      const onReady = vi.fn();

      liftoff(isReady$, onReady);
      expect(onReady).not.toHaveBeenCalled();

      isReady$.set(true);
      expect(onReady).toHaveBeenCalledWith(true);
    });

    it('fires exactly once even if the value later toggles', () => {
      const isReady$ = pod(false);
      const onReady = vi.fn();
      liftoff(isReady$, onReady);

      isReady$.set(true);
      isReady$.set(false);
      isReady$.set(true);

      expect(onReady).toHaveBeenCalledTimes(1);
    });

    it('fires synchronously when the value is already truthy', () => {
      const isReady$ = pod(true);
      const onReady = vi.fn();

      liftoff(isReady$, onReady);

      expect(onReady).toHaveBeenCalledTimes(1);
    });

    it('returns a cancel function that prevents the callback when called before the value is truthy', () => {
      const isReady$ = pod(false);
      const onReady = vi.fn();

      const [cancel] = liftoff(isReady$, onReady);
      cancel();
      isReady$.set(true);

      expect(onReady).not.toHaveBeenCalled();
      expect(countSubscribers(isReady$)).toBe(0);
    });

    it('propagates an error thrown by the selector on its first run', () => {
      const onReady = vi.fn();

      expect(() =>
        liftoff(() => {
          throw new Error('selector failed');
        }, onReady),
      ).toThrow('selector failed');
      expect(onReady).not.toHaveBeenCalled();
    });

    it('never fires the callback and leaves no subscriber after the selector threw on its first run', () => {
      const count$ = pod(0);
      const onReady = vi.fn();
      expect(() =>
        liftoff(() => {
          if (count$.get() === 0) {
            throw new Error('selector failed');
          }
          return count$.get();
        }, onReady),
      ).toThrow();

      count$.set(3);

      expect(onReady).not.toHaveBeenCalled();
      expect(countSubscribers(count$)).toBe(0);
    });

    it('creates no subscriptions for pods read inside the callback', () => {
      const isReady$ = pod(true);
      const readInCallback$ = pod('value');
      const outerRun = vi.fn();
      satellite(() => {
        outerRun();
        liftoff(isReady$, () => {
          readInCallback$.get();
        });
      });

      readInCallback$.set('changed');

      expect(outerRun).toHaveBeenCalledTimes(1);
      expect(countSubscribers(readInCallback$)).toBe(0);
    });
  });

  describe('sources', () => {
    it('works with a child pod', () => {
      const state$ = pod({ ok: false, attempts: 0 });
      const onReady = vi.fn();
      liftoff(state$.ok, onReady);

      state$.attempts.set(1);
      expect(onReady).not.toHaveBeenCalled();

      state$.ok.set(true);
      expect(onReady).toHaveBeenCalledWith(true);
    });

    it('works with a computed pod', () => {
      const fuel$ = pod(10);
      const isFueled$ = pod(() => fuel$.get() >= 100);
      const onReady = vi.fn();
      liftoff(isFueled$, onReady);

      fuel$.set(50);
      expect(onReady).not.toHaveBeenCalled();

      fuel$.set(100);
      expect(onReady).toHaveBeenCalledTimes(1);
    });
  });
});
