import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { observable } from '@legendapp/state';
import { QueryClient, QueryObserver } from '@tanstack/query-core';
import { atom as jotaiAtom, getDefaultStore } from 'jotai';
import { makeAutoObservable } from 'mobx';
import { proxy } from 'valtio';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createActor, setup } from 'xstate';
import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import {
  CLICK_EVENTS,
  MISSION_STORES,
  REWARDS_LOADED,
  STARTING_EVENTS,
} from '../docs/.vitepress/theme/landing/mission/missionStores';
import type { ShownEvent } from '../docs/.vitepress/theme/landing/stores/storeEvents';
import { origin, pod, restorePods } from '../src';
import { reduxReporter } from '../src/adapters/redux';
import { zustandReporter } from '../src/adapters/zustand';
import { reportMobxObservable } from '../src/adapters/mobx';
import { reportValtioProxy } from '../src/adapters/valtio';
import { reportJotaiAtoms } from '../src/adapters/jotai';
import { reportLegendObservable } from '../src/adapters/legend-state';
import { xstateInspector } from '../src/adapters/xstate';
import { reportQueryClient } from '../src/adapters/tanstack-query';
import { useState } from '../src/adapters/react';
import { useReportRecoilState } from '../src/adapters/recoil';
import { rocketStateReduxDevTools } from '../src/devtools';
import { startMcpServerUnderTest, type McpServerUnderTest } from './helpers/mcpServer';

/**
 * The home page's "one session" scene (`landing/mission/`) shows one app whose state is in
 * every library the site documents and in pods, all reporting to one server. This builds that
 * app with the real libraries and adapters, and checks what the scene shows: what each store
 * holds, the events held as the session starts, and what one click changed.
 *
 * Recoil runs on React 18 whatever React is installed (`adapters.recoil.react18.ts`), so React's
 * hooks run on it here too, in a document made before React DOM loads.
 */
const reactOn18 = await vi.hoisted(async () => {
  const { provideDocument } = await import('./helpers/homeStores');
  await provideDocument();
  return (await import('./adapters.recoil.react18')).loadRecoilOnReact18();
});
vi.mock('react', () => ({ ...reactOn18.React, default: reactOn18.React }));
vi.mock('recoil', () => reactOn18.Recoil);

const { React, Recoil, createRoot } = reactOn18;
const cleanups: Array<() => void | Promise<void>> = [];

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) {
    await cleanup();
  }
  restorePods();
});

/** The fields of an event the scene shows. */
function shownFieldsOf(event: Record<string, unknown>): ShownEvent {
  const shown: ShownEvent = { type: String(event.type), changes: [] };
  if (event.origin !== undefined) {
    shown.origin = String(event.origin);
  }
  if (event.action !== undefined) {
    shown.action = event.action;
  }
  shown.changes = event.changes as ShownEvent['changes'];
  return shown;
}

/** Waits until the server holds `count` events of this session, and returns them. */
async function eventsOnceHeld(
  server: McpServerUnderTest,
  count: number,
): Promise<Array<Record<string, unknown>>> {
  for (let attempt = 0; attempt < 300; attempt += 1) {
    const status = await server.callTool('status');
    if (status.connected === true && Number(status.eventsHeld) >= count) {
      const listed = await server.callTool('list_events', { since: '0-0', detail: 'changes' });
      return listed.events as Array<Record<string, unknown>>;
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`The server never held ${count} events`);
}

/** The shop of the scene: one store in each library, and a pod. Returns its click. */
async function buildTheShop(): Promise<() => void> {
  const cart = createSlice({
    name: 'cart',
    initialState: { items: [] as string[], total: 0 },
    reducers: {
      added(state, action: PayloadAction<string>) {
        state.items.push(action.payload);
        state.total += 40;
      },
    },
  });
  const shop = configureStore({
    reducer: { cart: cart.reducer },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(reduxReporter({ identify: 'Shop' })),
  });
  const useUi = create<{ cartOpen: boolean; openDrawer: () => void }>()(
    devtools(
      zustandReporter({ identify: 'Ui' })((set) => ({
        cartOpen: false,
        openDrawer: () => set({ cartOpen: true }, false, 'drawer/opened'),
      })),
    ),
  );
  class Wishlist {
    items = ['nav-beacon', 'solar-sail'];
    constructor() {
      makeAutoObservable(this);
    }
    get count() {
      return this.items.length;
    }
  }
  cleanups.push(
    reportMobxObservable(new Wishlist(), { identify: 'Wishlist', computeds: ['count'] }),
    reportValtioProxy(proxy({ currency: 'EUR' }), { identify: 'Prefs' }),
    reportJotaiAtoms(getDefaultStore(), { Search: jotaiAtom('') }),
    reportLegendObservable(observable({ user: 'ada' }), { identify: 'Session' }),
  );
  const checkoutMachine = setup({}).createMachine({
    initial: 'browsing',
    states: { browsing: {}, paying: {} },
  });
  const checkout = createActor(checkoutMachine, {
    inspect: xstateInspector({ identify: 'Checkout' }),
  }).start();
  const queryClient = new QueryClient();
  cleanups.push(reportQueryClient(queryClient, { identify: 'Queries' }));
  const stockQuery = {
    queryKey: ['stock'],
    queryFn: async () => ({ fuelCells: 12 }),
    staleTime: 60_000,
  };
  // The stock is in the cache, and shown, before the session starts
  await queryClient.fetchQuery(stockQuery);
  const stock = new QueryObserver(queryClient, stockQuery);
  cleanups.push(
    stock.subscribe(() => {}),
    () => checkout.stop(),
    () => queryClient.clear(),
  );

  const filtersAtom = Recoil.atom({ key: 'filters', default: { inStock: true } });
  function ReportedState() {
    useReportRecoilState();
    Recoil.useRecoilValue(filtersAtom);
    useState('', { identify: 'Coupon' });
    return null;
  }
  const root = createRoot(document.createElement('div'));
  React.act(() =>
    root.render(React.createElement(Recoil.RecoilRoot, null, React.createElement(ReportedState))),
  );
  cleanups.push(() => React.act(() => root.unmount()));

  const rewards$ = pod({ points: 0 }, { identify: 'Rewards' });
  // The app loads the reader's rewards once the session is on: the pod's first write
  setTimeout(() => rewards$.points.set(120, origin('RewardsLoader')), 300);

  return () => {
    shop.dispatch(cart.actions.added('fuel-cell'));
    useUi.getState().openDrawer();
    rewards$.points.set((points) => points + 40, origin('AddButton'));
  };
}

describe("the home page's one-session scene shows what the server really holds", () => {
  it('for a shop with a store in every library and a pod', async () => {
    const server = await startMcpServerUnderTest();
    cleanups.push(() => server.stop());
    const clickAddToCart = await buildTheShop();
    rocketStateReduxDevTools.enable({ mcp: { name: 'Orbit Supply', port: server.port } });
    cleanups.push(() => rocketStateReduxDevTools.disable());

    const held = await eventsOnceHeld(server, STARTING_EVENTS.length);
    expect(new Set(held.slice(0, -1).map((event) => event.type))).toEqual(
      new Set(STARTING_EVENTS.slice(0, -1)),
    );
    expect(held).toHaveLength(STARTING_EVENTS.length);
    expect(shownFieldsOf(held[held.length - 1])).toEqual(REWARDS_LOADED);

    // (The pod's card shows its value before its first write; its load is the event above)
    const storesOfLibraries = MISSION_STORES.filter((store) => store.reportsAtStart);
    const shownValues = await Promise.all(
      storesOfLibraries.map(async (store) => {
        const { state } = await server.callTool('get_state', { path: store.path });
        return [store.path, JSON.stringify(state)];
      }),
    );
    expect(shownValues).toEqual(storesOfLibraries.map((store) => [store.path, store.value]));

    const { cursor } = await server.callTool('status');
    clickAddToCart();
    await eventsOnceHeld(server, STARTING_EVENTS.length + CLICK_EVENTS.length);
    const waited = await server.callTool('wait_for_event', { since: cursor, detail: 'changes' });

    expect((waited.events as Array<Record<string, unknown>>).map(shownFieldsOf)).toEqual(
      CLICK_EVENTS,
    );
  });
});
