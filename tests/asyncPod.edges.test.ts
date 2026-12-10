import { describe, it, expect, vi, afterEach } from 'vitest';
import { pod, restorePods, satellite, type InstrumentationEvent } from '../src';
import { asyncPod, onCancel } from '../src/async';
import { setInstrumentationListener } from '../src/instrumentation';
import { listenForDevToolsEvents } from './helpers/devtoolsEvents';

/** A request the test settles by hand. */
function createDeferred<Value>() {
  let resolve!: (value: Value) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<Value>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

describe('asyncPod(): the edges of cancelling and starting', () => {
  afterEach(() => {
    setInstrumentationListener(undefined);
    restorePods();
  });

  describe('.cancel() when a cancel function throws', () => {
    it('still shows that nothing is loading', () => {
      const user$ = asyncPod(() => {
        onCancel(() => {
          throw new Error('abort failed');
        });
        return new Promise<string>(() => {});
      });
      void user$.fetch();
      expect(user$.isLoading.get()).toBe(true);

      expect(() => user$.cancel()).toThrow('abort failed');

      expect(user$.isLoading.get()).toBe(false);
    });
  });

  describe('a cancel function that fetches again', () => {
    it('leaves the pod loading when .cancel() made it do so', async () => {
      const answer = createDeferred<string>();
      let shouldRetry = true;
      const user$ = asyncPod((id: string) => {
        onCancel(() => {
          if (shouldRetry) {
            shouldRetry = false;
            void user$.fetch('retry');
          }
        });
        return id === 'retry' ? answer.promise : new Promise<string>(() => {});
      });
      void user$.fetch('first');

      user$.cancel();
      expect(user$.isLoading.get()).toBe(true);

      answer.resolve('Ada');
      await answer.promise;
      expect(user$.data.get()).toBe('Ada');
      expect(user$.isLoading.get()).toBe(false);
    });

    it('calls the fetcher once for it when the request was being replaced', async () => {
      const calls: number[] = [];
      let hasFetchedFromCancel = false;
      const page$ = asyncPod((page: number) => {
        calls.push(page);
        onCancel((reason) => {
          if (reason.replaced && !hasFetchedFromCancel) {
            hasFetchedFromCancel = true;
            void page$.fetch(50);
          }
        });
        return Promise.resolve(`page ${page}`);
      });

      void page$.fetch(1);
      const replacing = page$.fetch(2);
      await replacing;
      await Promise.resolve();

      // The request the cancel function asked for is the last one asked for: it stays
      expect(calls).toEqual([1, 50]);
      expect(page$.data.get()).toBe('page 50');
      expect(page$.isLoading.get()).toBe(false);
    });

    it('resolves the promise of the request that gave way', async () => {
      let hasFetchedFromCancel = false;
      const page$ = asyncPod((page: number) => {
        onCancel(() => {
          if (!hasFetchedFromCancel) {
            hasFetchedFromCancel = true;
            void page$.fetch(50);
          }
        });
        return new Promise<number>(() => {});
      });
      void page$.fetch(1);

      await expect(page$.fetch(2)).resolves.toBeUndefined();
    });
  });

  describe('onCancel()', () => {
    it('refuses what is not a function, where the mistake is made', async () => {
      let thrown: unknown;
      const user$ = asyncPod(() => {
        try {
          onCancel(undefined as unknown as () => void);
        } catch (error) {
          thrown = error;
        }
        return Promise.resolve('Ada');
      });

      await user$.fetch();

      expect(thrown).toBeInstanceOf(TypeError);
      expect((thrown as Error).message).toBe('Rocket State: onCancel() takes a function');
      expect(() => user$.cancel()).not.toThrow();
    });
  });

  describe('a fetcher that reads pods', () => {
    it('does not make the satellite that called .fetch() depend on them', () => {
      const query$ = pod('rocket');
      const token$ = pod('token-1');
      const fetcher = vi.fn((query: string) => Promise.resolve(`${query} with ${token$.get()}`));
      const results$ = asyncPod(fetcher);
      satellite(() => {
        void results$.fetch(query$.get());
      });
      expect(fetcher).toHaveBeenCalledTimes(1);

      token$.set('token-2');
      expect(fetcher).toHaveBeenCalledTimes(1);

      query$.set('pod');
      expect(fetcher).toHaveBeenCalledTimes(2);
    });

    it('does not make a computed pod that called .fetch() depend on them', () => {
      const token$ = pod('token-1');
      const fetcher = vi.fn(() => Promise.resolve(token$.get()));
      const results$ = asyncPod(fetcher);
      const started$ = pod(() => {
        void results$.refetch();
        return true;
      });
      const reader = vi.fn(() => void started$.get());
      satellite(reader);

      token$.set('token-2');

      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(reader).toHaveBeenCalledTimes(1);
    });
  });

  describe('a rejection without a reason', () => {
    it('still leaves an error to read', async () => {
      const user$ = asyncPod(() => Promise.reject<string>(undefined));

      await user$.fetch();

      expect(user$.error.get()).toBeInstanceOf(Error);
      expect((user$.error.get() as Error).message).toBe(
        'Rocket State: the request was rejected without a reason',
      );
    });

    it('keeps any other reason as it is, also null', async () => {
      const user$ = asyncPod((reason: unknown) => Promise.reject<string>(reason));

      await user$.fetch(null);
      expect(user$.error.get()).toBeNull();

      await user$.fetch('offline');
      expect(user$.error.get()).toBe('offline');
    });
  });

  describe('in DevTools', () => {
    it('names a labelled async pod as what woke a reaction', async () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const user$ = asyncPod(() => Promise.resolve('Ada'), { identify: 'User' });
      satellite(() => void user$.data.get(), { identify: 'Greeting' });

      await user$.fetch();

      const runs = events.filter((event) => event.identify === 'Greeting');
      expect(runs.map((event) => event.triggeredBy)).toEqual([[], ['User.data']]);
      // The state pod inside reports nothing of its own
      expect(events.filter((event) => event.source === 'pod')).toEqual([]);
    });
  });
});
