/**
 * The app of the home page's "one session" scene: one shop that keeps its state in every
 * library the site documents, and in pods. What each store holds, and every event the scene
 * shows the server holding, is what a real server held for this app: `tests/docs.homeMission.test.ts`
 * builds it with the real libraries and the real adapters, and checks each figure here.
 *
 * The scene counts events from 1, as the server counts them within a session.
 */
import type { ShownEvent } from '../stores/storeEvents';

export interface MissionStore {
  id: string;
  /** The id `<LibraryLogo>` draws. */
  logo: string;
  library: string;
  /** What the server calls its events: `<source>/<label>`. */
  type: string;
  /** The path the card shows, one `get_state` takes, and the value there, as JSON. */
  path: string;
  value: string;
  /** It reports as the session starts (an adapter's store); a pod reports from its first write. */
  reportsAtStart: boolean;
}

export const MISSION_STORES: MissionStore[] = [
  { id: 'rocket', logo: 'rocket', library: 'Rocket State', type: 'pod/Rewards', path: 'Rewards.points', value: '0', reportsAtStart: false },
  { id: 'redux', logo: 'redux', library: 'Redux Toolkit', type: 'redux/Shop', path: 'Shop.cart.total', value: '0', reportsAtStart: true },
  { id: 'zustand', logo: 'zustand', library: 'Zustand', type: 'zustand/Ui', path: 'Ui.cartOpen', value: 'false', reportsAtStart: true },
  { id: 'mobx', logo: 'mobx', library: 'MobX', type: 'mobx/Wishlist', path: 'Wishlist.count', value: '2', reportsAtStart: true },
  { id: 'valtio', logo: 'valtio', library: 'Valtio', type: 'valtio/Prefs', path: 'Prefs.currency', value: '"EUR"', reportsAtStart: true },
  { id: 'jotai', logo: 'jotai', library: 'Jotai', type: 'jotai/Search', path: 'Search', value: '""', reportsAtStart: true },
  { id: 'recoil', logo: 'recoil', library: 'Recoil', type: 'recoil/filters', path: 'filters.inStock', value: 'true', reportsAtStart: true },
  { id: 'legend-state', logo: 'legend', library: 'Legend-State', type: 'legend/Session', path: 'Session.user', value: '"ada"', reportsAtStart: true },
  { id: 'xstate', logo: 'xstate', library: 'XState', type: 'xstate/Checkout', path: 'Checkout.value', value: '"browsing"', reportsAtStart: true },
  { id: 'tanstack-query', logo: 'tanstackQuery', library: 'TanStack Query', type: 'tanstackQuery/Queries ["stock"]', path: 'Queries ["stock"].state', value: '"fresh"', reportsAtStart: true },
  { id: 'react', logo: 'react', library: 'React hooks', type: 'useState/Coupon', path: 'Coupon', value: '""', reportsAtStart: true },
];

/**
 * The events the server holds once the session has started, in order: each store says what it
 * holds (a TanStack Query client also reports its list of mutations), then the app loads the
 * reader's rewards into the pod, its first write.
 */
export const STARTING_EVENTS: string[] = [
  ...MISSION_STORES.filter((store) => store.reportsAtStart).flatMap((store) =>
    store.id === 'tanstack-query' ? ['tanstackQuery/Queries mutations', store.type] : [store.type],
  ),
  'pod/Rewards',
];

/** The pod's first write, as the app loads the rewards: a pod reports its whole value then. */
export const REWARDS_LOADED: ShownEvent = {
  type: 'pod/Rewards',
  origin: 'RewardsLoader',
  changes: [{ path: 'Rewards', after: { points: 120 } }],
};

/** What one click on "Add to cart" changes: two stores of two libraries, and a pod. */
export const CLICK_EVENTS: ShownEvent[] = [
  {
    type: 'redux/Shop',
    action: { type: 'cart/added', payload: 'fuel-cell' },
    changes: [
      { path: 'Shop.cart.items[0]', after: 'fuel-cell' },
      { path: 'Shop.cart.total', before: 0, after: 40 },
    ],
  },
  {
    type: 'zustand/Ui',
    action: { type: 'drawer/opened' },
    changes: [{ path: 'Ui.cartOpen', before: false, after: true }],
  },
  {
    type: 'pod/Rewards',
    origin: 'AddButton',
    changes: [{ path: 'Rewards.points', before: 120, after: 160 }],
  },
];
