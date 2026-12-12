// "The Missing Feedback Loop in AI-Assisted Software Engineering": Orbit Supply, a parts shop
// rendered by React in jsdom with four faults that can be switched on. One session walks through a
// coupon kept outside every reported store and a button that is not wired, then reports the
// coupon with one call; one run per fault feeds the table of what each layer sees; and the shop's
// tests run against each fault. The agent's side is played by a script with the calls the server
// tells an agent to make, and the clicks are a script's in jsdom: no model takes part.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { repoRoot } from './session.mjs';

const folder = 'recipes/blog/missing-feedback-loop-in-ai-assisted-engineering';
const inRecipe = (path) => join(repoRoot, folder, path);

export const libraries = ['zustand', 'react', 'react-dom', 'jsdom'];

const FAULTS = ['lateAnswer', 'staleCopy', 'outsideStore', 'notWired', 'outsideStoreReported'];
const TESTED = ['none', 'lateAnswer', 'staleCopy', 'outsideStore', 'notWired'];

export const runs = [
  { name: 'walkthrough', app: `${folder}/app.jsx` },
  ...FAULTS.map((fault) => ({ name: fault, app: `${folder}/app.jsx` })),
  ...TESTED.map((fault) => ({ name: `tests-${fault}`, app: `${folder}/search.spec.jsx` })),
];

/** JSON on one line, as the article prints a short answer. */
function onOneLine(value) {
  if (Array.isArray(value)) return `[${value.map(onOneLine).join(', ')}]`;
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  const fields = Object.entries(value).map(([key, item]) => `${JSON.stringify(key)}: ${onOneLine(item)}`);
  return fields.length === 0 ? '{}' : `{ ${fields.join(', ')} }`;
}

/** What the article quotes from a run, beside the whole record. */
export function snippets(record) {
  if (record.name === 'walkthrough') {
    const [wait] = record.calls.filter((call) => call.tool === 'wait_for_event');
    return { 'wait-walkthrough.json': `${onOneLine(wait.result)}\n` };
  }
  if (record.name === 'tests-outsideStore') {
    // The failing test and its assertion, as the runner's summary prints them, its time left out
    const summary = record.screen.indexOf('✖ failing tests:');
    const failing = record.screen.findIndex((line, index) => index > summary && line.startsWith('✖ '));
    const quoted = [];
    for (const line of record.screen.slice(failing)) {
      if (line.trim() === '') continue;
      quoted.push(line.replace(/ \([\d.]+ms\)$/, ''));
      if (quoted.length > 2 && !line.trimEnd().endsWith('+')) break;
    }
    return { 'test-outsideStore.txt': `${quoted.join('\n')}\n` };
  }
  return {};
}

/** The shop's tests, run with Node's own runner against one fault: what it printed is the screen. */
function runTests(fault) {
  const result = spawnSync(process.execPath, ['--import', './node-jsx.mjs', '--test', '--test-reporter=spec', 'search.spec.jsx'], {
    cwd: inRecipe('.'),
    encoding: 'utf8',
    env: { ...process.env, FAULTS: fault === 'none' ? '' : fault },
  });
  // A failure's stack names this machine's folders and Node's internals: it is left out
  for (const line of result.stdout.trimEnd().split('\n')) if (!/^\s+at /.test(line)) console.log(line);
}

export async function drive(session) {
  const runName = process.argv[3];
  if (runName.startsWith('tests-')) {
    runTests(runName.replace(/^tests-/, ''));
    return;
  }
  // The page before React loads, and Node taught to load the shop's .jsx file
  await import(pathToFileURL(inRecipe('dom.mjs')).href);
  await import(pathToFileURL(inRecipe('node-jsx.mjs')).href);
  const { act, createElement } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { rocketStateMcp } = await import('rocket-state/adapters');
  const { outline, type } = await import(pathToFileURL(inRecipe('page.mjs')).href);

  // The app's own switch, as its entry file writes it: development only
  if (process.env.NODE_ENV !== 'production') {
    rocketStateMcp.enable({ name: 'Orbit Supply', port: session.port });
  }
  const { createShop } = await import(pathToFileURL(inRecipe('app.jsx')).href);
  const faults = runName === 'walkthrough' ? ['outsideStore', 'notWired'] : [runName];
  const { Shop, connectCoupon } = createShop(new Set(faults));
  const root = createRoot(document.getElementById('root'));
  await act(async () => root.render(createElement(Shop)));
  await session.settle();

  const button = (name) => [...document.querySelectorAll('button')].find((each) => each.textContent === name);
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const printPage = (moment) => {
    console.log(`# page ${moment}`);
    for (const line of outline().split('\n')) console.log(line);
  };
  const waitArgs = (cursor) => ({ since: cursor, detail: 'changes', settleMs: 100, timeoutMs: 800 });

  const status = await session.call('status');
  printPage('before');

  if (runName === 'walkthrough') {
    session.say('The user clicks "Apply LAUNCH15"');
    await act(async () => button('Apply LAUNCH15').click());
    printPage('after');
    await session.call('wait_for_event', waitArgs(status.cursor));
    await session.call('find_in_state', { text: '15' });

    session.say('The user clicks "Remove"');
    await act(async () => button('Remove').click());
    await session.call('wait_for_event', waitArgs(status.cursor));

    session.say('A change to the code: the coupon store is reported, with identify: "Coupon"');
    connectCoupon();
    await session.settle();
    await session.call('get_state', { path: 'Coupon' });
    printPage('still');
    await session.call('status');
  } else {
    if (runName === 'lateAnswer') {
      session.say('The user types "ro", then 50 ms later "roc" (the server answers "roc" first)');
      const input = document.querySelector('input');
      await act(async () => type(input, 'ro'));
      await wait(50);
      await act(async () => type(input, 'roc'));
      await act(async () => wait(700));
    } else {
      const action = { staleCopy: 'Add one', outsideStore: 'Apply LAUNCH15', outsideStoreReported: 'Apply LAUNCH15', notWired: 'Remove' }[runName];
      session.say(`The user clicks "${action}"`);
      await act(async () => button(action).click());
      await session.settle();
    }
    printPage('after');
    await session.call('wait_for_event', waitArgs(status.cursor));
    await session.call('get_state', { path: 'Shop', depth: 3 });
  }
  rocketStateMcp.disable();
}
