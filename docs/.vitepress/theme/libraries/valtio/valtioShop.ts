/**
 * The app on the live stage of Valtio's pages: one `proxy()` state, the real
 * `reportValtioProxy()`, and the buttons a visitor presses. It is a module of its own, not the
 * worker, so that `tests/docs.valtioStage.test.ts` can run the very same app against the real
 * server; the worker (`valtioStage.worker.ts`) only hands it to `runStage()`.
 *
 * Its code is the code the setup page shows: keep the two alike.
 */
import { proxy, ref, subscribe } from 'valtio/vanilla';
import { proxySet } from 'valtio/vanilla/utils';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';
import type { StageApp } from '../../hub/stage/runStage';

interface Coupon {
  code: string;
  percentOff: number;
}

/** How long the coupon's check takes, so that the promise is seen pending, then settled. */
const COUPON_ANSWER_MILLISECONDS = 900;

function checkCoupon(code: string): Promise<Coupon> {
  return new Promise((resolve) => {
    setTimeout(() => resolve({ code, percentOff: 10 }), COUPON_ANSWER_MILLISECONDS);
  });
}

const PRICES: Record<string, number> = { 'fuel-cell': 40, 'heat-shield': 120 };

/** Builds the shop and its report; `showView` is called whenever what it shows may have changed. */
export function createValtioShop(showView: () => void): StageApp {
  const shop = proxy({
    cart: { items: [] as string[], total: 0 },
    get itemCount(): number {
      return this.cart.items.length;
    },
    coupon: null as Promise<Coupon> | null,
    saved: proxySet<string>(),
    session: { user: null as string | null, accessToken: null as string | null },
    // A ref() is kept as it is: Valtio announces no change made inside it
    preview: ref({ zoom: 1 }),
  });
  const stopReporting = reportValtioProxy(shop, { identify: 'Shop' });
  const stopListening = subscribe(shop, showView);

  /** What each coupon settled to, as a component's `use()` would read it. */
  const settledCoupons = new WeakMap<Promise<Coupon>, Coupon>();

  function addToCart(id: string): void {
    // Two writes in one turn: one event
    shop.cart.items.push(id);
    shop.cart.total += PRICES[id];
  }

  function applyCoupon(code: string): void {
    const coupon = checkCoupon(code);
    shop.coupon = coupon;
    // (Valtio announces nothing as a promise settles: the page reads it as `use()` would)
    void coupon.then((settled) => {
      settledCoupons.set(coupon, settled);
      showView();
    });
  }

  function toggleSaved(id: string): void {
    if (shop.saved.has(id)) {
      shop.saved.delete(id);
      return;
    }
    shop.saved.add(id);
  }

  function zoomPreview(): void {
    shop.preview.zoom += 1;
    // (No subscriber hears this: the page is redrawn by hand, to show what the server was not told)
    showView();
  }

  const actions: Record<string, () => void> = {
    fuel: () => addToCart('fuel-cell'),
    shield: () => addToCart('heat-shield'),
    coupon: () => applyCoupon('ORBIT10'),
    save: () => toggleSaved('heat-shield'),
    signIn: () => {
      shop.session.user = 'ada';
      shop.session.accessToken = 'tok_4f9c2e71';
    },
    zoom: zoomPreview,
  };

  /** The coupon as a component reading it with `use()` would know it: undefined while pending. */
  function settledCoupon(): Coupon | undefined {
    return shop.coupon === null ? undefined : settledCoupons.get(shop.coupon);
  }

  function describeCoupon(): string {
    if (shop.coupon === null) {
      return 'none';
    }
    const coupon = settledCoupon();
    return coupon === undefined ? 'checking ORBIT10' : `${coupon.code}, ${coupon.percentOff}% off`;
  }

  function describeAmountDue(): string {
    const percentOff = settledCoupon()?.percentOff ?? 0;
    return `$${Math.round(shop.cart.total * (1 - percentOff / 100))}`;
  }

  return {
    controls: [
      { id: 'fuel', label: 'Add a fuel cell', note: 'push and total: two writes' },
      { id: 'shield', label: 'Add a heat shield', note: 'push and total: two writes' },
      { id: 'coupon', label: 'Apply ORBIT10', note: 'a promise in the state' },
      { id: 'save', label: 'Save the heat shield', note: 'proxySet: add, or delete' },
      { id: 'signIn', label: 'Sign in', note: 'session, with a token' },
      { id: 'zoom', label: 'Zoom the preview', note: 'inside a ref(): no event' },
    ],
    readView() {
      return [
        { name: 'Cart', value: shop.itemCount === 0 ? 'empty' : shop.cart.items.join(', ') },
        { name: 'Amount due', value: describeAmountDue() },
        { name: 'Coupon', value: describeCoupon() },
        { name: 'Saved', value: shop.saved.size === 0 ? 'nothing' : [...shop.saved].join(', ') },
        { name: 'Signed in', value: shop.session.user ?? 'no' },
        { name: 'Preview zoom', value: `${shop.preview.zoom}×` },
      ];
    },
    act(controlId) {
      actions[controlId]?.();
    },
    stop() {
      stopListening();
      stopReporting();
    },
  };
}
