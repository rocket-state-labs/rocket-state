// "Why Your AI Coding Agent Keeps Failing to Fix the Same Bug": one Redux shop whose badge reads 0
// after "Add to cart" for five different bugs, one run per bug, then an app with two bugs patched
// one at a time, in three rounds. The click is a DOM click in jsdom. The agent's side is played by
// a script with the loop the server teaches (status, the click, wait_for_event, get_state): no
// model takes part.
const folder = 'recipes/blog/why-your-ai-agent-keeps-failing-to-fix-the-same-bug';
const app = `${folder}/shop-app.mjs`;

export const libraries = ['react', 'react-dom', 'react-redux', 'redux', 'jsdom'];

export const runs = [
  { name: 'noDispatch', app, faults: ['noDispatch'] },
  { name: 'wrongType', app, faults: ['wrongType'] },
  { name: 'inPlace', app, faults: ['inPlace'] },
  { name: 'staleCount', app, faults: ['staleCount'] },
  { name: 'noSubscribe', app, faults: ['noSubscribe'] },
  // The two-bug app: both bugs, after the handler's patch, after the count's patch
  { name: 'round1', app, faults: ['noDispatch', 'staleCount'] },
  { name: 'round2', app, faults: ['staleCount'] },
  { name: 'round3', app, faults: [] },
];

/** What the article quotes from a run: what `wait_for_event` returned after the click. */
export function snippets(record) {
  const waited = record.calls.find((call) => call.tool === 'wait_for_event');
  return { [`wait-${record.name}.json`]: `${JSON.stringify(waited.result, null, 2)}\n` };
}

export async function drive(session, startApp) {
  // `run.mjs` is started as `run.mjs <slug> <run> <output file>`: the run says which bugs are on
  const run = runs.find((candidate) => candidate.name === process.argv[3]);
  const { mountShop } = await startApp();
  const shop = mountShop(run.faults);
  await session.settle(600);

  session.say(`Bugs in the code: ${run.faults.join(', ') || 'none'}. The agent marks now, then the user clicks "Add to cart"`);
  const status = await session.call('status');
  await shop.click();
  await session.call('wait_for_event', { since: status.cursor, detail: 'changes', timeoutMs: 1500 });
  await session.call('get_state', { path: 'Shop.cart' });
  await session.call('status');
  shop.unmount();
}
