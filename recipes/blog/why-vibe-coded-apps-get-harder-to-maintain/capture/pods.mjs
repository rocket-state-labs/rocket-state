// The run "pods": the same loop against the checkout on Rocket State's own engine (shop-pods.mjs).
// A script makes the calls; no model takes part.
import { add, panelLog, setGiftWrap, setQuantity } from '../shop-pods.mjs';

/** @param {{ call: (tool: string, args?: object) => Promise<any>, settle: (ms?: number) => Promise<void> }} session */
export async function play(session) {
  add('helmet', 3200);
  add('patch', 450);
  setGiftWrap(true);
  await session.settle();

  const status = await session.call('status');
  setQuantity(0, 2);
  console.log(`panel totals so far (cents): ${panelLog.join(', ')}`);
  await session.call('wait_for_event', { since: status.cursor, detail: 'changes', settleMs: 300 });
  await session.call('find_in_state', { text: 'total', in: 'keys' });
}
