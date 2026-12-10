import { describe, it, expect, afterEach } from 'vitest';
import { launchPods, pod, restorePods, satellite, type AsyncPod } from '../src';
import { asyncPod, onCancel } from '../src/async';

/** Lets every promise callback that is due run. */
function letResponsesArrive(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * An invoices pod whose first request, told it is replaced, runs `whenReplaced`
 * (which may fetch, cancel or reset). Every request resolves with its order.
 */
function createInvoices(whenReplaced: (invoices$: AsyncPod<string, [order: string]>) => void) {
  const calls: string[] = [];
  const invoices$: AsyncPod<string, [order: string]> = asyncPod((order: string) => {
    calls.push(order);
    if (order === 'previous') {
      onCancel((reason) => {
        if (reason.replaced) whenReplaced(invoices$);
      });
      return new Promise<string>(() => {});
    }
    return Promise.resolve(order);
  });
  return { invoices$, calls };
}

describe('asyncPod(): what a cancel function does while its request is replaced', () => {
  afterEach(() => {
    restorePods();
  });

  it('sends no replacing request when it starts a recovery and cancels it at once', async () => {
    const { invoices$, calls } = createInvoices((invoices) => {
      void invoices.fetch('recovery');
      invoices.cancel();
    });
    void invoices$.fetch('previous');

    await invoices$.fetch('manual edit');
    await letResponsesArrive();

    expect(calls).toEqual(['previous', 'recovery']);
    expect(invoices$.data.get()).toBeUndefined();
    expect(invoices$.isLoading.get()).toBe(false);
  });

  it('sends no replacing request for the same cancel made inside launchPods()', async () => {
    const { invoices$, calls } = createInvoices((invoices) => {
      void invoices.fetch('recovery');
      invoices.cancel();
    });
    void invoices$.fetch('previous');

    launchPods(() => void invoices$.fetch('manual edit'));
    await letResponsesArrive();

    expect(calls).toEqual(['previous', 'recovery']);
    expect(invoices$.data.get()).toBeUndefined();
    expect(invoices$.isLoading.get()).toBe(false);
  });

  it('keeps the recovery it started and sends no replacing request', async () => {
    const { invoices$, calls } = createInvoices((invoices) => {
      void invoices.fetch('recovery');
    });
    void invoices$.fetch('previous');

    await invoices$.fetch('manual edit');
    await letResponsesArrive();

    expect(calls).toEqual(['previous', 'recovery']);
    expect(invoices$.data.get()).toBe('recovery');
  });

  it('keeps the request it started after cancelling another', async () => {
    const { invoices$, calls } = createInvoices((invoices) => {
      void invoices.fetch('recovery');
      invoices.cancel();
      void invoices.fetch('final');
    });
    void invoices$.fetch('previous');

    await invoices$.fetch('manual edit');
    await letResponsesArrive();

    expect(calls).toEqual(['previous', 'recovery', 'final']);
    expect(invoices$.data.get()).toBe('final');
  });

  it('sends the replacing request when it only cancels, with nothing else in flight', async () => {
    const { invoices$, calls } = createInvoices((invoices) => invoices.cancel());
    void invoices$.fetch('previous');

    await invoices$.fetch('manual edit');
    await letResponsesArrive();

    expect(calls).toEqual(['previous', 'manual edit']);
    expect(invoices$.data.get()).toBe('manual edit');
    expect(invoices$.isLoading.get()).toBe(false);
  });
});

describe('asyncPod(): .cancel() when a cancel function and a listener both throw', () => {
  afterEach(() => {
    restorePods();
  });

  function createQuote(cleanupError: Error | undefined, listenerError: Error | undefined) {
    const steps: string[] = [];
    const quote$ = asyncPod(() => {
      onCancel(() => {
        steps.push('close transport');
        if (cleanupError !== undefined) throw cleanupError;
      });
      onCancel(() => steps.push('remove progress callback'));
      return new Promise<number>(() => {});
    });
    const [stop] = quote$.isLoading.onChange((isLoading) => {
      if (isLoading) return;
      steps.push('publish idle');
      if (listenerError !== undefined) throw listenerError;
    });
    return { quote$, steps, stop };
  }

  it('throws the error of the cancel function, which came first', () => {
    const cleanupError = new Error('transport would not close');
    const { quote$, steps, stop } = createQuote(cleanupError, new Error('telemetry failed'));
    void quote$.fetch();

    expect(() => quote$.cancel()).toThrow(cleanupError);
    stop();

    expect(steps).toEqual(['close transport', 'remove progress callback', 'publish idle']);
    expect(quote$.isLoading.get()).toBe(false);
  });

  it('throws the same error when it is called inside launchPods()', () => {
    const cleanupError = new Error('transport would not close');
    const { quote$, steps, stop } = createQuote(cleanupError, new Error('telemetry failed'));
    void quote$.fetch();

    expect(() => launchPods(() => quote$.cancel())).toThrow(cleanupError);
    stop();

    expect(steps).toEqual(['close transport', 'remove progress callback', 'publish idle']);
  });

  it("throws the listener's error when no cancel function throws", () => {
    const listenerError = new Error('telemetry failed');
    const { quote$, stop } = createQuote(undefined, listenerError);
    void quote$.fetch();

    expect(() => quote$.cancel()).toThrow(listenerError);
    stop();
  });
});

describe('asyncPod(): taking up the promise a fetcher returns', () => {
  afterEach(() => {
    restorePods();
  });

  it('records no dependency for a pod that a `then` getter reads', async () => {
    const page$ = pod('invoices');
    const channel$ = pod('primary');
    const requested: string[] = [];
    let thenReads = 0;
    const query$ = asyncPod((page: string) => {
      requested.push(page);
      const answer = Promise.resolve(page);
      Object.defineProperty(answer, 'then', {
        get() {
          thenReads += 1;
          channel$.get();
          return Promise.prototype.then;
        },
      });
      return answer;
    });
    const [stop] = satellite(() => void query$.fetch(page$.get()));
    await letResponsesArrive();

    channel$.set('standby');
    page$.set('receipts');
    await letResponsesArrive();
    stop();

    expect(requested).toEqual(['invoices', 'receipts']);
    expect(thenReads).toBe(2);
    expect(query$.data.get()).toBe('receipts');
  });

  it('records no dependency for a pod that the `then` getter of a subclass of Promise reads', async () => {
    const page$ = pod('invoices');
    const channel$ = pod('primary');
    const requested: string[] = [];
    let thenReads = 0;
    class RegionalTransport<Value> extends Promise<Value> {}
    const query$ = asyncPod((page: string) => {
      requested.push(page);
      const transport = new RegionalTransport<string>((resolve) => resolve(page));
      Object.defineProperty(transport, 'then', {
        get() {
          thenReads += 1;
          channel$.get();
          return Promise.prototype.then;
        },
      });
      return transport;
    });
    const [stop] = satellite(() => void query$.fetch(page$.get()));
    await letResponsesArrive();

    channel$.set('standby');
    await letResponsesArrive();
    stop();

    expect(requested).toEqual(['invoices']);
    expect(thenReads).toBe(1);
    expect(query$.data.get()).toBe('invoices');
  });
});

/**
 * What a fetcher may return besides an ordinary promise. Each gives back `answer` for
 * a first request; `failure` is what the request fails with, `undefined` for a success.
 */
const attachmentError = new Error('the adapter could not attach progress telemetry');
const ATTACHMENTS: Array<{
  name: string;
  failure: Error | undefined;
  data: string | undefined;
  answer: () => unknown;
}> = [
  {
    name: 'a native promise whose `then` getter throws',
    failure: attachmentError,
    data: undefined,
    answer: () => {
      const reply = Promise.resolve('approved');
      Object.defineProperty(reply, 'then', {
        get() {
          throw attachmentError;
        },
      });
      return reply;
    },
  },
  {
    name: 'a subclass of Promise whose `then` throws when it is called',
    failure: attachmentError,
    data: undefined,
    answer: () => {
      class FailingReply<Value> extends Promise<Value> {
        override then(): never {
          throw attachmentError;
        }
      }
      return new FailingReply<string>((resolve) => resolve('approved'));
    },
  },
  {
    name: 'a `then` that throws after it attached the callbacks',
    failure: attachmentError,
    data: undefined,
    answer: () => ({
      then(onFulfilled: (value: string) => void) {
        setTimeout(() => onFulfilled('approved'), 0);
        throw attachmentError;
      },
    }),
  },
  {
    name: 'a `then` that calls back twice',
    failure: undefined,
    data: 'first',
    answer: () => ({
      then(onFulfilled: (value: string) => void, onRejected: (reason: unknown) => void) {
        setTimeout(() => {
          onFulfilled('first');
          onFulfilled('second');
          onRejected(attachmentError);
        }, 0);
      },
    }),
  },
  {
    name: 'a thenable that is not a Promise',
    failure: undefined,
    data: 'approved',
    answer: () => ({
      then(onFulfilled: (value: string) => void) {
        setTimeout(() => onFulfilled('approved'), 0);
      },
    }),
  },
  {
    name: 'a plain value',
    failure: undefined,
    data: 'approved',
    answer: () => 'approved',
  },
  {
    name: 'nothing at all',
    failure: undefined,
    data: undefined,
    answer: () => undefined,
  },
];

describe('asyncPod(): a fetcher whose answer goes wrong as it is taken up', () => {
  afterEach(() => {
    restorePods();
  });

  function createQuote(answer: () => unknown) {
    let calls = 0;
    const quote$ = asyncPod((_key?: string) => {
      calls += 1;
      return (calls === 1 ? answer() : Promise.resolve('retried')) as Promise<string>;
    });
    return quote$;
  }

  for (const attachment of ATTACHMENTS) {
    for (const call of ['fetch', 'refetch'] as const) {
      it(`settles .${call}() for ${attachment.name}`, async () => {
        const quote$ = createQuote(attachment.answer);

        await expect(quote$[call]()).resolves.toBeUndefined();
        await letResponsesArrive();

        expect(quote$.error.get()).toBe(attachment.failure);
        expect(quote$.data.get()).toBe(attachment.data);
        expect(quote$.isLoading.get()).toBe(false);
      });
    }
  }

  it('lets a retry succeed after an answer that failed as it was taken up', async () => {
    const quote$ = createQuote(ATTACHMENTS[0]!.answer);
    await quote$.fetch('quotes');

    await quote$.refetch();

    expect(quote$.data.get()).toBe('retried');
    expect(quote$.error.get()).toBeUndefined();
    expect(quote$.isLoading.get()).toBe(false);
  });

  it('settles into nothing when the request that failed so was replaced meanwhile', async () => {
    const quote$ = createQuote(ATTACHMENTS[0]!.answer);
    void quote$.fetch('quotes');
    await quote$.fetch('other');
    await letResponsesArrive();

    expect(quote$.error.get()).toBeUndefined();
    expect(quote$.data.get()).toBe('retried');
  });

  it('stores an Error for an answer that fails with undefined as it is taken up', async () => {
    const quote$ = createQuote(() => ({
      then() {
        throw undefined;
      },
    }));
    await quote$.fetch();

    expect(quote$.error.get()).toBeInstanceOf(Error);
    expect(quote$.isLoading.get()).toBe(false);
  });
});

describe('asyncPod(): response adapters', () => {
  afterEach(() => {
    restorePods();
  });

  /** One quote pod; its first request answers as `mode` says, a retry is approved. */
  function createReceiptQuote(
    mode: 'attachment-throws' | 'ordinary-http-error' | 'fetcher-throws',
  ) {
    let calls = 0;
    return asyncPod(
      (_key?: string): Promise<{ receipt: string }> => {
        calls += 1;
        if (calls > 1) return Promise.resolve({ receipt: 'approved' });
        if (mode === 'fetcher-throws') throw attachmentError;
        if (mode === 'ordinary-http-error') return Promise.reject(new Error('Courier busy'));
        const reply = Promise.resolve({ receipt: 'approved' });
        Object.defineProperty(reply, 'then', {
          get() {
            throw attachmentError;
          },
        });
        return reply;
      },
      { initialData: { receipt: 'cached' } },
    );
  }

  for (const mode of ['attachment-throws', 'ordinary-http-error', 'fetcher-throws'] as const) {
    it(`settles the first request into error, then retries, for ${mode}`, async () => {
      const quote$ = createReceiptQuote(mode);

      await expect(quote$.fetch('quotes')).resolves.toBeUndefined();
      expect(quote$.isLoading.get()).toBe(false);
      expect(quote$.error.get()).toBeInstanceOf(Error);
      expect(quote$.data.get()).toEqual({ receipt: 'cached' });

      await quote$.refetch();
      expect(quote$.data.get()).toEqual({ receipt: 'approved' });
    });
  }
});
