import { describe, it, expect, vi, afterEach, beforeAll } from 'vitest';
import type { Middleware } from '@reduxjs/toolkit';
import { rocketStateMcp } from '../src/adapters';
import {
  reduxReporter,
  type ReduxReporter,
  type ReduxReporterOptions,
} from '../src/adapters/redux';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';
import { startMcpServerUnderTest } from './helpers/mcpServer';
import { configureStoreOnAnyToolkit, isToolkitAtLeast } from './adapters.reduxToolkitVersion';

/**
 * RTK Query, without React, reported by the middleware. RTK Query came in Toolkit 1.6:
 * before it there is no `@reduxjs/toolkit/query` to import, and these tests are skipped.
 */

interface Item {
  id: number;
  name: string;
}

type QueryModule = typeof import('@reduxjs/toolkit/query');
let query: QueryModule;

beforeAll(async () => {
  if (isToolkitAtLeast(1, 6)) {
    query = await import('@reduxjs/toolkit/query');
  }
});

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** An API of a shop, answered here: no request leaves the test. */
function createShopApi() {
  const items: Item[] = [{ id: 1, name: 'tea' }];
  async function answer(request: Request): Promise<Response> {
    if (request.method === 'POST') {
      items.push((await request.json()) as Item);
      return jsonResponse(items[items.length - 1]);
    }
    if (request.url.endsWith('/items/404')) {
      return jsonResponse({ error: 'No such item' }, 404);
    }
    return jsonResponse(items);
  }
  return query.createApi({
    reducerPath: 'shopApi',
    baseQuery: query.fetchBaseQuery({
      baseUrl: 'http://shop.test',
      fetchFn: answer as typeof fetch,
    }),
    tagTypes: ['Item'],
    endpoints: (build) => ({
      items: build.query<Item[], void>({ query: () => '/items', providesTags: ['Item'] }),
      item: build.query<Item, number>({ query: (id) => `/items/${id}` }),
      addItem: build.mutation<Item, Item>({
        query: (item) => ({ url: '/items', method: 'POST', body: item }),
        invalidatesTags: ['Item'],
      }),
    }),
  });
}

type ShopApi = ReturnType<typeof createShopApi>;

const openReducer = (open = false, action: { type: string }) =>
  action.type === 'shop/opened' ? true : open;

/** Every reporter a test made, and what ends its queries, run in `afterEach`. */
const cleanups: Array<() => void> = [];

function createShop(
  options: Omit<ReduxReporterOptions, 'identify'> = {},
  placeReporter: (reporter: ReduxReporter, shopApi: ShopApi) => Middleware[] = (
    reporter,
    shopApi,
  ) => [shopApi.middleware as Middleware, reporter as Middleware],
) {
  const shopApi = createShopApi();
  const reporter = reduxReporter({ identify: 'Shop', ...options });
  const store = configureStoreOnAnyToolkit({
    reducer: { [shopApi.reducerPath]: shopApi.reducer, open: openReducer },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(...placeReporter(reporter, shopApi)),
  });
  cleanups.push(() => {
    store.dispatch(shopApi.util.resetApiState());
    reporter.stopReporting();
  });
  // (The thunks of RTK Query are typed for its own dispatch)
  const dispatch = store.dispatch as unknown as (action: unknown) => {
    unsubscribe(): void;
    then: Promise<unknown>['then'];
  };
  return { store, shopApi, dispatch };
}

afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

/** Every event's action type (`undefined` for none). */
function actionTypes(requests: Parameters<typeof sentEvents>[0]): unknown[] {
  return sentEvents(requests).map(
    (event) => (event.action as { type?: unknown } | undefined)?.type,
  );
}

/** The action of the first event of this type. */
function actionOfType(requests: Parameters<typeof sentEvents>[0], type: string): unknown {
  return sentEvents(requests).find(
    (event) => (event.action as { type?: unknown } | undefined)?.type === type,
  )?.action;
}

function lastValue(requests: Parameters<typeof sentEvents>[0]): unknown {
  const events = sentEvents(requests);
  return events[events.length - 1].value;
}

async function until(isDone: () => boolean): Promise<void> {
  while (!isDone()) {
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

describe.skipIf(!isToolkitAtLeast(1, 6))('reduxReporter and RTK Query', () => {
  it("reports a query's pending and fulfilled actions with their `meta.arg`, and the cache under the API's `reducerPath`", async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { shopApi, dispatch } = createShop();
    await dispatch(shopApi.endpoints.items.initiate());
    await untilSent();

    expect(actionOfType(requests, 'shopApi/executeQuery/pending')).toMatchObject({
      meta: { arg: { endpointName: 'items', queryCacheKey: 'items(undefined)' } },
    });
    expect(actionOfType(requests, 'shopApi/executeQuery/fulfilled')).toMatchObject({
      payload: [{ id: 1, name: 'tea' }],
      meta: { arg: { endpointName: 'items' }, requestStatus: 'fulfilled' },
    });
    const lastState = lastValue(requests) as {
      shopApi: { queries: Record<string, unknown> };
    };
    expect(lastState.shopApi.queries['items(undefined)']).toMatchObject({
      status: 'fulfilled',
      data: [{ id: 1, name: 'tea' }],
    });
  });

  it("reports a query's rejected action with the status and the body the server answered", async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { shopApi, dispatch } = createShop();
    await dispatch(shopApi.endpoints.item.initiate(404));
    await untilSent();

    expect(actionOfType(requests, 'shopApi/executeQuery/rejected')).toMatchObject({
      payload: { status: 404, data: { error: 'No such item' } },
      meta: { arg: { endpointName: 'item', originalArgs: 404 }, rejectedWithValue: true },
    });
  });

  it('writes the `Request` and the `Response` in `meta.baseQueryMeta` as empty objects: neither has a field of its own', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { shopApi, dispatch } = createShop();
    await dispatch(shopApi.endpoints.items.initiate());
    await untilSent();

    expect(actionOfType(requests, 'shopApi/executeQuery/fulfilled')).toMatchObject({
      meta: { baseQueryMeta: { request: {}, response: {} } },
    });
  });

  it('reports a mutation, and the query its invalidation fetches again', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { store, shopApi, dispatch } = createShop();
    const subscription = dispatch(shopApi.endpoints.items.initiate());
    cleanups.push(() => subscription.unsubscribe());
    await subscription;
    await dispatch(shopApi.endpoints.addItem.initiate({ id: 2, name: 'milk' }));
    const selectItems = shopApi.endpoints.items.select();
    await until(() => selectItems(store.getState() as never).data?.length === 2);
    await untilSent();

    const types = actionTypes(requests);
    const mutationDone = types.indexOf('shopApi/executeMutation/fulfilled');
    expect(types).toContain('shopApi/executeMutation/pending');
    expect(actionOfType(requests, 'shopApi/executeMutation/fulfilled')).toMatchObject({
      payload: { id: 2, name: 'milk' },
      meta: { arg: { endpointName: 'addItem', originalArgs: { id: 2, name: 'milk' } } },
    });
    expect(types.lastIndexOf('shopApi/executeQuery/fulfilled')).toBeGreaterThan(mutationDone);
    expect(lastValue(requests)).toMatchObject({
      shopApi: { queries: { 'items(undefined)': { data: [{ name: 'tea' }, { name: 'milk' }] } } },
    });
  });

  it("is quieted by `actionsDenylist` and `stateSanitizer`: RTK Query's actions and its cache leave nothing to report", async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { shopApi, dispatch } = createShop({
      actionsDenylist: 'shopApi/',
      stateSanitizer: (state) => ({ ...(state as object), shopApi: undefined }),
    });
    await dispatch(shopApi.endpoints.items.initiate());
    await dispatch(shopApi.endpoints.item.initiate(404));
    dispatch({ type: 'shop/opened' });
    await untilSent();

    expect(actionTypes(requests)).toEqual([undefined, 'shop/opened']);
  });

  it("sees RTK Query's `middlewareRegistered` placed after the API's middleware", async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { shopApi, dispatch } = createShop();
    await dispatch(shopApi.endpoints.items.initiate());
    await untilSent();

    expect(actionTypes(requests).slice(0, 3)).toEqual([
      undefined,
      'shopApi/config/middlewareRegistered',
      'shopApi/executeQuery/pending',
    ]);
  });

  it.skipIf(!isToolkitAtLeast(1, 9))(
    "never sees `subscriptionsUpdated` placed before the API's middleware, which hands it on past, and reports its change at the next action, without one",
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const { store, shopApi, dispatch } = createShop({}, (reporter, api) => [
        reporter as Middleware,
        api.middleware as Middleware,
      ]);
      const subscription = dispatch(shopApi.endpoints.items.initiate());
      cleanups.push(() => subscription.unsubscribe());
      await subscription;
      const readSubscriptions = () =>
        (store.getState() as { shopApi: { subscriptions: object } }).shopApi.subscriptions;
      // (Sent from a microtask in Toolkit 1.9, after 500 ms in Toolkit 2)
      await until(() => Object.keys(readSubscriptions()).length > 0);
      dispatch({ type: 'shop/opened' });
      await untilSent();

      const types = actionTypes(requests);
      expect(types).not.toContain('shopApi/internalSubscriptions/subscriptionsUpdated');
      // (One report without an action, after the first: at the query's `fulfilled` in
      // Toolkit 1.9, at `shop/opened` in Toolkit 2)
      const withoutAction = sentEvents(requests).filter(
        (event, index) => index > 0 && event.action === undefined,
      );
      expect(withoutAction).toHaveLength(1);
      expect(withoutAction[0].value).toMatchObject({
        shopApi: { subscriptions: readSubscriptions() },
      });
    },
  );

  // (Toolkit 2.14 moved it from the store's `dispatch` to the next middleware)
  it.skipIf(!isToolkitAtLeast(2, 14))(
    "puts `middlewareRegistered`'s change down to the query's action when placed before the API's middleware, which hands it on past",
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const { shopApi, dispatch } = createShop({}, (reporter, api) => [
        reporter as Middleware,
        api.middleware as Middleware,
      ]);
      await dispatch(shopApi.endpoints.items.initiate());
      await untilSent();

      const [, pending] = sentEvents(requests);
      expect(actionTypes(requests)).not.toContain('shopApi/config/middlewareRegistered');
      expect((pending.action as { type: string }).type).toBe('shopApi/executeQuery/pending');
      expect(pending.value).toMatchObject({ shopApi: { config: { middlewareRegistered: true } } });
    },
  );
});

describe.skipIf(!isToolkitAtLeast(1, 6))('RTK Query, read back from the MCP server', () => {
  it('lets a client read the cache by path, the results of `selectors`, and the changes of the actions left out', async () => {
    const server = await startMcpServerUnderTest();
    cleanups.push(() => void server.stop());
    rocketStateMcp.enable({ name: 'Shop', port: server.port });
    const { shopApi, dispatch } = createShop({
      actionsDenylist: 'shopApi/',
      selectors: { items: (state) => shopApi.endpoints.items.select()(state as never).data },
    });
    await server.callTool('wait_for_event', { since: '0-0', match: 'redux/Shop' });
    const { cursor } = await server.callTool('get_state');

    await dispatch(shopApi.endpoints.items.initiate());
    dispatch({ type: 'shop/opened' });
    // (The reports leave in order: the last one has arrived when the shop shows open)
    while ((await server.callTool('get_state', { path: 'Shop.open' })).state !== true) {
      await server.callTool('wait_for_event', { since: cursor, timeoutMs: 100 });
    }

    const cache = await server.callTool('get_state', {
      path: 'Shop.shopApi.queries["items(undefined)"].data',
    });
    expect(cache.state).toEqual([{ id: 1, name: 'tea' }]);
    const derived = await server.callTool('get_state', { path: 'Shop selectors.items' });
    expect(derived.state).toEqual([{ id: 1, name: 'tea' }]);

    const listed = await server.callTool('list_events', { since: cursor });
    const events = listed.events as Array<{ id: string; type: string; changed: string[] }>;
    const actions = await Promise.all(
      events.map(async (event) => (await server.callTool('get_event', { id: event.id })).action),
    );
    expect(actions.filter((action) => action !== undefined)).toEqual([{ type: 'shop/opened' }]);
    expect(events[events.length - 1].changed).toEqual(['Shop.open']);
    expect(events.flatMap((event) => event.changed)).toContain(
      'Shop.shopApi.queries["items(undefined)"]',
    );
  });
});
