/**
 * The app of Jotai's live stage: a Jotai store, its atoms reported by the real
 * `reportJotaiAtoms()`, and the buttons a visitor presses. It runs in the stage's worker
 * (`jotaiStage.worker.ts`), and in `tests/docs.jotaiStage.test.ts`, which checks that what it
 * reports is what the setup page says.
 *
 * Its atoms are the ones the setup page shows: keep the two alike.
 */
import { atom, createStore } from 'jotai/vanilla';
import { splitAtom } from 'jotai/vanilla/utils';
import { reportJotaiAtoms } from 'rocket-state/adapters/jotai';
import type { StageApp } from '../../hub/stage/runStage';
import type { StageControl, StageViewRow } from '../../hub/stage/stageProtocol';

interface Product {
  name: string;
  price?: { amount: number };
}

/** The catalogue. The mystery crate is listed before it has a price: `Total` cannot be read with it. */
const CATALOGUE: Record<string, Product> = {
  'fuel-cell': { name: 'Fuel cell', price: { amount: 40 } },
  'heat-shield': { name: 'Heat shield', price: { amount: 120 } },
  'mystery-crate': { name: 'Mystery crate' },
};

/** How long the coupon's check takes, so that `Discount` is seen pending before it resolves. */
export const COUPON_CHECK_MILLISECONDS = 900;

const wait = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

/** The stage's atoms, made afresh for every start, as an app makes them once. */
export function createShopAtoms() {
  const cartAtom = atom<string[]>([]);
  // A derived atom: its value is state too. Its read throws for the mystery crate
  const totalAtom = atom((get) =>
    get(cartAtom).reduce((sum, id) => sum + (CATALOGUE[id].price as { amount: number }).amount, 0),
  );
  const addToCartAtom = atom(null, (get, set, id: string) => set(cartAtom, [...get(cartAtom), id]));

  const couponAtom = atom<string | null>(null);
  // An async atom: a promise while the code is checked, then what it resolved to
  const discountAtom = atom(async (get) => {
    const code = get(couponAtom);
    if (code === null) {
      return 0;
    }
    await wait(COUPON_CHECK_MILLISECONDS);
    return code === 'ORBIT10' ? 10 : 0;
  });

  const sessionAtom = atom({ user: null as string | null, accessToken: null as string | null });
  const signInAtom = atom(null, (get, set, credentials: { user: string; accessToken: string }) =>
    set(sessionAtom, { ...get(sessionAtom), ...credentials }),
  );

  const stepsAtom = atom([
    { title: 'Fuel the rocket', done: false },
    { title: 'Check the heat shield', done: false },
  ]);
  // One atom per step: the reported list holds atoms, which the adapter reads through
  const checklistAtom = splitAtom(stepsAtom);
  const tickStepAtom = atom(null, (get, set, index: number) => {
    const stepAtom = get(checklistAtom)[index];
    set(stepAtom, { ...get(stepAtom), done: !get(stepAtom).done });
  });

  return {
    cartAtom,
    totalAtom,
    addToCartAtom,
    couponAtom,
    discountAtom,
    sessionAtom,
    signInAtom,
    checklistAtom,
    stepsAtom,
    tickStepAtom,
  };
}

const CONTROLS: StageControl[] = [
  { id: 'fuel', label: 'Add a fuel cell', note: 'AddToCart, a write-only atom' },
  { id: 'shield', label: 'Add a heat shield', note: 'AddToCart: Cart, then Total' },
  { id: 'coupon', label: 'Apply ORBIT10', note: 'Coupon, and the async Discount' },
  { id: 'signIn', label: 'Sign in', note: 'SignIn, with a token' },
  { id: 'tick', label: 'Tick the first step', note: 'an atom of splitAtom' },
  { id: 'crate', label: 'Add the mystery crate', note: "Total's read throws", tone: 'throws' },
];

export function createJotaiStageApp(showView: () => void): StageApp {
  const store = createStore();
  const shop = createShopAtoms();
  const stopReporting = reportJotaiAtoms(
    store,
    {
      Cart: shop.cartAtom,
      Total: shop.totalAtom,
      Coupon: shop.couponAtom,
      Discount: shop.discountAtom,
      Session: shop.sessionAtom,
      Checklist: shop.checklistAtom,
    },
    { actions: { AddToCart: shop.addToCartAtom, SignIn: shop.signInAtom, TickStep: shop.tickStepAtom } },
  );

  // What the screen shows of the discount: the store hands its promise, and says nothing as it settles
  let discountShown = 'none';
  let discountPromise: unknown;
  const readDiscount = (): string => {
    const discount = store.get(shop.discountAtom);
    if (discount !== discountPromise) {
      discountPromise = discount;
      discountShown = store.get(shop.couponAtom) === null ? 'none' : 'checking ORBIT10';
      void discount.then((percentOff) => {
        if (discount === discountPromise) {
          discountShown = percentOff === 0 ? 'none' : `${percentOff}% off`;
          showView();
        }
      });
    }
    return discountShown;
  };
  const readTotal = (): string => {
    try {
      return `$${store.get(shop.totalAtom)}`;
    } catch {
      return 'cannot be read';
    }
  };

  const unsubscribes = [shop.cartAtom, shop.couponAtom, shop.sessionAtom, shop.stepsAtom].map((watched) =>
    store.sub(watched, showView),
  );

  const actions: Record<string, () => unknown> = {
    fuel: () => store.set(shop.addToCartAtom, 'fuel-cell'),
    shield: () => store.set(shop.addToCartAtom, 'heat-shield'),
    coupon: () => store.set(shop.couponAtom, 'ORBIT10'),
    signIn: () => store.set(shop.signInAtom, { user: 'ada', accessToken: 'tok_4f9c2e71' }),
    tick: () => store.set(shop.tickStepAtom, 0),
    crate: () => store.set(shop.addToCartAtom, 'mystery-crate'),
  };

  return {
    controls: CONTROLS,
    readView(): StageViewRow[] {
      const cart = store.get(shop.cartAtom);
      const steps = store.get(shop.stepsAtom);
      return [
        { name: 'Cart', value: cart.length === 0 ? 'empty' : cart.map((id) => CATALOGUE[id].name).join(', ') },
        { name: 'Total', value: readTotal() },
        { name: 'Discount', value: readDiscount() },
        { name: 'Signed in', value: store.get(shop.sessionAtom).user ?? 'no' },
        { name: 'Checklist', value: `${steps.filter((step) => step.done).length} of ${steps.length} done` },
      ];
    },
    act(controlId) {
      return actions[controlId]?.();
    },
    stop() {
      unsubscribes.forEach((unsubscribe) => unsubscribe());
      stopReporting();
    },
  };
}
