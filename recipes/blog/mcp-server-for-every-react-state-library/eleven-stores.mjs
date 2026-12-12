// eleven-stores.mjs: one cart in each of eleven stores (ten libraries and a pod), in one process,
// reporting to one MCP session. `putFuelCellEverywhere()` makes the same write in each.
import { configureStore, createSlice } from '@reduxjs/toolkit';
import { createStore as createZustandStore } from 'zustand/vanilla';
import { devtools } from 'zustand/middleware';
import { makeAutoObservable } from 'mobx';
import { proxy } from 'valtio/vanilla';
import { atom, createStore as createJotaiStore } from 'jotai/vanilla';
import { observable } from '@legendapp/state';
import { assign, createActor, setup } from 'xstate';
import { createStore as createXStateStore } from '@xstate/store';
import { QueryClient } from '@tanstack/query-core';
import { pod } from 'rocket-state';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';
import { reportStore } from 'rocket-state/adapters';
import { reduxReporter } from 'rocket-state/adapters/redux';
import { zustandReporter } from 'rocket-state/adapters/zustand';
import { reportMobxObservable } from 'rocket-state/adapters/mobx';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';
import { reportLegendObservable } from 'rocket-state/adapters/legend-state';
import { reportXStateStore, xstateInspector } from 'rocket-state/adapters/xstate';
import { reportQueryClient } from 'rocket-state/adapters/tanstack-query';

// One session for the program: the app has pods, so the bridge is the switch
if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({
    name: 'Orbit Supply',
    mcp: { port: Number(process.env.ROCKET_STATE_PORT ?? 7717) },
  });
}

// 1. Redux Toolkit
const cartSlice = createSlice({
  name: 'cart',
  initialState: { items: /** @type {string[]} */ ([]) },
  reducers: {
    added: (cart, action) => {
      cart.items.push(action.payload);
    },
  },
});
const redux = configureStore({
  reducer: { cart: cartSlice.reducer },
  middleware: (getDefault) => getDefault().concat(reduxReporter({ identify: 'Redux' })),
});

// 2. Zustand
const zustand = createZustandStore()(
  devtools(
    zustandReporter({ identify: 'Zustand' })((set) => ({
      items: /** @type {string[]} */ ([]),
      add: (/** @type {string} */ item) =>
        set((cart) => ({ items: [...cart.items, item] }), false, 'cart/add'),
    })),
  ),
);

// 3. MobX
class MobxCart {
  /** @type {string[]} */
  items = [];
  constructor() {
    makeAutoObservable(this);
  }
  add(/** @type {string} */ item) {
    this.items.push(item);
  }
}
const mobx = new MobxCart();
reportMobxObservable(mobx, { identify: 'MobX' });

// 4. Valtio
const valtio = proxy({ items: /** @type {string[]} */ ([]) });
reportValtioProxy(valtio, { identify: 'Valtio' });

// 5. Jotai
const cartAtom = atom(/** @type {string[]} */ ([]));
const jotai = createJotaiStore();
reportJotaiAtoms(jotai, { Jotai: cartAtom });

// 6. Legend-State
const legend$ = observable({ items: /** @type {string[]} */ ([]) });
reportLegendObservable(legend$, { identify: 'Legend' });

// 7. XState
const machine = setup({
  types: {
    context: /** @type {{ items: string[] }} */ ({}),
    events: /** @type {{ type: 'ADD', item: string }} */ ({}),
  },
}).createMachine({
  id: 'cart',
  context: { items: [] },
  on: {
    ADD: { actions: assign({ items: ({ context, event }) => [...context.items, event.item] }) },
  },
});
const xstate = createActor(machine, {
  id: 'cart',
  inspect: xstateInspector({ identify: 'XState' }),
}).start();

// 8. XState Store
const xstateStore = createXStateStore({
  context: { items: /** @type {string[]} */ ([]) },
  on: {
    add: (context, /** @type {{ item: string }} */ event) => ({
      items: [...context.items, event.item],
    }),
  },
});
reportXStateStore(xstateStore, { identify: 'XStateStore' });

// 9. TanStack Query (the cache holds the cart, as an app whose cart is server state would)
const queryClient = new QueryClient();
reportQueryClient(queryClient, { identify: 'Queries' });

// 10. Any other store: one made by hand, with a subscribe and a getSnapshot
let own = { items: /** @type {string[]} */ ([]) };
/** @type {Set<(change: { type: string }) => void>} */
const ownListeners = new Set();
const ownStore = {
  subscribe: (/** @type {(change: { type: string }) => void} */ listener) => {
    ownListeners.add(listener);
    return () => ownListeners.delete(listener);
  },
  getSnapshot: () => own,
  add(/** @type {string} */ item) {
    own = { items: [...own.items, item] };
    ownListeners.forEach((listener) => listener({ type: 'add' }));
  },
};
reportStore(ownStore.subscribe, ownStore.getSnapshot, {
  identify: 'OwnStore',
  describeChange: (/** @type {{ type: string }} */ change) => ({ action: { type: change.type } }),
});

// 11. A Rocket State pod. It is reported at its first write, and a first report holds the whole
// value: one write as the page opens, so that the cart's write shows a before and after
const cart$ = pod({ items: /** @type {string[]} */ ([]), ready: false }, { identify: 'Pod' });
cart$.ready.set(true);

/** The same write, "put a fuel cell in the cart", in each store. */
export async function putFuelCellEverywhere() {
  redux.dispatch(cartSlice.actions.added('fuel-cell'));
  zustand.getState().add('fuel-cell');
  mobx.add('fuel-cell');
  valtio.items.push('fuel-cell');
  jotai.set(cartAtom, ['fuel-cell']);
  legend$.items.push('fuel-cell');
  xstate.send({ type: 'ADD', item: 'fuel-cell' });
  xstateStore.trigger.add({ item: 'fuel-cell' });
  await queryClient.fetchQuery({
    queryKey: ['cart'],
    queryFn: async () => ({ items: ['fuel-cell'] }),
  });
  ownStore.add('fuel-cell');
  cart$.items.push('fuel-cell');
}
