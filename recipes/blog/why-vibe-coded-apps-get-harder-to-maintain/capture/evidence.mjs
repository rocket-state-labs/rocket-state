// One shopper on one version of the checkout, as the article's capture plays it: the shopper's
// steps (what the panel shows beside the total worked out on paper), then the loop an agent runs
// around the last one. A script makes the calls; no model takes part.
import '../main.mjs';

const dollars = (cents) => `$${(cents / 100).toFixed(2)}`;

/**
 * @param {{ call: (tool: string, args?: object) => Promise<any>, settle: (ms?: number) => Promise<void> }} session
 * @param {string} appFile the version of the shop, from this folder
 */
export async function evidence(session, appFile) {
  const { createShop, totalShown } = await import(`../${appFile}`);
  const shop = createShop();

  // What a shopper would work out on paper, kept apart from the app's own code (prices in cents)
  const byHand = () => {
    const { items } = shop.cart.getState();
    const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const wrapping = items.length > 0 && shop.checkout.getState().giftWrap ? 350 : 0;
    return subtotal + (items.length > 0 ? 700 : 0) + wrapping;
  };
  const screen = (step) =>
    console.log(
      `${step.padEnd(34)} panel shows ${dollars(totalShown(shop))}   by hand ${dollars(byHand())}`,
    );

  shop.cart.getState().add('helmet', 3200);
  screen('shopper adds a helmet ($32.00)');
  shop.cart.getState().add('patch', 450);
  screen('shopper adds a patch ($4.50)');
  shop.checkout.getState().setGiftWrap(true);
  screen('shopper turns on gift wrap');
  await session.settle();

  // 1. The agent asks what the app reports; the cursor marks now
  const status = await session.call('status');
  // 2. The shopper changes the helmets to 2 (the app acts, not the agent)
  shop.cart.getState().setQuantity('helmet', 2);
  screen('shopper sets helmets to 2');
  // 3. The agent waits for what the click did
  await session.call('wait_for_event', { since: status.cursor, detail: 'changes', settleMs: 300 });
  // 4. Did the Checkout store change after the click?
  await session.call('wait_for_event', {
    since: status.cursor,
    label: 'Checkout',
    timeoutMs: 1500,
  });
  // 5. The Checkout store, every store as it is now, and the keys named total
  await session.call('get_state', { path: 'Checkout' });
  await session.call('get_state', { depth: 3 });
  await session.call('find_in_state', { text: 'total', in: 'keys' });
}
