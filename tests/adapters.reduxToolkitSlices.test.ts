import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import {
  combineSlices,
  configureStore,
  createSlice,
  type PayloadAction,
  type WithSlice,
} from '@reduxjs/toolkit';
import { rocketStateMcp } from '../src/adapters';
import {
  reduxReporter,
  type ReduxReporter,
  type ReduxReporterOptions,
} from '../src/adapters/redux';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';
import { startMcpServerUnderTest, type McpServerUnderTest } from './helpers/mcpServer';
import { isToolkitAtLeast } from './adapters.reduxToolkitVersion';

/**
 * Slices injected at run time with `combineSlices` (Toolkit 2.0 and later; skipped
 * before, where there is none). Toolkit's `inject()` changes the reducer and nothing
 * else: no action, no listener, no state, until the next action's reducers run.
 */

const shopSlice = createSlice({
  name: 'shop',
  initialState: { open: false },
  reducers: {
    opened(shop) {
      shop.open = true;
    },
  },
  // (Toolkit 1 has no `selectors` here, and leaves the field alone)
  selectors: { selectIsOpen: (shop) => shop.open },
});

const offersSlice = createSlice({
  name: 'offers',
  initialState: { codes: [] as string[] },
  reducers: {
    offered(offers, action: PayloadAction<string>) {
      offers.codes.push(action.payload);
    },
  },
  selectors: { selectOfferCount: (offers) => offers.codes.length },
});

/** Every reporter a test made, ended in `afterEach`. */
const reporters: ReduxReporter[] = [];

/** A store whose `offers` slice is injected later, reported with these options. */
function createLazyShop<State>(options: Omit<ReduxReporterOptions<State>, 'identify'> = {}) {
  const rootReducer =
    combineSlices(shopSlice).withLazyLoadedSlices<WithSlice<typeof offersSlice>>();
  const reporter = reduxReporter({ identify: 'Shop', ...options });
  reporters.push(reporter);
  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(reporter),
  });
  return { store, rootReducer };
}

afterEach(() => {
  reporters.splice(0).forEach((reporter) => reporter.stopReporting());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

describe.skipIf(!isToolkitAtLeast(2, 0))('reduxReporter and a slice injected at run time', () => {
  it('reports nothing as the slice is injected: Toolkit changes no state and tells no listener', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { store, rootReducer } = createLazyShop();
    const listener = vi.fn();
    store.subscribe(listener);
    const stateBefore = store.getState();
    rootReducer.inject(offersSlice);
    await untilSent();

    expect(store.getState()).toBe(stateBefore);
    expect(listener).not.toHaveBeenCalled();
    expect(sentEvents(requests)).toHaveLength(1);
  });

  it("reports the slice in the state the next action's reducers left, with that action, as the store holds it", async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { store, rootReducer } = createLazyShop();
    rootReducer.inject(offersSlice);
    store.dispatch(shopSlice.actions.opened());
    await untilSent();

    expect(sentEvents(requests).map((event) => [event.action, event.value])).toEqual([
      [undefined, { shop: { open: false } }],
      [{ type: 'shop/opened' }, { shop: { open: true }, offers: { codes: [] } }],
    ]);
  });

  it('reports the selectors of a slice injected with `injectInto` while the slice is not in the state yet', async () => {
    const requests = captureRequests();
    const rootReducer =
      combineSlices(shopSlice).withLazyLoadedSlices<WithSlice<typeof offersSlice>>();
    const reporter = reduxReporter({
      identify: 'Shop',
      selectors: {
        // (Toolkit's selectors of an injected slice read its initial state until then)
        offerCodes: (state: ReturnType<typeof rootReducer>) =>
          injectedOffers.selectSlice(state).codes,
      },
    });
    reporters.push(reporter);
    configureStore({
      reducer: rootReducer,
      middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(reporter),
    });
    const injectedOffers = offersSlice.injectInto(rootReducer);
    rocketStateMcp.enable();
    await untilSent();

    expect(sentEvents(requests).map((event) => [event.identify, event.value])).toEqual([
      ['Shop', { shop: { open: false } }],
      ['Shop selectors', { offerCodes: [] }],
    ]);
  });
});

describe.skipIf(!isToolkitAtLeast(2, 0))(
  'a slice injected at run time, read back from the MCP server',
  () => {
    let server: McpServerUnderTest;

    beforeEach(async () => {
      server = await startMcpServerUnderTest();
    });

    afterEach(async () => {
      await server.stop();
    });

    it("is put down to an action of the app's own dispatched right after `inject()`, and the next action changes only what it changed", async () => {
      rocketStateMcp.enable({ name: 'Shop', port: server.port });
      const { store, rootReducer } = createLazyShop();
      await server.callTool('wait_for_event', { since: '0-0', match: 'redux/Shop' });
      const { cursor } = await server.callTool('get_state');

      rootReducer.inject(offersSlice);
      store.dispatch({ type: 'offers/injected' });
      store.dispatch(offersSlice.actions.offered('TEA10'));

      await server.callTool('wait_for_event', { since: cursor, timeoutMs: 10_000 });
      const listed = await server.callTool('list_events', { since: cursor });
      const events = listed.events as Array<Record<string, unknown>>;
      expect(events.map((event) => event.changed)).toEqual([
        ['Shop.offers'],
        ['Shop.offers.codes[0]'],
      ]);
      const injected = await server.callTool('get_event', { id: events[0].id });
      expect(injected.action).toEqual({ type: 'offers/injected' });
      expect((await server.callTool('get_state', { path: 'Shop.offers' })).state).toEqual({
        codes: ['TEA10'],
      });
    });
  },
);

describe.skipIf(!isToolkitAtLeast(2, 0))(
  "reduxReporter and the `selectors` of Toolkit 2's slices",
  () => {
    it("reports a slice's `selectors` as they are: each takes the root state", async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const reporter = reduxReporter({ identify: 'Shop', selectors: shopSlice.selectors });
      reporters.push(reporter);
      const store = configureStore({
        reducer: { shop: shopSlice.reducer },
        middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(reporter),
      });
      store.dispatch(shopSlice.actions.opened());
      await untilSent();

      expect(
        sentEvents(requests)
          .filter((event) => event.identify === 'Shop selectors')
          .map((event) => [event.action, event.value]),
      ).toEqual([
        [undefined, { selectIsOpen: false }],
        [{ type: 'shop/opened' }, { selectIsOpen: true }],
      ]);
    });

    it('reports the selector of a slice not injected yet as the error it threw, and its result once the slice is in the state', async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const { store, rootReducer } = createLazyShop({ selectors: offersSlice.selectors });
      rootReducer.inject(offersSlice);
      store.dispatch(shopSlice.actions.opened());
      await untilSent();

      const selectorEvents = sentEvents(requests).filter(
        (event) => event.identify === 'Shop selectors',
      );
      expect(selectorEvents[0].value).toEqual({
        selectOfferCount: { __type: 'Error', value: expect.stringContaining('Error: ') },
      });
      expect(selectorEvents[1].value).toEqual({ selectOfferCount: 0 });
      expect(store.getState().shop.open).toBe(true);
    });
  },
);
