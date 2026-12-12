// The run "sprawl": the same cart grown without the habits. The cart's state can be written from
// two places, and a pod nobody labelled holds another piece of state. It shows what the events can
// and cannot say about such a design. A script plays the user and the agent; no model takes part.
import { pod } from 'rocket-state';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

/** @param {{ call: (tool: string, args?: object) => Promise<any>, settle: (ms?: number) => Promise<void> }} session */
export async function play(session) {
  rocketStateReduxDevTools.enable({
    name: 'Orbit Supply (sprawl)',
    mcp: { port: Number(process.env.ROCKET_STATE_PORT) },
  });
  const cart$ = pod(
    { lines: ['fuel-cell', 'antenna'], savedForLater: /** @type {string[]} */ ([]) },
    { identify: 'Cart' },
  );
  const recentlyViewed$ = pod({ skus: /** @type {string[]} */ ([]) }); // no label

  // Writer 1: the cart page moves the item
  const saveFromCartPage = (sku) => {
    cart$.lines.remove((line) => line === sku);
    cart$.savedForLater.push(sku);
  };
  // Writer 2: a "save" heart on the product page copies the item and forgets to take it out
  const saveFromProductPage = (sku) => {
    cart$.savedForLater.push(sku);
    recentlyViewed$.skus.push(sku);
  };

  await session.settle();
  const first = await session.call('status');
  cart$.lines.push('helmet'); // gives the first report of the label something to hide behind
  await session.call('wait_for_event', { since: first.cursor, detail: 'changes', settleMs: 300 });
  const second = await session.call('status');
  saveFromCartPage('fuel-cell');
  await session.call('wait_for_event', { since: second.cursor, detail: 'changes', settleMs: 300 });
  const third = await session.call('status');
  saveFromProductPage('antenna');
  await session.call('wait_for_event', { since: third.cursor, detail: 'changes', settleMs: 300 });
  await session.call('get_state', {});
  await session.call('status');
}
