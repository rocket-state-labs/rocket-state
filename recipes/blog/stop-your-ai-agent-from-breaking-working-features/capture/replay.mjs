// Replays one interaction on one version of the cart, as the article's capture plays it: a script
// plays the user (it calls the store's actions, as a click handler would) and the agent (the calls
// around the clicks). No model takes part. The calls are kept by the capture.
/** @type {Record<string, Array<[string, (state: any) => void]>>} */
const scenarios = {
  // What the app already did before the coupon existed.
  baseline: [
    ['add fuel-cell', (state) => state.add({ id: 'fuel-cell', priceCents: 4000 })],
    ['add antenna', (state) => state.add({ id: 'antenna', priceCents: 2500 })],
    ['remove antenna', (state) => state.remove('antenna')],
  ],
  // A path that only exists with the coupon.
  coupon: [
    ['add fuel-cell', (state) => state.add({ id: 'fuel-cell', priceCents: 4000 })],
    ['add antenna', (state) => state.add({ id: 'antenna', priceCents: 2500 })],
    ['apply ORBIT10', (state) => state.applyCoupon('ORBIT10')],
    ['remove antenna', (state) => state.remove('antenna')],
  ],
};

/**
 * @param {{ call: (tool: string, args?: object) => Promise<any>, settle: (ms?: number) => Promise<void> }} session
 * @param {'before' | 'after' | 'fixed' | 'control'} version
 * @param {'baseline' | 'coupon'} scenario
 */
export async function replay(session, version, scenario) {
  await import(`../${version}/main.mjs`);
  const { cart } = await import(`../${version}/cart.mjs`);
  await session.settle(); // the app's first report has reached the server

  const { cursor } = await session.call('status'); // the loop's first call: the cursor marks now
  for (const [name, click] of scenarios[scenario]) {
    console.log(`the user clicks: ${name}`);
    click(cart.getState());
    await session.settle(200);
  }
  await session.call('wait_for_event', { since: cursor, detail: 'changes', settleMs: 300 });
  await session.call('get_state', { path: 'Cart', depth: 3 });
}
