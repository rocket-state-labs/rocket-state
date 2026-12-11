import ts from 'typescript';
import { describe, it, expect, vi, afterEach } from 'vitest';
import * as mobx from 'mobx';
import { makeAutoObservable, observable, onBecomeObserved, runInAction, set } from 'mobx';
import { rocketStateMcp } from '../src/adapters';
import { reportMobxObservable, type ReportMobxObservableOptions } from '../src/adapters/mobx';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';

/** A client of the app's, which holds what must never leave the app. */
class ApiClient {
  headers = { Authorization: 'Bearer secret-token' };
}

/** A store of the app's that holds the root store that holds it, as MobX's docs teach. */
class CartStore {
  items: string[] = [];

  constructor(readonly rootStore: RootStore) {
    makeAutoObservable(this, { rootStore: false });
  }

  addItem(item: string) {
    this.items.push(item);
  }
}

/** A root store that is not observable: a plain class whose members are stores. */
class RootStore {
  api = new ApiClient();
  cart = new CartStore(this);
  user = observable({ name: 'Ada' });

  reset() {
    this.cart.items = [];
  }
}

/** What every test connected, ended in `afterEach`. */
const stops: Array<() => void> = [];

function connect(store: object, options: ReportMobxObservableOptions) {
  stops.push(reportMobxObservable(store, options));
}

/** The value of every event the requests carried, in the order they were reported. */
function sentValues(requests: Parameters<typeof sentEvents>[0]) {
  return sentEvents(requests).map((event) => event.value);
}

/**
 * `true` where MobX reads `process.env.NODE_ENV` at every call: the `.mjs` build of MobX
 * 7.0.0 and 7.0.1, which Node imports (`__DEV__` is written out as that read at every use;
 * 7.0.2 reads it once, as the module loads). There, MobX itself throws without `process`,
 * and behaves as its production build while `NODE_ENV` is `production`.
 */
const readsNodeEnvAtEveryCall = (() => {
  vi.stubGlobal('process', undefined);
  try {
    mobx.isObservable({});
    return false;
  } catch {
    return true;
  } finally {
    vi.unstubAllGlobals();
  }
})();

/** The warnings this adapter gave, as against MobX's own. */
function warningsOfTheAdapter(warn: { mock: { calls: unknown[][] } }): unknown[][] {
  return warn.mock.calls.filter(([message]) => String(message).startsWith('Rocket State'));
}

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('reportMobxObservable with a store that is not observable', () => {
  it('reports a root store, and every change of a store it holds, with its action', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const rootStore = new RootStore();
    connect(rootStore, { identify: 'Root', omit: ['api'] });
    rootStore.cart.addItem('tea');
    await untilSent();

    expect(sentEvents(requests)).toMatchObject([
      { value: { cart: { items: [] }, user: { name: 'Ada' } } },
      { action: { type: 'addItem', args: ['tea'] }, value: { cart: { items: ['tea'] } } },
    ]);
  });

  it('shows a reference back to the root store as `Circular`, and leaves out its methods', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    connect(new RootStore(), { identify: 'Root', omit: ['api'] });
    await untilSent();

    expect(sentValues(requests)).toEqual([
      { cart: { items: [], rootStore: { __type: 'Circular' } }, user: { name: 'Ada' } },
    ]);
  });

  it('reports a plain object of stores', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = observable({ items: [] as string[] });
    connect({ cart, settings: { theme: 'dark' } }, { identify: 'Stores' });
    runInAction(() => cart.items.push('tea'));
    await untilSent();

    expect(sentValues(requests)).toEqual([
      { cart: { items: [] }, settings: { theme: 'dark' } },
      { cart: { items: ['tea'] }, settings: { theme: 'dark' } },
    ]);
  });

  it('leaves out the functions inside what it copies member by member', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const counter = observable({
      count: 0,
      increment() {
        this.count += 1;
      },
    });
    connect({ counter, steps: [() => 1] }, { identify: 'Stores' });
    await untilSent();

    expect(sentValues(requests)).toEqual([
      { counter: { count: 0 }, steps: [{ __type: 'Function', value: '' }] },
    ]);
  });

  it('sends nothing of a member it is told to omit', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    connect(new RootStore(), { identify: 'Root', omit: ['api', 'user'] });
    await untilSent();

    expect(sentValues(requests)).toEqual([
      { cart: { items: [], rootStore: { __type: 'Circular' } } },
    ]);
    expect(JSON.stringify(requests)).not.toContain('secret-token');
  });

  it('warns, in development, when what it was given holds no observable', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    rocketStateMcp.enable();
    connect({ settings: { theme: 'dark' } }, { identify: 'Settings' });
    await untilSent();

    expect(sentValues(requests)).toEqual([{ settings: { theme: 'dark' } }]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain('no MobX observable in "Settings"');
  });

  it('warns once, though every session reads it again while it cannot be read', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    captureRequests();
    const settings = {
      get theme(): string {
        throw new Error('Not loaded');
      },
    };
    connect(settings, { identify: 'Settings' });
    rocketStateMcp.enable();
    rocketStateMcp.disable();
    rocketStateMcp.enable();

    expect(warn).toHaveBeenCalledTimes(1);
  });

  // (MobX 7.0.0 and 7.0.1 throw from every function without `process`: the app cannot run)
  it.skipIf(readsNodeEnvAtEveryCall)(
    'warns where no build replaced `process.env.NODE_ENV` and there is no `process`',
    () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      captureRequests();
      rocketStateMcp.enable();
      vi.stubGlobal('process', undefined);
      try {
        connect({ theme: 'dark' }, { identify: 'Settings' });
      } finally {
        // (Put back at once: the test runner needs it)
        vi.unstubAllGlobals();
      }

      expect(warn).toHaveBeenCalledTimes(1);
    },
  );

  it('does not warn in a production build', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubEnv('NODE_ENV', 'production');
    captureRequests();
    rocketStateMcp.enable();
    connect({ theme: 'dark' }, { identify: 'Settings' });

    expect(warningsOfTheAdapter(warn)).toEqual([]);
  });

  it.runIf(readsNodeEnvAtEveryCall)(
    'lets MobX say that its spy does nothing in a production build, and gives no warning of its own',
    () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      vi.stubEnv('NODE_ENV', 'production');
      captureRequests();
      rocketStateMcp.enable();
      connect({ theme: 'dark' }, { identify: 'Settings' });

      expect(warn.mock.calls).toEqual([['[mobx.spy] Is a no-op in production builds']]);
    },
  );

  it('does not warn for a store that holds observables, nor for an observable', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    captureRequests();
    rocketStateMcp.enable();
    connect(new RootStore(), { identify: 'Root', omit: ['api'] });
    connect(observable({}), { identify: 'Empty' });

    expect(warn).not.toHaveBeenCalled();
  });
});

describe('reportMobxObservable with `omit`', () => {
  it('does not read an omitted member of an observable store, nor report its change', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store = observable({ items: ['tea'], session: { token: 'secret-token' } });
    let sessionsObserved = 0;
    stops.push(onBecomeObserved(store, 'session', () => (sessionsObserved += 1)));
    connect(store, { identify: 'Cart', omit: ['session'] });
    runInAction(() => {
      store.session = { token: 'another-secret-token' };
    });
    await untilSent();

    expect(sentValues(requests)).toEqual([{ items: ['tea'] }]);
    expect(sessionsObserved).toBe(0);
    expect(JSON.stringify(requests)).not.toContain('secret-token');
  });

  it('reports a member added to an observable store it copies member by member', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const store: Record<string, unknown> = observable({ items: ['tea'], api: new ApiClient() });
    connect(store, { identify: 'Cart', omit: ['api'] });
    runInAction(() => set(store, 'coupon', 'SPRING'));
    await untilSent();

    expect(sentValues(requests)).toEqual([
      { items: ['tea'] },
      { items: ['tea'], coupon: 'SPRING' },
    ]);
  });

  it('ignores `omit` for an observable array', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    connect(observable(['tea']), { identify: 'Queue', omit: ['0'] });
    await untilSent();

    expect(sentValues(requests)).toEqual([['tea']]);
  });

  it.skipIf(!canDecorateAccessors())(
    'copies the `@observable accessor` fields of a store too (MobX 6.11.0 on)',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      connect(makeDecoratedCart(), { identify: 'Cart', omit: ['api'] });
      await untilSent();

      expect(sentValues(requests)).toEqual([{ items: ['tea'] }]);
    },
  );
});

/** `true` where MobX makes a field declared with `@observable accessor` observable (6.11.0 on). */
function canDecorateAccessors(): boolean {
  try {
    return mobx.isObservableProp(makeDecoratedCart(), 'items');
  } catch {
    return false;
  }
}

/**
 * A store of 2022.3 decorators, compiled by TypeScript as an app's build would compile
 * it (this suite's own transform compiles no decorators): MobX keeps `items` on the
 * class's prototype.
 */
function makeDecoratedCart(): object {
  const source = `function makeStore(mobx, api) {
    const { observable } = mobx;
    class DecoratedCart {
      @observable accessor items = ['tea'];
      api = api;
    }
    return new DecoratedCart();
  }`;
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  });
  const makeStore = new Function(`${outputText}; return makeStore;`)() as (
    library: typeof mobx,
    api: ApiClient,
  ) => object;
  return makeStore(mobx, new ApiClient());
}
