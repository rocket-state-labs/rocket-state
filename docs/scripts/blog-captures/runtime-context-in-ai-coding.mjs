// "What Is Runtime Context in AI Coding, and Why Does It Matter?": what the cart's code alone says
// (`static`, the reducer run on its own initial state), what the running shop says after one click
// with the coupon an earlier visit saved (`coupon`), and the same click with no saved coupon
// (`noCoupon`), the test that changes one thing. The agent's side is played by a script with the
// calls the server tells an agent to make: no model takes part.
const folder = 'recipes/blog/runtime-context-in-ai-coding';

export const libraries = ['@reduxjs/toolkit', 'redux'];

export const runs = [
  { name: 'static', app: `${folder}/static-reading.mjs` },
  { name: 'coupon', app: `${folder}/shop.mjs` },
  { name: 'noCoupon', app: `${folder}/shop.mjs`, savedCoupon: 'none' },
];

const eventAfterClick = (record) =>
  record.calls.find((call) => call.tool === 'wait_for_event').result.events.find((event) => event.action?.type === 'cart/added');

/** What the article quotes from a run: the reading of the code, the click's event, the cart. */
export function snippets(record) {
  if (record.name === 'static') return { 'static-reading.txt': `${record.screen.join('\n')}\n` };
  const added = eventAfterClick(record);
  const cartRead = record.calls.find((call) => call.tool === 'get_state' && call.args.path === 'Shop.cart').result;
  const totalChange = added.changes.find((change) => change.path === 'Shop.cart.total');
  return {
    [`added-${record.name}.json`]: `${JSON.stringify(added, null, 2)}\n`,
    [`cart-${record.name}.json`]: `${JSON.stringify({ path: cartRead.path, state: cartRead.state }, null, 2)}\n`,
    [`total-${record.name}.json`]: `${JSON.stringify(totalChange)}\n`,
  };
}

export async function drive(session, startApp) {
  // `run.mjs` is started as `run.mjs <slug> <run> <output file>`: the run says what the last visit saved
  const run = runs.find((candidate) => candidate.name === process.argv[3]);
  if (run.savedCoupon !== undefined) process.env.SAVED_COUPON = run.savedCoupon;
  session.say('The page opens: the app restores what the last visit saved and signs the user in');
  const app = await startApp();
  if (run.name === 'static') return;
  await session.settle(600);

  session.say('The agent asks what the app reports, and keeps the cursor; the user clicks "Add a fuel cell"');
  const status = await session.call('status');
  app.clickAddFuelCell();
  await session.call('wait_for_event', { since: status.cursor, detail: 'changes' });
  await session.call('get_state', { path: 'Shop.cart' });
  await session.call('find_in_state', { text: 'ORBIT10' });
  await session.call('find_in_state', { text: 'newsletter' });
  await session.call('get_state', { path: 'Shop.session' });
  await session.call('list_events', { label: 'Shop', path: 'Shop.cart', detail: 'changes' });
}
