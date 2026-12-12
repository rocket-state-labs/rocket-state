// "How to Debug Zustand State With AI and MCP": a page whose cart exists twice (`twoStores`) and
// the same page with one store (`oneStore`), mounted in jsdom under React; the test written from
// the symptom, run with Node's test runner against each (`testTwoStores`, `testOneStore`); and the
// two cases where a Zustand store reports no event or no name (`noEvent`). The clicks are made by
// this script in jsdom, in place of a browser tool; the agent's side is played by the calls the
// server tells an agent to make: no model takes part.
import { spawnSync } from 'node:child_process';
import { createRequire, register } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { repoRoot } from './session.mjs';

const folder = 'recipes/blog/debug-zustand-with-ai-and-mcp';

// The shown files are TypeScript, as the article's reader writes them. Node runs the files of this
// article's folder through TypeScript's own transpiler (hooks below), so the capture runs the very
// files `pnpm recipes:check` type-checks and tests. The hooks run off the main thread
// (`register`): they read a `.ts` or `.tsx` file of this folder and hand Node what TypeScript's
// transpiler makes of it. Nothing else is touched.
const typescript = pathToFileURL(createRequire(import.meta.url).resolve('typescript')).href;
const hooks = `
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { default: ts } = await import(${JSON.stringify(typescript)});
export async function load(url, context, nextLoad) {
  if (!url.includes(${JSON.stringify(`/${folder}/`)}) || !/\\.tsx?$/.test(url)) return nextLoad(url, context);
  const fileName = fileURLToPath(url);
  const { outputText } = ts.transpileModule(readFileSync(fileName, 'utf8'), {
    fileName,
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  return { format: 'module', source: outputText, shortCircuit: true };
}`;
const hooksUrl = `data:text/javascript,${encodeURIComponent(hooks)}`;
register(hooksUrl);

// The test runs in a process of its own: the same hooks are registered there before it loads
const registerInTest = `data:text/javascript,${encodeURIComponent(`import { register } from 'node:module'; register(${JSON.stringify(hooksUrl)});`)}`;

export const libraries = ['zustand', 'react', 'react-dom', 'jsdom'];

export const runs = [
  { name: 'twoStores', app: `${folder}/page-two-stores.ts` },
  { name: 'oneStore', app: `${folder}/page-one-store.ts` },
  { name: 'testTwoStores', app: `${folder}/drawer.spec.ts` },
  { name: 'testOneStore', app: `${folder}/drawer.spec.ts` },
  { name: 'noEvent', app: `${folder}/no-event.ts` },
];

/** A value as JSON on one line, spaced the way a reader writes it. */
function compact(value) {
  if (Array.isArray(value)) return `[${value.map(compact).join(', ')}]`;
  if (value !== null && typeof value === 'object') {
    const fields = Object.entries(value).map(([key, field]) => `${JSON.stringify(key)}: ${compact(field)}`);
    return fields.length === 0 ? '{}' : `{ ${fields.join(', ')} }`;
  }
  return JSON.stringify(value);
}

/** An event on two lines: its id, time and type, then what else it carries. */
function eventLines(event, end) {
  const { id, msSinceSessionStart, type, ...rest } = event;
  const fields = Object.entries(rest).map(([key, value]) => `${JSON.stringify(key)}: ${compact(value)}`);
  return [`  { "id": ${id}, "msSinceSessionStart": ${msSinceSessionStart}, "type": ${JSON.stringify(type)},`, ...fields.map((field, index) => `    ${field}${index === fields.length - 1 ? ` }${end}` : ','}`)];
}

const callsOf = (record, tool) => record.calls.filter((call) => call.tool === tool);

/** What the article quotes from the run with two stores. */
export function snippets(record) {
  if (record.name === 'twoStores') {
    const [status] = callsOf(record, 'status');
    const cart = status.result.labels.find((label) => label.label === 'Cart');
    const { unchangedRepeats, ...head } = cart;
    const [click, clear] = callsOf(record, 'wait_for_event');
    const events = click.result.events;
    return {
      'status-cart-label.json': `${compact(head).slice(0, -2)},\n  "unchangedRepeats": ${JSON.stringify(unchangedRepeats)} }\n`,
      'wait-click.json': [
        '{',
        ' "events": [',
        ...events.flatMap((event, index) => eventLines(event, index === events.length - 1 ? '' : ',')),
        ' ],',
        ` "cursor": ${JSON.stringify(click.result.cursor)},`,
        ` "timedOut": ${click.result.timedOut}`,
        '}',
        '',
      ].join('\n'),
      'event-clear.json': `${eventLines(clear.result.events[0], '')
        .map((line) => line.replace(/^ {2}/, ''))
        .join('\n')}\n`,
    };
  }
  if (record.name === 'testTwoStores') {
    // The failure as the runner reports it, from its summary, without the stack and the timing
    const start = record.screen.findIndex((line, index) => index > 0 && line.startsWith('✖ an item') && record.screen[index - 1].startsWith('test at'));
    const lines = record.screen.slice(start, start + 4).map((line) => line.replace(/ \(\d+(\.\d+)?ms\)$/, ''));
    return { 'test-two-stores.txt': `${lines.join('\n')}\n` };
  }
  return {};
}

/** Runs the test file with Node's test runner, and prints what it printed, line by line. */
function runTheTest(provider) {
  const result = spawnSync(process.execPath, ['--import', registerInTest, '--test', '--test-reporter=spec', join(folder, 'drawer.spec.ts')], {
    cwd: repoRoot,
    encoding: 'utf8',
    env: { ...process.env, PROVIDER: provider },
  });
  for (const line of `${result.stdout}${result.stderr}`.split('\n')) console.log(line);
}

const WAIT = { detail: 'changes', settleMs: 300 };

export async function drive(session, startApp) {
  // The run's name, as `run.mjs` was started with it
  const runName = process.argv[3];

  if (runName === 'testTwoStores' || runName === 'testOneStore') {
    session.say('The test written from the symptom, run with Node\'s test runner');
    runTheTest(runName === 'testOneStore' ? 'one-store' : 'two-stores');
    return;
  }

  if (runName === 'noEvent') {
    const app = await startApp();
    await session.settle(600);
    session.say('A write that pushes into the array in place and returns the same state object');
    const before = await session.call('status');
    app.cart.getState().pushInPlace('heat-shield');
    await session.call('wait_for_event', { since: before.cursor, timeoutMs: 1500, ...WAIT });
    await session.call('get_state', { path: 'Cart.items' });
    session.say('The next write that makes a new object');
    app.cart.getState().add('antenna');
    await session.call('wait_for_event', { since: before.cursor, ...WAIT });
    session.say('A hook store and a vanilla store handed over with reportZustandStore(), each written with a name');
    const handed = await session.call('status');
    app.hookStore.setState({ cartOpen: true }, false, 'ui/toggledCart');
    app.vanillaStore.setState({ coupon: 'ORBIT10' }, false, 'coupon/applied');
    await session.call('wait_for_event', { since: handed.cursor, ...WAIT });
    return;
  }

  // The page's console: its warnings are kept with what the screen showed
  const warn = console.warn;
  console.warn = (...parts) => console.log(`console.warn: ${parts.join(' ')}`);
  try {
    const { page, useCart } = await startApp();
    await session.settle(600);
    const status = await session.call('status');
    session.say('The script opens the cart drawer and adds a fuel cell');
    await page.click('open-cart');
    await page.click('add-fuel-cell');
    await session.call('wait_for_event', { since: status.cursor, ...WAIT });
    console.log(`screen: badge ${page.text('cart-badge')}, drawer ${page.text('cart-drawer')}`);
    await session.call('get_state', { path: 'Cart' });
    session.say('A write with no name: the script calls clear() on the store the Add button writes to');
    const beforeClear = await session.call('status');
    await page.run(() => useCart.getState().clear());
    await session.call('wait_for_event', { since: beforeClear.cursor, ...WAIT });
    await page.close();
  } finally {
    console.warn = warn;
  }
}
