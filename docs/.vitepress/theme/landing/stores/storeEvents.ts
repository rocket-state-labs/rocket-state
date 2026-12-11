/**
 * What the home page's code section says of each library: the file it shows (`samples/`),
 * the call that changes the state, the event the MCP server then holds, and what an agent
 * reads at every change. The events are not written from memory: `tests/docs.homeStores.*`
 * runs each sample against a real server, makes that call, and checks that the server holds
 * exactly this event. Change a sample and its event together.
 *
 * `rocket` is Rocket State's own pods; `other` is any store at all, through `reportStore()`.
 */

/** One change of an event, as the server writes it: a value it did not have is left out. */
export interface ShownChange {
  path: string;
  before?: unknown;
  after?: unknown;
}

/** The fields of the event the section shows, as `get_event` returns them (its id left out). */
export interface ShownEvent {
  type: string;
  origin?: string;
  action?: unknown;
  changes: ShownChange[];
}

export interface StoreSample {
  /** A library's id in `LIBRARIES`, or `other`. */
  id: string;
  /** The file in `samples/`, and the name the editor gives it. */
  file: string;
  shownFileName: string;
  /** Which switch turns the session on: the adapters' own, or the DevTools bridge of an app with pods. */
  session: 'adapters' | 'pods';
  /** What the app does, in code, before the server holds `event`. */
  trigger: string;
  event: ShownEvent;
  /** What an agent reads of this library at every change, in a line. */
  sees: string;
}

export const STORE_SAMPLES: StoreSample[] = [
  {
    id: 'rocket',
    file: 'rocket.ts',
    shownFileName: 'cart.ts',
    session: 'pods',
    trigger: "addToCart('fuel-cell')",
    event: {
      type: 'pod/Cart',
      origin: 'AddButton',
      changes: [{ path: 'Cart.items[0]', after: 'fuel-cell' }],
    },
    sees: 'Each write, who made it, and every satellite it woke.',
  },
  {
    id: 'redux',
    file: 'redux.ts',
    shownFileName: 'store.ts',
    session: 'adapters',
    trigger: "store.dispatch(added('fuel-cell'))",
    event: {
      type: 'redux/Shop',
      action: { type: 'cart/added', payload: 'fuel-cell' },
      changes: [{ path: 'Shop.cart.items[0]', after: 'fuel-cell' }],
    },
    sees: 'The action, what it changed, what threw, and state changed in place.',
  },
  {
    id: 'zustand',
    file: 'zustand.ts',
    shownFileName: 'useCart.ts',
    session: 'adapters',
    trigger: "useCart.getState().add('fuel-cell')",
    event: {
      type: 'zustand/Cart',
      action: { type: 'cart/added' },
      changes: [{ path: 'Cart.items[0]', after: 'fuel-cell' }],
    },
    sees: 'The action named in set(), and a persist hydration.',
  },
  {
    id: 'mobx',
    file: 'mobx.ts',
    shownFileName: 'cartStore.ts',
    session: 'adapters',
    trigger: "cart.add('fuel-cell')",
    event: {
      type: 'mobx/Cart',
      action: { type: 'add', args: ['fuel-cell'] },
      changes: [
        { path: 'Cart.items[0]', after: 'fuel-cell' },
        { path: 'Cart.count', before: 0, after: 1 },
      ],
    },
    sees: 'The action by name with its arguments, and the reactions that wrote.',
  },
  {
    id: 'valtio',
    file: 'valtio.ts',
    shownFileName: 'cart.ts',
    session: 'adapters',
    trigger: "cart.items.push('fuel-cell')",
    event: {
      type: 'valtio/Cart',
      changes: [{ path: 'Cart.items[0]', after: 'fuel-cell' }],
    },
    sees: 'What one turn of writes changed.',
  },
  {
    id: 'jotai',
    file: 'jotai.ts',
    shownFileName: 'atoms.ts',
    session: 'adapters',
    trigger: "getDefaultStore().set(addToCartAtom, 'fuel-cell')",
    event: {
      type: 'jotai/Cart',
      action: { type: 'AddToCart', args: ['fuel-cell'] },
      changes: [{ path: 'Cart[0]', after: 'fuel-cell' }],
    },
    sees: 'The write that made the change, atom by atom.',
  },
  {
    id: 'recoil',
    file: 'recoil.ts',
    shownFileName: 'atoms.ts',
    session: 'adapters',
    trigger: "setCart((items) => [...items, 'fuel-cell'])",
    event: {
      type: 'recoil/Cart',
      changes: [{ path: 'Cart[0]', after: 'fuel-cell' }],
    },
    sees: 'Each atom by its key, and selectors by their value.',
  },
  {
    id: 'legend-state',
    file: 'legend-state.ts',
    shownFileName: 'cart.ts',
    session: 'adapters',
    trigger: "cart$.items.push('fuel-cell')",
    event: {
      type: 'legend/Cart',
      changes: [{ path: 'Cart.items[0]', after: 'fuel-cell' }],
    },
    sees: 'What changed, whether it came from sync or persist, and the sync state.',
  },
  {
    id: 'xstate',
    file: 'xstate.ts',
    shownFileName: 'cartMachine.ts',
    session: 'adapters',
    trigger: "cart.send({ type: 'ADD', item: 'fuel-cell' })",
    event: {
      type: 'xstate/Cart',
      action: { type: 'ADD', item: 'fuel-cell' },
      changes: [{ path: 'Cart.context.items[0]', after: 'fuel-cell' }],
    },
    sees: 'Each event, who sent it, and the events the state handles now.',
  },
  {
    id: 'tanstack-query',
    file: 'tanstack-query.ts',
    shownFileName: 'queryClient.ts',
    session: 'adapters',
    trigger: "queryClient.invalidateQueries({ queryKey: ['cart'] })",
    event: {
      type: 'tanstackQuery/Queries ["cart"]',
      origin: 'invalidateQueries',
      action: { type: 'invalidate' },
      changes: [
        {
          path: '["Queries [\\"cart\\"]"].isStale',
          before: false,
          after: true,
        },
        {
          path: '["Queries [\\"cart\\"]"].isInvalidated',
          before: false,
          after: true,
        },
      ],
    },
    sees: "Every query and mutation, with the cache's action.",
  },
  {
    id: 'react',
    file: 'react.tsx',
    shownFileName: 'AddButton.tsx',
    session: 'adapters',
    trigger: "setItems([...items, 'fuel-cell'])",
    event: {
      type: 'useState/Cart',
      origin: 'AddButton',
      changes: [{ path: 'Cart[0]', after: 'fuel-cell' }],
    },
    sees: 'What changed, the actions, and the component that made the call.',
  },
  {
    id: 'other',
    file: 'other.ts',
    shownFileName: 'cart.ts',
    session: 'adapters',
    trigger: "cart.add('fuel-cell')",
    event: {
      type: 'store/Cart',
      changes: [{ path: 'Cart[0]', after: 'fuel-cell' }],
    },
    sees: 'What changed, and its cause where you say.',
  },
];

/** The sample of a library, or of `other`. */
export function sampleOf(id: string): StoreSample {
  return (
    STORE_SAMPLES.find((sample) => sample.id === id) ??
    STORE_SAMPLES[STORE_SAMPLES.length - 1]
  );
}
