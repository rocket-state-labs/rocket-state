// "AI-Powered Debugging for TanStack Query": a shop whose stock badge stays at 12 after a
// reservation, run five ways: an invalidation with a mistyped key (`typo`), the same with
// TanStack's default staleTime and a window that regains focus (`defaultStale`), a server whose
// first read after a write answers the old count (`lagging`), a server that refuses (`soldOut`),
// and the fixed key (`fixed`). The clicks are made by this script in jsdom, in place of a browser
// tool; the agent's side is played by the calls the server tells an agent to make: no model
// takes part.
import { createRequire, register } from 'node:module';
import { pathToFileURL } from 'node:url';

const folder = 'recipes/blog/debug-tanstack-query-with-ai';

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

export const libraries = ['@tanstack/react-query', '@tanstack/query-core', 'react', 'react-dom', 'jsdom'];

export const runs = ['typo', 'defaultStale', 'lagging', 'soldOut', 'fixed'].map((name) => ({ name, app: `${folder}/page.tsx` }));

/** A value as JSON on one line, spaced the way a reader writes it. */
function compact(value) {
  if (Array.isArray(value)) return `[${value.map(compact).join(', ')}]`;
  if (value !== null && typeof value === 'object') {
    const fields = Object.entries(value).map(([key, field]) => `${JSON.stringify(key)}: ${compact(field)}`);
    return fields.length === 0 ? '{}' : `{ ${fields.join(', ')} }`;
  }
  return JSON.stringify(value);
}

/** An event as the article quotes it: a field to a line, a change to a line. */
function readable(event) {
  const lines = ['{'];
  const entries = Object.entries(event);
  entries.forEach(([key, value], index) => {
    const end = index === entries.length - 1 ? '' : ',';
    if (key !== 'changes') {
      lines.push(`  ${JSON.stringify(key)}: ${compact(value)}${end}`);
      return;
    }
    lines.push('  "changes": [');
    value.forEach((change, changeIndex) => lines.push(`    ${compact(change)}${changeIndex === value.length - 1 ? '' : ','}`));
    lines.push(`  ]${end}`);
  });
  lines.push('}');
  return lines.join('\n');
}

const STOCK = 'tanstackQuery/Queries ["stock"]';
const waitsOf = (record) => record.calls.filter((call) => call.tool === 'wait_for_event').map((call) => call.result.events);

/** What the article quotes from each run. */
export function snippets(record) {
  const [click, refocused] = waitsOf(record);
  const stockEvents = (events) => events.filter((event) => event.type === STOCK);
  if (record.name === 'typo') {
    const state = record.calls.find((call) => call.tool === 'get_state').result.state;
    return {
      'screen-typo.txt': `${record.screen.join('\n')}\n`,
      'typo-after-pending.json': `${click.slice(2).map(readable).join('\n')}\n`,
      'typo-stock-state.json': `${JSON.stringify(state, null, 2)}\n`,
    };
  }
  if (record.name === 'defaultStale') {
    return { 'default-stale-success.json': `${readable(stockEvents(refocused).find((event) => event.action?.type === 'success'))}\n` };
  }
  if (record.name === 'fixed') {
    return { 'fixed-stock-success.json': `${readable(stockEvents(click).find((event) => event.action?.type === 'success'))}\n` };
  }
  if (record.name === 'lagging') {
    const fetched = stockEvents(click).filter((event) => ['fetch', 'success'].includes(event.action?.type));
    return { 'lagging-stock.json': `${fetched.map(readable).join('\n')}\n` };
  }
  return {};
}

const WAIT = { detail: 'changes', settleMs: 400 };

export async function drive(session, startApp) {
  // The run's name, as `run.mjs` was started with it: which of the five ways the page runs
  const runName = process.argv[3];
  const { mountPage } = await startApp();
  const page = await mountPage(runName);
  await page.pause(600);
  await session.settle(300);
  console.log(`screen before the click: ${page.screen()}`);

  const status = await session.call('status');
  session.say('The script clicks "Reserve one", as the browser tool an agent drives would');
  await page.click('reserve');
  await page.pause(900);
  await session.call('wait_for_event', { since: status.cursor, ...WAIT });
  console.log(`screen after the click: ${page.screen()}`);

  if (runName === 'defaultStale') {
    session.say('The window loses focus and regains it');
    const afterClick = await session.call('status');
    await page.refocus();
    await page.pause(500);
    await session.call('wait_for_event', { since: afterClick.cursor, ...WAIT });
    console.log(`screen after the window regained focus: ${page.screen()}`);
  }

  await session.call('get_state', { path: '["Queries [\\"stock\\"]"]' });
  await session.call('status');
  await page.close();
}
