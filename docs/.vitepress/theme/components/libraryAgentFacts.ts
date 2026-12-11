/**
 * What a coding agent is given for each library of `LIBRARIES`, as the way in to the Agent arm
 * and the Libraries page show it: the one call that connects a store, the event type the server
 * then lists for it, the best of what the agent reads, and the release lines of the daily checks
 * that count its verified releases (`compatibility/verified.json`, through `compatibilityData.ts`).
 *
 * Each call is the adapter's own (`src/adapters/<library>/`), each event type the one the server
 * writes (`<source>/<label>`, `AdapterSource` in `src/mcp/wire.ts`). Keep them true.
 */
export interface LibraryAgentFacts {
  /** The call that connects a store, as an app writes it. */
  connect: string;
  /** The type of the events the server lists for it, with an example label. */
  eventType: string;
  /** The best of what the agent reads, in a few words. */
  sees: string;
  /** The lines of the daily compatibility checks whose releases count for it. */
  compatibilityLines: string[];
}

export const LIBRARY_AGENT_FACTS: Record<string, LibraryAgentFacts> = {
  rocket: {
    connect: "pod({ items: [] }, { identify: 'Cart' })",
    eventType: 'pod/Cart',
    sees: 'Every write with its origin, and every reaction with the change that woke it',
    compatibilityLines: ['react'],
  },
  redux: {
    connect: "reduxReporter({ identify: 'Shop' })",
    eventType: 'redux/Shop',
    sees: 'Every action as it reached the reducers, and state changed in place',
    compatibilityLines: ['redux', 'redux-toolkit'],
  },
  zustand: {
    connect: "zustandReporter({ identify: 'Cart' })",
    eventType: 'zustand/Cart',
    sees: 'The action named in set(), and the hydration of persist',
    compatibilityLines: ['zustand'],
  },
  mobx: {
    connect: "reportMobxObservable(cartStore, { identify: 'Cart' })",
    eventType: 'mobx/Cart',
    sees: 'Each action by name with its arguments, and the reactions that wrote',
    compatibilityLines: ['mobx'],
  },
  valtio: {
    connect: "reportValtioProxy(basket, { identify: 'Basket' })",
    eventType: 'valtio/Basket',
    sees: 'What one turn of writes changed, and promises as they settle',
    compatibilityLines: ['valtio'],
  },
  jotai: {
    connect: 'reportJotaiAtoms(store, { Cart: cartAtom })',
    eventType: 'jotai/Cart',
    sees: 'Atom by atom, the write that made each change',
    compatibilityLines: ['jotai'],
  },
  recoil: {
    connect: '<ReportRecoilState selectors />',
    eventType: 'recoil/cartState',
    sees: 'Every atom by its key, and selectors by the value Recoil already has',
    compatibilityLines: ['recoil'],
  },
  'legend-state': {
    connect: "reportLegendObservable(shop$, { identify: 'Shop' })",
    eventType: 'legend/Shop',
    sees: 'Changes from sync and persist, and the writes still queued for the server',
    compatibilityLines: ['legend-state-2', 'legend-state-3'],
  },
  xstate: {
    connect: "xstateInspector({ identify: 'Checkout' })",
    eventType: 'xstate/Checkout',
    sees: 'Each event, the actor that sent it, and the events the state handles now',
    compatibilityLines: ['xstate', 'xstate-store'],
  },
  'tanstack-query': {
    connect: "reportQueryClient(queryClient, { identify: 'Queries' })",
    eventType: 'tanstackQuery/Queries ["todos"]',
    sees: 'Every query and mutation with the action of the cache, and calls that matched nothing',
    compatibilityLines: ['tanstack-query'],
  },
  react: {
    connect: "useReducer(cartReducer, [], { identify: 'Cart' })",
    eventType: 'useReducer/Cart',
    sees: 'The actions each commit applied, and the component that made the call',
    compatibilityLines: ['react'],
  },
};

/** The facts of a library of `LIBRARIES`. An id with none is a mistake of the caller's: it throws. */
export function agentFactsOf(id: string): LibraryAgentFacts {
  const facts = LIBRARY_AGENT_FACTS[id];
  if (facts === undefined) {
    throw new Error(`No agent facts are written for the library "${id}"`);
  }
  return facts;
}
