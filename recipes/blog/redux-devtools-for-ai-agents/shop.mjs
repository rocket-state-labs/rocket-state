// shop.mjs: turns the session on and plays the page of the shop: a heartbeat every 50 ms, two
// items added, then the coupon. The "screen" prints the total after each step.
import { rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({
    name: 'Orbit Supply',
    port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
  });
}

const wait = (/** @type {number} */ milliseconds) =>
  new Promise((done) => setTimeout(done, milliseconds));

/** @param {typeof import('./store.mjs')} cart */
export function openShop(cart) {
  const { store } = cart;
  const screen = () => console.log(`screen: total ${store.getState().cart.total}`);
  /** @type {ReturnType<typeof setInterval> | undefined} */
  let beating;
  screen();
  return {
    /** The heartbeat starts, and the shopper adds a fuel cell, then an antenna. */
    async fillCart() {
      beating = setInterval(() => store.dispatch(cart.heartbeat()), 50);
      await wait(250);
      store.dispatch(cart.added({ id: 'fuel-cell', price: 25 }));
      screen();
      await wait(400);
      store.dispatch(cart.added({ id: 'antenna', price: 15 }));
      screen();
      await wait(400);
    },
    applyCoupon() {
      store.dispatch(cart.couponApplied('SAVE10'));
      screen();
    },
    stopHeartbeat() {
      clearInterval(beating);
    },
  };
}
