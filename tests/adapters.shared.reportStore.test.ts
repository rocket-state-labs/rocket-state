import { describe, it, expect, expectTypeOf, vi, afterEach } from 'vitest';
import { reportStore, rocketStateMcp, type StoreSubscription } from '../src/adapters';
import { rocketStateReduxDevTools } from '../src/devtools';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';

/**
 * A store of a library that tells its listener what happened, and returns from
 * `subscribe` whatever `endWith` makes of the function that removes the listener.
 */
function createStore(
  endWith: (removeListener: () => void) => StoreSubscription = (remove) => remove,
) {
  let count = 0;
  const listeners = new Set<(change: { type: string; by: string }) => void>();
  const calls = { subscribe: 0, getSnapshot: 0 };
  return {
    calls,
    subscribe(listener: (change: { type: string; by: string }) => void): StoreSubscription {
      calls.subscribe += 1;
      listeners.add(listener);
      return endWith(() => listeners.delete(listener));
    },
    getSnapshot() {
      calls.getSnapshot += 1;
      return { count };
    },
    add(by = 'AddButton') {
      count += 1;
      listeners.forEach((listener) => listener({ type: 'added', by }));
    },
    listenerCount: () => listeners.size,
  };
}

type TestStore = ReturnType<typeof createStore>;

const stops: Array<() => void> = [];

function report(
  store: TestStore,
  options: Parameters<typeof reportStore<[{ type: string; by: string }]>>[2],
) {
  const stop = reportStore((listener) => store.subscribe(listener), store.getSnapshot, options);
  stops.push(stop);
  return stop;
}

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  rocketStateReduxDevTools.disable();
  vi.unstubAllGlobals();
});

describe('reportStore and the cause of a change', () => {
  it('reports what `describeChange` reads from the listener’s arguments as the action and origin', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    report(store, {
      identify: 'Counter',
      describeChange: (change) => ({ action: { type: change.type }, origin: change.by }),
    });
    store.add('Toolbar');
    await untilSent();

    expect(sentEvents(requests)[1]).toMatchObject({
      value: { count: 1 },
      action: { type: 'added' },
      origin: 'Toolbar',
    });
  });

  it('reports the change without a cause when `describeChange` returns nothing', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    report(store, { identify: 'Counter', describeChange: () => undefined });
    store.add();
    await untilSent();

    const change = sentEvents(requests)[1];
    expect(change.value).toEqual({ count: 1 });
    expect('action' in change || 'origin' in change).toBe(false);
  });

  it('reports the change without a cause, and throws nothing into the store, when `describeChange` throws', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    report(store, {
      identify: 'Counter',
      describeChange: () => {
        throw new Error('not a change it knows');
      },
    });

    expect(() => store.add()).not.toThrow();
    await untilSent();
    expect(sentEvents(requests)[1].value).toEqual({ count: 1 });
  });

  it('never takes what the library hands its listener for a cause by itself', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    stops.push(reportStore(store.subscribe, store.getSnapshot, { identify: 'Counter' }));
    store.add();
    await untilSent();

    expect('action' in sentEvents(requests)[1]).toBe(false);
  });

  it('reads the types of the listener’s arguments from `subscribe`', () => {
    const store = createStore();
    stops.push(
      reportStore(store.subscribe, store.getSnapshot, {
        identify: 'Counter',
        describeChange: (change) => {
          expectTypeOf(change).toEqualTypeOf<{ type: string; by: string }>();
          return { action: change.type };
        },
      }),
    );
  });

  it('takes the types of the listener’s arguments from `describeChange` when `subscribe` is written inline', () => {
    const store = createStore();
    stops.push(
      reportStore((listener) => store.subscribe(listener), store.getSnapshot, {
        identify: 'Counter',
        describeChange: (change: { type: string; by: string }) => ({ origin: change.by }),
      }),
    );
    type Listener = Parameters<Parameters<typeof reportStore<[{ type: string }]>>[0]>[0];

    expectTypeOf<Listener>().toEqualTypeOf<(change: { type: string }) => void>();
  });

  it('gives `describeChange` arguments of type `unknown` when nothing says what they are', () => {
    type Options = Parameters<typeof reportStore>[2];
    type DescribeChange = NonNullable<Options['describeChange']>;

    expectTypeOf<Parameters<DescribeChange>>().toEqualTypeOf<unknown[]>();
  });
});

describe('reportStore and the shape of what `subscribe` returns', () => {
  const shapes: Array<[string, (remove: () => void) => StoreSubscription]> = [
    ['a function', (remove) => remove],
    ['an object with `unsubscribe` (RxJS, XState)', (remove) => ({ unsubscribe: remove })],
    ['an object with `remove` (React Native)', (remove) => ({ remove })],
    ['an object with `destroy` (NgRx `watchState`)', (remove) => ({ destroy: remove })],
  ];

  for (const [shape, endWith] of shapes) {
    it(`removes its listener when \`subscribe\` returns ${shape}`, () => {
      captureRequests();
      rocketStateMcp.enable();
      const store = createStore(endWith);
      report(store, { identify: 'Counter' })();

      expect(store.listenerCount()).toBe(0);
    });
  }

  it('calls a method of a class on its object', () => {
    captureRequests();
    rocketStateMcp.enable();
    class Subscription {
      isClosed = false;
      unsubscribe(): void {
        this.isClosed = true;
      }
    }
    const subscription = new Subscription();
    report(
      createStore(() => subscription),
      { identify: 'Counter' },
    )();

    expect(subscription.isClosed).toBe(true);
  });

  it('throws nothing when `subscribe` returns nothing, or an object it cannot end', () => {
    captureRequests();
    rocketStateMcp.enable();
    const endsNothing = report(
      createStore(() => undefined),
      { identify: 'Counter' },
    );
    const strange = { unsubscribe: 'not a function' } as unknown as StoreSubscription;
    const endsStrange = report(
      createStore(() => strange),
      { identify: 'Other' },
    );

    expect(endsNothing).not.toThrow();
    expect(endsStrange).not.toThrow();
  });

  it('reports no more of a store whose subscription it could not end', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore(() => undefined);
    report(store, { identify: 'Counter', describeChange: () => ({ action: 'added' }) })();
    store.add();
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([{ count: 0 }, undefined]);
  });
});

describe('reportStore and a listener called as it is added', () => {
  it('reports the store once as it is connected', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    stops.push(
      reportStore(
        (listener) => {
          const remove = store.subscribe(listener);
          listener();
          return remove;
        },
        store.getSnapshot,
        { identify: 'Counter' },
      ),
    );
    await untilSent();

    expect(sentEvents(requests)).toHaveLength(1);
  });

  it('throws nothing when `getSnapshot` makes the store call its listener as the report connects', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = createStore();
    let isFirstRead = true;
    const readAndTouch = () => {
      if (isFirstRead) {
        isFirstRead = false;
        store.add();
      }
      return store.getSnapshot();
    };
    stops.push(
      reportStore((listener) => store.subscribe(listener), readAndTouch, { identify: 'Lazy' }),
    );
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([{ count: 1 }]);
  });
});
