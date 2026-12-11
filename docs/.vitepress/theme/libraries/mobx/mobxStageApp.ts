/**
 * The app on MobX's live stage: a MobX store made with `makeAutoObservable`, a `flow`, a
 * reaction of the app's that writes the total, and the real `reportMobxObservable()`. Every
 * button calls one of its actions; what the session sent and what an agent reads of it are
 * drawn by the page. It runs in the stage's worker (`mobxStage.worker.ts`), and in
 * `tests/docs.mobxStage.test.ts`, which holds what the page shows equal to the real server.
 *
 * Its code is the code the setup page shows: keep the two alike.
 */
import { flow, makeAutoObservable, reaction } from 'mobx';
import { reportMobxObservable } from 'rocket-state/adapters/mobx';
import type { StageApp } from '../../hub/stage/runStage';

/** What the catalogue knows of each product's price. The mystery crate has none yet. */
const PRICES: Record<string, { amount: number }> = {
  'fuel-cell': { amount: 40 },
  'heat-shield': { amount: 120 },
};

/** How long the coupon's check takes, so that the flow's two steps arrive apart. */
export const COUPON_ANSWER_MILLISECONDS = 900;

async function checkCoupon(code: string): Promise<{ code: string; percentOff: number }> {
  await new Promise((resolve) => setTimeout(resolve, COUPON_ANSWER_MILLISECONDS));
  return { code, percentOff: 10 };
}

class ShopStore {
  items: string[] = [];
  total = 0;
  coupon: string | null = null;
  percentOff = 0;
  user: string | null = null;
  accessToken: string | null = null;

  constructor() {
    makeAutoObservable(this, { applyCoupon: flow });
  }

  get amountDue() {
    return Math.round(this.total * (1 - this.percentOff / 100));
  }

  addItem(id: string) {
    this.items.push(id);
  }

  emptyCart() {
    this.items = [];
  }

  *applyCoupon(code: string) {
    this.coupon = `${code} (checking)`;
    const result: { code: string; percentOff: number } = yield checkCoupon(code);
    this.coupon = result.code;
    this.percentOff = result.percentOff;
  }

  signIn(credentials: { user: string; accessToken: string }) {
    this.user = credentials.user;
    this.accessToken = credentials.accessToken;
  }
}

/** Builds the stage's app; `showView` is called whenever what it shows may have changed. */
export function createMobxStageApp(showView: () => void): StageApp {
  const shop = new ShopStore();

  // The app keeps the total with a reaction of its own. The mystery crate has no price,
  // so this throws for it: MobX catches that, and the adapter reports it
  const stopUpdatingTotal = reaction(
    () => shop.items.length,
    () => {
      shop.total = shop.items.reduce((sum, id) => sum + PRICES[id].amount, 0);
    },
    { name: 'updateTotal' },
  );
  const stopShowing = reaction(
    () => [shop.items.length, shop.total, shop.coupon, shop.user],
    showView,
  );
  const stopReporting = reportMobxObservable(shop, { identify: 'Shop', computeds: ['amountDue'] });

  const actions: Record<string, () => unknown> = {
    fuel: () => shop.addItem('fuel-cell'),
    shield: () => shop.addItem('heat-shield'),
    coupon: () => shop.applyCoupon('ORBIT10'),
    signIn: () => shop.signIn({ user: 'ada', accessToken: 'tok_4f9c2e71' }),
    empty: () => shop.emptyCart(),
    crate: () => shop.addItem('mystery-crate'),
  };

  return {
    controls: [
      { id: 'fuel', label: 'Add a fuel cell', note: 'addItem, then updateTotal' },
      { id: 'shield', label: 'Add a heat shield', note: 'addItem, then updateTotal' },
      { id: 'coupon', label: 'Apply ORBIT10', note: 'a flow, in two steps' },
      { id: 'signIn', label: 'Sign in', note: 'signIn, with a token' },
      { id: 'empty', label: 'Empty the cart', note: 'emptyCart' },
      { id: 'crate', label: 'Add the mystery crate', note: 'updateTotal throws', tone: 'throws' },
    ],
    readView() {
      return [
        { name: 'Cart', value: shop.items.length === 0 ? 'empty' : shop.items.join(', ') },
        { name: 'Amount due', value: `$${shop.amountDue}` },
        { name: 'Coupon', value: shop.coupon ?? 'none' },
        { name: 'Signed in', value: shop.user ?? 'no' },
      ];
    },
    act(controlId) {
      return actions[controlId]?.();
    },
    stop() {
      stopReporting();
      stopShowing();
      stopUpdatingTotal();
    },
  };
}
