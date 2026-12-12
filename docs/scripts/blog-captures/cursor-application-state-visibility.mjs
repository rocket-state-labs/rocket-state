// "How to Give Cursor Real-Time Visibility Into Your Application State": the Orbit Supply shop with
// two Zustand stores, rendered by React in jsdom, with the drawer that reads its store once
// (`before`) and the drawer that subscribes (`after`); the answers of a missing connection and of
// a filter that leaves the event out (`missing`); and the drawer's tests against each drawer. No
// Cursor session was run: the calls are a script's, the ones the article asks Cursor's agent to
// make, and the clicks are a script's in jsdom. No model takes part.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { repoRoot } from './session.mjs';

const folder = 'recipes/blog/cursor-application-state-visibility';
const inRecipe = (path) => join(repoRoot, folder, path);
const fromRecipe = (path) => import(pathToFileURL(inRecipe(path)).href);

export const libraries = ['zustand', 'react', 'react-dom', 'jsdom'];

export const runs = [
  { name: 'before', app: `${folder}/DrawerBuggy.tsx` },
  { name: 'after', app: `${folder}/DrawerFixed.tsx` },
  { name: 'missing', app: `${folder}/stores.ts` },
  { name: 'testBefore', app: `${folder}/drawer.spec.tsx` },
  { name: 'testAfter', app: `${folder}/drawer.spec.tsx` },
];

/** JSON on one line, as the article prints a short answer. */
function onOneLine(value) {
  if (Array.isArray(value)) return `[${value.map(onOneLine).join(', ')}]`;
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  const fields = Object.entries(value).map(([key, item]) => `${JSON.stringify(key)}: ${onOneLine(item)}`);
  return fields.length === 0 ? '{}' : `{ ${fields.join(', ')} }`;
}

/** JSON as the article prints it: indented, with a part that fits on one line written on one. */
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
  if (record.name === 'before') {
    const status = record.calls.find((call) => call.tool === 'status').result;
    const labels = status.labels.map(({ label, source, events }) => ({ label, source, events }));
    const wait = record.calls.find((call) => call.tool === 'wait_for_event').result;
    const events = wait.events.map(({ id, type, action, changes }) => ({ id, type, action, changes }));
    return {
      'status-before.json': `${pretty({ connected: status.connected, app: status.app, cursor: status.cursor, labels })}\n`,
      'wait-before.json': `${pretty({ events, cursor: wait.cursor, timedOut: wait.timedOut })}\n`,
    };
  }
  if (record.name === 'missing') {
    const waits = record.calls.filter((call) => call.tool === 'wait_for_event');
    const { events, timedOut, notMatching } = waits[0].result;
    return { 'wait-filtered.json': `${onOneLine({ events, timedOut, notMatching })}\n` };
  }
  return {};
}

/** The drawer's tests run with Node's own runner against one drawer: what it printed is the screen. */
function runTests(drawer) {
  const result = spawnSync(process.execPath, ['--import', './node-jsx.mjs', '--test', '--test-reporter=spec', 'drawer.spec.tsx'], {
    cwd: inRecipe('.'),
    encoding: 'utf8',
    env: { ...process.env, DRAWER: drawer },
  });
  // A failure's stack names this machine's folders and Node's internals: it is left out
  for (const line of result.stdout.trimEnd().split('\n')) if (!/^\s+at /.test(line)) console.log(line);
}

/** The click, then what the page shows: printed as the run's screen. */
function printPage(moment, page) {
  console.log(`page ${moment}: ${JSON.stringify(page.readPage())}`);
}

export async function drive(session) {
  const runName = process.argv[3];
  if (runName === 'testBefore' || runName === 'testAfter') {
    runTests(runName === 'testAfter' ? 'fixed' : 'buggy');
    return;
  }
  await fromRecipe('node-jsx.mjs');
  const { rocketStateMcp } = await import('rocket-state/adapters');

  if (runName === 'missing') {
    session.say('1. The server is running; the app has not turned a session on yet');
    await session.call('status');

    session.say('2. The app turns the session on, but names another port than the server listens on');
    rocketStateMcp.enable({ name: 'Orbit Supply', port: 1 });
    const { useCart, useUi } = await fromRecipe('stores.ts');
    useCart.getState().add('fuel-cell');
    await session.settle(1200);
    await session.call('status');

    session.say('3. The app names the right port');
    rocketStateMcp.disable();
    rocketStateMcp.enable({ name: 'Orbit Supply', port: session.port });
    await session.settle();
    const status = await session.call('status');

    session.say('4. A click changes Ui, and the agent waits for an event with a label that does not exist');
    useUi.getState().openDrawer();
    await session.settle();
    await session.call('wait_for_event', { since: status.cursor, label: 'Drawer', timeoutMs: 1500 });

    session.say('5. A click that never reaches a store: no event, and nothing was filtered out');
    const quiet = await session.call('status');
    await session.call('wait_for_event', { since: quiet.cursor, timeoutMs: 1500 });
    rocketStateMcp.disable();
    return;
  }

  // The app's own switch, as its entry file writes it: development only
  if (process.env.NODE_ENV !== 'production') {
    rocketStateMcp.enable({ name: 'Orbit Supply', port: session.port });
  }
  const { mountShop } = await fromRecipe('mount.tsx');
  const { Drawer } = await import(pathToFileURL(join(repoRoot, runs.find((run) => run.name === runName).app)).href);
  const page = await mountShop(Drawer);
  await session.settle();

  const status = await session.call('status');
  printPage('before the click', page);
  session.say('A script clicks "Add a fuel cell" in jsdom, standing in for a person or a browser tool');
  await page.click('add-to-cart');
  await session.settle();
  await session.call('wait_for_event', { since: status.cursor, detail: 'changes', settleMs: 300 });
  if (runName === 'before') await session.call('get_state', { paths: ['Ui', 'Cart.items'] });
  printPage('after the click', page);

  if (runName === 'after') {
    const second = await session.call('status');
    await page.click('close-drawer');
    await session.settle();
    await session.call('wait_for_event', { since: second.cursor, detail: 'changes', settleMs: 300 });
    printPage('after Close', page);
  }
  console.log(`drawer commits: ${JSON.stringify(page.drawerCommits)}`);
  await page.unmount();
  rocketStateMcp.disable();
}
