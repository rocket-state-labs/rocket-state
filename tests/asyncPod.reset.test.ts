import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  launchPods,
  origin,
  pod,
  restorePods,
  satellite,
  type CancelReason,
  type InstrumentationEvent,
} from '../src';
import { asyncPod, onCancel } from '../src/async';
import { setInstrumentationListener } from '../src/instrumentation';
import { listenForDevToolsEvents } from './helpers/devtoolsEvents';

/** A request the test settles by hand. */
function createDeferred<Value>() {
  let resolve!: (value: Value) => void;
  const promise = new Promise<Value>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

/** Lets every promise that is already settled run what waits for it. */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('asyncPod(): resets, listeners that throw, and cancel functions', () => {
  afterEach(() => {
    setInstrumentationListener(undefined);
    restorePods();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe('a reset and a call in the same launch', () => {
    it('repeats the initial arguments, not the ones from before the reset', async () => {
      const requests: Array<[string, number]> = [];
      const receipts$ = asyncPod(
        async (owner: string, page: number) => {
          requests.push([owner, page]);
          return `${owner} page ${page}`;
        },
        { initialArgs: ['guest', 1] },
      );
      await receipts$.fetch('Ada', 4);

      await launchPods(() => {
        restorePods({ only: [receipts$.state] });
        return receipts$.refetch();
      });

      expect(requests[requests.length - 1]).toEqual(['guest', 1]);
      expect(receipts$.data.get()).toBe('guest page 1');
    });

    it('tells the request in flight of the reset before the next one starts', () => {
      const reasons: CancelReason[] = [];
      const orders$ = asyncPod(() => {
        onCancel((reason) => reasons.push(reason));
        return new Promise<string>(() => {});
      });
      void orders$.fetch();

      launchPods(() => {
        restorePods({ only: [orders$.state] });
        void orders$.fetch();
      });

      expect(reasons.map((reason) => reason.reset)).toEqual([true]);
      expect(orders$.isLoading.get()).toBe(true);
    });
  });

  describe('a reset that leaves a field of the state out', () => {
    it('still cancels the request in flight, and keeps the field', async () => {
      const account$ = pod<string | null>(null);
      const calls: Array<{ resolve: (value: string) => void; reason?: CancelReason }> = [];
      const order$ = asyncPod(() => {
        const deferred = createDeferred<string>();
        const call: (typeof calls)[number] = { resolve: deferred.resolve };
        calls.push(call);
        onCancel((reason) => {
          call.reason = reason;
        });
        return deferred.promise;
      });
      account$.set('Ada');
      const firstFetch = order$.fetch();
      calls[0].resolve('cache');
      await firstFetch;
      const inFlight = order$.refetch();

      restorePods({ except: [order$.data] });
      await settle();
      calls[1].resolve('private receipt for Ada');
      await inFlight;

      expect(account$.get()).toBeNull();
      expect(calls[1].reason?.reset).toBe(true);
      expect(order$.isLoading.get()).toBe(false);
      expect(order$.data.get()).toBe('cache');
    });
  });

  describe('a cancel function that fetches', () => {
    it('is not obeyed while its request is told of a reset: a reset is final', async () => {
      const requests: string[] = [];
      const checkout$ = asyncPod((account: string) => {
        requests.push(account);
        if (requests.length === 1) {
          onCancel((reason) => {
            if (reason.reset) {
              void checkout$.fetch(account);
            }
          });
        }
        return new Promise<string>(() => {});
      });
      const abandoned = checkout$.fetch('Ada');

      restorePods();
      await abandoned;

      expect(requests).toEqual(['Ada']);
      expect(checkout$.isLoading.get()).toBe(false);
      expect(checkout$.data.get()).toBeUndefined();
    });

    it('leaves the remembered arguments alone when its fetch is not obeyed', async () => {
      const requests: Array<[string, number]> = [];
      const results$ = asyncPod(
        (owner: string, page: number) => {
          requests.push([owner, page]);
          onCancel((reason) => {
            if (owner === 'Ada' && reason.reset) {
              void results$.fetch(owner, 99);
            }
          });
          return new Promise<string>(() => {});
        },
        { initialArgs: ['guest', 1] },
      );
      void results$.fetch('Ada', 3);

      restorePods({ only: [results$.state] });
      void results$.refetch();

      expect(requests).toEqual([
        ['guest', 1],
        ['Ada', 3],
        ['guest', 1],
      ]);
    });

    it('keeps the request that replaces its own from starting when it resets the pod', async () => {
      const account$ = pod('guest');
      const requests: Array<[string, string]> = [];
      const exporter$ = asyncPod((owner: string, document: string) => {
        requests.push([owner, document]);
        onCancel((reason) => {
          if (reason.replaced) {
            // A logout the request learns of as it is closed
            restorePods({ only: [account$, exporter$.state] });
          }
        });
        return new Promise<string>(() => {});
      });
      account$.set('Ada');
      void exporter$.fetch('Ada', 'draft');

      await exporter$.fetch('Ada', 'final');

      expect(account$.get()).toBe('guest');
      expect(requests).toEqual([['Ada', 'draft']]);
      expect(exporter$.isLoading.get()).toBe(false);
    });

    it('does the same when the reset is made inside a launch that is still open', async () => {
      const requests: string[] = [];
      const exporter$ = asyncPod((document: string) => {
        requests.push(document);
        onCancel(() => restorePods({ only: [exporter$.state] }));
        return new Promise<string>(() => {});
      });
      void exporter$.fetch('draft');

      const replacement = launchPods(() => exporter$.fetch('final'));
      await replacement;

      expect(requests).toEqual(['draft']);
      expect(exporter$.state.get()).toEqual({
        data: undefined,
        error: undefined,
        isLoading: false,
        isReady: false,
      });
    });

    it('forgets the arguments of the call a reset overtook: the next request starts from the first ones', async () => {
      const requests: Array<[string, number]> = [];
      const results$ = asyncPod(
        (owner: string, page: number) => {
          requests.push([owner, page]);
          onCancel((reason) => {
            if (reason.replaced) {
              restorePods({ only: [results$.state] });
            }
          });
          return new Promise<string>(() => {});
        },
        { initialArgs: ['guest', 1] },
      );

      await results$.fetch('Ada', 7);
      void results$.refetch();

      expect(requests).toEqual([
        ['guest', 1],
        ['guest', 1],
      ]);
    });

    it('is told at once when it registers with a request that was already replaced', () => {
      const aborted: string[] = [];
      let hasRefetched = false;
      const detail$ = asyncPod((id: string) => {
        if (!hasRefetched) {
          // A callback the fetcher calls before it registers its cancel function
          hasRefetched = true;
          void detail$.fetch('new selection');
        }
        onCancel((reason) => {
          if (reason.replaced) {
            aborted.push(id);
          }
        });
        return new Promise<string>(() => {});
      });

      void detail$.fetch('old selection');

      expect(aborted).toEqual(['old selection']);
    });

    it('does not make a pod it reads a dependency of the satellite that replaced the request', () => {
      const query$ = pod('boots');
      const abortsExpensiveRequests$ = pod(false);
      const requests: string[] = [];
      const results$ = asyncPod((query: string) => {
        requests.push(query);
        onCancel(() => {
          abortsExpensiveRequests$.get();
        });
        return new Promise<string[]>(() => {});
      });
      const [stop] = satellite(() => {
        void results$.fetch(query$.get());
      });
      query$.set('ropes');

      abortsExpensiveRequests$.set(true);

      stop();
      expect(requests).toEqual(['boots', 'ropes']);
    });
  });

  describe('a listener of isLoading that acts on the request that is starting', () => {
    it('keeps a request it cancels from ever reaching the fetcher', async () => {
      const starts: string[] = [];
      const fulfillment$ = asyncPod(async (order: string) => {
        starts.push(order);
        return order;
      });
      const [stopListening] = fulfillment$.isLoading.onChange((isLoading) => {
        if (isLoading) {
          fulfillment$.cancel();
        }
      });

      await fulfillment$.fetch('A');
      stopListening();

      expect(starts).toEqual([]);
      expect(fulfillment$.isLoading.get()).toBe(false);
      expect(fulfillment$.data.get()).toBeUndefined();
    });

    it('starts one request, the newer one, when it replaces the request', async () => {
      const starts: string[] = [];
      const fulfillment$ = asyncPod(async (order: string) => {
        starts.push(order);
        return order;
      });
      let replacement: Promise<void> | undefined;
      const [stopListening] = fulfillment$.isLoading.onChange((isLoading) => {
        if (isLoading && replacement === undefined) {
          replacement = fulfillment$.fetch('B');
        }
      });

      await fulfillment$.fetch('A');
      await replacement;
      stopListening();

      expect(starts).toEqual(['B']);
      expect(fulfillment$.data.get()).toBe('B');
    });
  });

  describe('a listener that throws', () => {
    it('does not keep the request from starting, or from settling', async () => {
      const reported = vi.fn();
      vi.stubGlobal('reportError', reported);
      let requestCount = 0;
      const inbox$ = asyncPod(async () => {
        requestCount += 1;
        return ['message'];
      });
      const [stopListening] = inbox$.isLoading.onChange((isLoading) => {
        if (isLoading) {
          throw new Error('loading observer failed');
        }
      });

      await expect(inbox$.fetch()).resolves.toBeUndefined();
      stopListening();

      expect(requestCount).toBe(1);
      expect(inbox$.isLoading.get()).toBe(false);
      expect(inbox$.data.get()).toEqual(['message']);
      expect(reported).toHaveBeenCalledTimes(1);
    });

    it('is reported, and rejects nothing, when it throws at the response', async () => {
      const reported = vi.fn();
      vi.stubGlobal('reportError', reported);
      const unhandled = vi.fn();
      process.on('unhandledRejection', unhandled);
      const request$ = asyncPod(async () => 'successful response');
      const [stopListening] = request$.data.onChange(() => {
        throw new Error('UI subscriber failed');
      });

      await request$.fetch();
      await settle();
      process.off('unhandledRejection', unhandled);
      stopListening();

      expect(request$.data.get()).toBe('successful response');
      expect(unhandled).not.toHaveBeenCalled();
      expect((reported.mock.calls[0][0] as Error).message).toBe('UI subscriber failed');
    });
  });

  describe('DevTools', () => {
    it('says where the reset came from', async () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const invoices$ = asyncPod(async (account: string) => [`Invoice for ${account}`], {
        identify: 'Invoices',
      });
      await invoices$.fetch('Ada');

      restorePods({ only: [invoices$.state] }, origin('Logout'));

      const lastEvent = events[events.length - 1];
      expect(lastEvent.action).toMatchObject({ status: 'reset' });
      expect(lastEvent.origin).toBe('Logout');
    });

    it('reports a request that starts before a listener of isLoading replaces it', async () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const work$ = asyncPod(async (selection: string) => selection, { identify: 'Work queue' });
      let replacement: Promise<void> | undefined;
      const [stopListening] = work$.isLoading.onChange((isLoading) => {
        if (isLoading && replacement === undefined) {
          replacement = work$.fetch('B', origin('Open B'));
        }
      });

      await work$.fetch('A', origin('Open A'));
      await replacement;
      stopListening();

      const steps = events.map((event) => [
        event.origin,
        (event.action as { status: string; args: unknown[] }).status,
        (event.action as { status: string; args: unknown[] }).args,
        (event.value as { isLoading: boolean }).isLoading,
      ]);
      expect(steps).toEqual([
        ['Open A', 'loading', ['A'], true],
        ['Open B', 'loading', ['B'], true],
        ['Open B', 'success', ['B'], false],
      ]);
    });

    it('reports a request that starts before a listener of isLoading cancels it', async () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const work$ = asyncPod(async (selection: string) => selection, { identify: 'Work queue' });
      const [stopListening] = work$.isLoading.onChange((isLoading) => {
        if (isLoading) {
          work$.cancel(origin('Close A'));
        }
      });

      await work$.fetch('A', origin('Open A'));
      stopListening();

      const steps = events.map((event) => [
        event.origin,
        (event.action as { status: string }).status,
        (event.value as { isLoading: boolean }).isLoading,
      ]);
      expect(steps).toEqual([
        ['Open A', 'loading', true],
        ['Close A', 'cancelled', false],
      ]);
    });

    it('says where a reset came from that left a field of the state out', async () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const invoices$ = asyncPod(async (account: string) => [`Invoice for ${account}`], {
        identify: 'Invoices',
      });
      await invoices$.fetch('Ada');

      restorePods({ except: [invoices$.data] }, origin('Logout'));

      const lastEvent = events[events.length - 1];
      expect(lastEvent.action).toMatchObject({ status: 'reset' });
      expect(lastEvent.origin).toBe('Logout');
    });

    it('reports no reset for a pod that never fetched', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const invoices$ = asyncPod(async () => ['Invoice'], { identify: 'Invoices' });

      restorePods({ only: [invoices$.state] });
      invoices$.cancel();

      expect(events).toEqual([]);
    });
  });
});
