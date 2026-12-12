// "What Happens When Your AI Coding Agent Can Actually See Your Application State?": the Orbit
// Supply shop rendered by React in jsdom, in five versions (the badge bug, a store that replaces
// its list, a button that is not wired, the fix, the coupon feature), and its regression tests
// run before and after the fix. The agent's side is played by a script with the calls the server
// tells an agent to make, and the click is a script's click in jsdom: no model takes part.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { repoRoot } from './session.mjs';

const folder = 'recipes/blog/when-your-ai-agent-can-see-application-state';
const inRecipe = (path) => join(repoRoot, folder, path);

export const libraries = ['zustand', 'react', 'react-dom', 'jsdom'];

export const runs = [
  { name: 'bug', app: `${folder}/app-before/Shop.tsx` },
  { name: 'store', app: `${folder}/app-store-bug/Shop.tsx` },
  { name: 'button', app: `${folder}/app-button-bug/Shop.tsx` },
  { name: 'fixed', app: `${folder}/app-fixed/Shop.tsx` },
  { name: 'feature', app: `${folder}/app-feature/Shop.tsx` },
  { name: 'testBefore', app: `${folder}/app-before/cart.spec.tsx` },
  { name: 'testFixed', app: `${folder}/app-fixed/cart.spec.tsx` },
  { name: 'testFeature', app: `${folder}/app-feature/cart.spec.tsx` },
];

const QUOTED_STATUS = ['running', 'connected', 'app', 'cursor', 'eventsHeld', 'errorEvents', 'labels'];

/** JSON as the article prints it: indented, with a part that fits on one line written on one. */
function onOneLine(value) {
  if (Array.isArray(value)) return `[${value.map(onOneLine).join(', ')}]`;
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  const fields = Object.entries(value).map(([key, item]) => `${JSON.stringify(key)}: ${onOneLine(item)}`);
  return fields.length === 0 ? '{}' : `{ ${fields.join(', ')} }`;
}

function pretty(value, indent = '') {
  const flat = onOneLine(value);
  if (value === null || typeof value !== 'object' || indent.length + flat.length <= 84) return flat;
  const inner = `${indent}  `;
  if (Array.isArray(value)) return `[\n${value.map((item) => `${inner}${pretty(item, inner)}`).join(',\n')}\n${indent}]`;
  const fields = Object.entries(value).map(([key, item]) => `${inner}${JSON.stringify(key)}: ${pretty(item, inner)}`);
  return `{\n${fields.join(',\n')}\n${indent}}`;
}

/** What the article quotes from a run, beside the whole record. */
export function snippets(record) {
  const json = (value) => `${pretty(value)}\n`;
  const callsOf = (tool) => record.calls.filter((call) => call.tool === tool);
  if (record.name === 'bug') {
    const status = callsOf('status')[0].result;
    return {
      'status-bug.json': json(Object.fromEntries(QUOTED_STATUS.map((key) => [key, status[key]]))),
      'wait-bug.json': json(callsOf('wait_for_event')[0].result),
    };
  }
  if (record.name === 'feature') return { 'wait-feature.json': json(callsOf('wait_for_event')[0].result) };
  if (record.name === 'testBefore') {
    // The failing test and its assertion, as the runner's summary prints them, its time left out
    const failing = record.screen.indexOf('✖ failing tests:');
    const lines = record.screen.slice(failing + 3, failing + 7).filter((line) => line.trim() !== '');
    return { 'test-before.txt': `${lines.map((line) => line.replace(/ \([\d.]+ms\)$/, '')).join('\n')}\n` };
  }
  return {};
}

/** A regression test run with Node's own runner, as a reader runs it: what it printed is the screen. */
function runTests(spec) {
  const result = spawnSync(
    process.execPath,
    ['--import', './node-jsx.mjs', '--test', '--test-reporter=spec', spec.replace(`${folder}/`, '')],
    { cwd: inRecipe('.'), encoding: 'utf8' },
  );
  // A failure's stack names this machine's folders and Node's internals: it is left out
  const lines = result.stdout.trimEnd().split('\n');
  for (const line of lines) if (!/^\s+at /.test(line)) console.log(line);
}

export async function drive(session) {
  const run = runs.find((candidate) => candidate.name === process.argv[3]);
  if (run.app.endsWith('.spec.tsx')) {
    runTests(run.app);
    return;
  }
  // The page before React loads, and Node taught to load the shop's .ts and .tsx files
  await import(pathToFileURL(inRecipe('dom.mjs')).href);
  await import(pathToFileURL(inRecipe('node-jsx.mjs')).href);
  const { act, createElement } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { rocketStateMcp } = await import('rocket-state/adapters');

  // The app's own switch, as its entry file writes it: development only
  if (process.env.NODE_ENV !== 'production') {
    rocketStateMcp.enable({ name: 'Orbit Supply', port: session.port });
  }
  const { Shop } = await import(pathToFileURL(join(repoRoot, run.app)).href);

  const read = (name) => document.querySelector(`[data-shop="${name}"]`).textContent;
  const click = (name) => act(async () => document.querySelector(`[data-shop="${name}"]`).click());
  const printScreen = () => console.log(`screen: badge ${read('badge')}, total ${read('total')}`);
  async function typeInto(name, text) {
    const field = document.querySelector(`[data-shop="${name}"]`);
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, text);
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  const root = createRoot(document.getElementById('root'));
  await act(async () => root.render(createElement(Shop)));
  await session.settle();
  printScreen();

  if (run.name === 'feature') {
    session.say('Before the prompt: one fuel cell is already in the cart, as the home page demo starts');
    await click('add');
    await session.settle();
    printScreen();
  }
  const status = await session.call('status');

  if (run.name === 'feature') {
    session.say('The browser (a script over jsdom): type "ORBIT10" in the coupon field, click "Apply"');
    await typeInto('coupon', 'ORBIT10');
    await click('apply');
  } else if (run.name === 'store') {
    session.say('The browser (a script over jsdom): click "Add to cart" twice');
    await click('add');
    await click('add');
  } else {
    session.say('The browser (a script over jsdom): click "Add to cart"');
    await click('add');
  }
  await session.settle(300);
  printScreen();

  if (run.name === 'button') {
    await session.call('wait_for_event', { since: status.cursor, detail: 'changes', timeoutMs: 2000 });
    await session.call('status');
  } else if (run.name === 'feature') {
    await session.call('wait_for_event', { since: status.cursor, action: 'coupon/', detail: 'changes', settleMs: 300 });
    await session.call('get_state', { path: 'Cart.coupon' });
  } else {
    await session.call('wait_for_event', { since: status.cursor, detail: 'changes', settleMs: 300 });
    await session.call('get_state', { path: 'Cart.items' });
  }
  rocketStateMcp.disable();
}
