/**
 * The live stage of Zustand's pages: a vanilla Zustand store with `devtools` and `persist`,
 * the real `zustandReporter()` inside both, and a session of its own (`runStage`). Every
 * button calls the store's own functions; what the session sent and what an agent reads of
 * it are drawn by the page.
 *
 * Its storage answers as React Native's `AsyncStorage` does, a moment after it is asked, and
 * lives as long as the page: "Start again" makes the store again, and it hydrates from what
 * it saved. Its code is the code the setup page shows: keep the two alike.
 */
import { createStore } from 'zustand/vanilla';
import { createJSONStorage, devtools, persist } from 'zustand/middleware';
import { zustandReporter } from 'rocket-state/adapters/zustand';
import { runStage } from '../../hub/stage/runStage';

interface Shop {
  items: string[];
  coupon: string | null;
  user: string | null;
  accessToken: string | null;
  add: (item: string) => void;
  applyCoupon: (code: string) => void;
  signIn: (user: string, accessToken: string) => void;
  signOut: () => void;
}

/** How long storage takes to answer: long enough to add something before it does. */
const STORAGE_ANSWER_MILLISECONDS = 1200;

/** What storage holds: a cart saved on an earlier visit, then what `persist` writes. */
const saved = new Map<string, string>([
  ['shop', JSON.stringify({ state: { items: ['antenna'], coupon: null }, version: 0 })],
]);

/** Storage that answers later, with what it held when it was asked, as `AsyncStorage` does. */
const slowStorage = {
  getItem(name: string): Promise<string | null> {
    const value = saved.get(name) ?? null;
    return new Promise((resolve) => setTimeout(() => resolve(value), STORAGE_ANSWER_MILLISECONDS));
  },
  async setItem(name: string, value: string): Promise<void> {
    saved.set(name, value);
  },
  async removeItem(name: string): Promise<void> {
    saved.delete(name);
  },
};

function createShop(reporter: ReturnType<typeof zustandReporter>) {
  return createStore<Shop>()(
    devtools(
      persist(
        reporter((set, _get, store) => ({
          items: [],
          coupon: null,
          user: null,
          accessToken: null,
          add: (item) => set((shop) => ({ items: [...shop.items, item] }), false, 'cart/add'),
          // No name given: the change is reported with no action
          applyCoupon: (code) => set({ coupon: code }),
          signIn: (user, accessToken) => set({ user, accessToken }, false, 'session/signedIn'),
          // Back to the very state the store was made with: the origin `reset`
          signOut: () => set(store.getInitialState(), true, 'session/signedOut'),
        })),
        {
          name: 'shop',
          storage: createJSONStorage(() => slowStorage),
          partialize: (shop) => ({ items: shop.items, coupon: shop.coupon }),
        },
      ),
    ),
  );
}

runStage({
  sessionName: 'Orbit Supply',
  createApp(showView) {
    const reporter = zustandReporter({ identify: 'Shop' });
    let shop = createShop(reporter);
    const stopListening: Array<() => void> = [];
    const listen = (): void => {
      stopListening.push(shop.subscribe(showView), shop.persist.onFinishHydration(showView));
    };
    listen();

    const actions: Record<string, () => unknown> = {
      fuel: () => shop.getState().add('fuel-cell'),
      shield: () => shop.getState().add('heat-shield'),
      coupon: () => shop.getState().applyCoupon('ORBIT10'),
      signIn: () => shop.getState().signIn('ada', 'tok_4f9c2e71'),
      signOut: () => shop.getState().signOut(),
      // The app opens again, as a reload makes the store again, and the visitor adds at once
      reopen: () => {
        stopListening.splice(0).forEach((stop) => stop());
        shop = createShop(reporter);
        listen();
        shop.getState().add('fuel-cell');
        showView();
      },
    };

    return {
      controls: [
        { id: 'fuel', label: 'Add a fuel cell', note: 'cart/add' },
        { id: 'shield', label: 'Add a heat shield', note: 'cart/add' },
        { id: 'coupon', label: 'Apply ORBIT10', note: 'set() with no name' },
        { id: 'signIn', label: 'Sign in', note: 'session/signedIn, with a token' },
        { id: 'signOut', label: 'Sign out', note: 'back to the first state' },
        { id: 'reopen', label: 'Reopen and add', note: 'before storage answers' },
      ],
      readView() {
        const state = shop.getState();
        return [
          { name: 'Cart', value: state.items.length === 0 ? 'empty' : state.items.join(', ') },
          { name: 'Coupon', value: state.coupon ?? 'none' },
          { name: 'Signed in', value: state.user ?? 'no' },
          { name: 'Storage', value: shop.persist.hasHydrated() ? 'hydrated' : 'answering' },
        ];
      },
      act(controlId) {
        return actions[controlId]?.();
      },
      stop() {
        stopListening.splice(0).forEach((stop) => stop());
        reporter.stopReporting();
      },
    };
  },
});
