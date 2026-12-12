// "From User Interaction to Root Cause": a checkout with three stores (a Zustand cart, a Zustand
// UI store and a TanStack Query cache) whose shipping quote for one item arrives after the quote
// for two. Run as it is three times (`article`, `repeat2`, `repeat3`: the order repeats), with the
// slow quote swapped (`flipped`: the symptom moves), and with the two-line fix (`fixed`). The
// agent's side is played by a script with the calls the server tells an agent to make: no model
// takes part.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from './session.mjs';
import { ruleTable } from '../../../recipes/blog/from-user-interaction-to-root-cause/divergence.mjs';

const folder = 'recipes/blog/from-user-interaction-to-root-cause';

export const libraries = ['zustand', '@tanstack/query-core'];

export const runs = [
  { name: 'article', app: `${folder}/app.mjs` },
  { name: 'repeat2', app: `${folder}/app.mjs` },
  { name: 'repeat3', app: `${folder}/app.mjs` },
  { name: 'flipped', app: `${folder}/app.mjs` },
  { name: 'fixed', app: `${folder}/fixed/app.mjs` },
];

/** The paths the agent reads at the end: the cart, the UI store and the two cache entries, as the docs write them. */
const STATE_PATHS = ['Cart.items', 'Ui', '["Queries [\\"shipping\\",1]"].data', '["Queries [\\"shipping\\",2]"].data'];

/** A value with the functions the server shows by name left out: the `Ui` store's two actions. */
function withoutFunctions(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return value;
  const kept = Object.entries(value).filter(([, inner]) => inner?.__type !== 'Function');
  return Object.fromEntries(kept.map(([key, inner]) => [key, withoutFunctions(inner)]));
}

/** What `grep -n "shippingCopied\|setShipping" checkout.mjs` prints on the file as a reader saves it. */
function grepOfCheckout() {
  const source = readFileSync(join(repoRoot, folder, 'checkout.mjs'), 'utf8');
  const lines = source.split('\n').filter((line) => !/\/\/ #(end)?region/.test(line));
  const found = lines.flatMap((line, index) => (/shippingCopied|setShipping/.test(line) ? [`${index + 1}:${line}`] : []));
  return ['$ grep -n "shippingCopied\\|setShipping" checkout.mjs', ...found].join('\n');
}

/** What the article quotes from a run, beside the whole record. */
export function snippets(record) {
  const callTo = (tool) => record.calls.find((call) => call.tool === tool);
  const waited = callTo('wait_for_event');
  const quoted = {
    [`screen-${record.name}.txt`]: `${record.screen.join('\n')}\n`,
    [`rule-${record.name}.txt`]: `${ruleTable(waited.result.events)}\n`,
    [`state-${record.name}.json`]: `${JSON.stringify(withoutFunctions(callTo('get_state').result.values), null, 2)}\n`,
  };
  if (record.name !== 'article') return quoted;
  const { connected, app, cursor, labelledPods } = callTo('status').result;
  return {
    ...quoted,
    'status-article.json': `${JSON.stringify({ connected, app, cursor, labelledPods }, null, 2)}\n`,
    'wait-args-article.json': `${JSON.stringify(waited.args)}\n`,
    'grep-checkout.txt': `${grepOfCheckout()}\n`,
  };
}

export async function drive(session, startApp) {
  // The run's name, as `run.mjs <slug> <run> <output>` was started: the flipped run makes the
  // quote for two items the slow one, and changes nothing else
  if (process.argv[3] === 'flipped') process.env.SLOW_QUOTE_FOR = '2';
  const app = await startApp();
  await session.settle(500);

  session.say('The agent is asked: the total is wrong after two items. It starts with status and keeps the cursor.');
  const status = await session.call('status');

  session.say('The customer clicks through the page (a script plays the customer).');
  // The screen's lines are kept with the milliseconds since the first click
  const print = console.log;
  const start = performance.now();
  console.log = (line) => print(`${Math.round(performance.now() - start)} ms ${line}`);
  app.customerClicks();
  try {
    await session.call('wait_for_event', { since: status.cursor, detail: 'changes', settleMs: 1500, timeoutMs: 5000 });
  } finally {
    console.log = print;
  }

  session.say('The agent reads the three stores as they are now.');
  await session.call('get_state', { paths: STATE_PATHS });
}
