// "The End of Blind Debugging": a React checkout on a Zustand store, mounted in jsdom, whose
// "Place order" button places the order twice for one click (the form's submit and the button's
// click both call it). Run as it is (`before`) and with the button's handler removed (`fixed`). A
// script clicks as a browser tool would, and plays the agent's side with the calls the server
// tells an agent to make: no model takes part.
import { readFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { repoRoot } from './session.mjs';

const folder = 'recipes/blog/end-of-blind-debugging';

export const libraries = ['zustand', 'react', 'react-dom', 'jsdom'];

export const runs = [
  { name: 'before', app: `${folder}/app-before/Checkout.tsx` },
  { name: 'fixed', app: `${folder}/app-fixed/Checkout.tsx` },
];

/** A value on one line, spaced as a reader writes it: `{ "id": 1, "total": 65 }`. */
function oneLine(value) {
  if (Array.isArray(value)) return `[${value.map(oneLine).join(', ')}]`;
  if (value !== null && typeof value === 'object') {
    const fields = Object.entries(value).map(([key, field]) => `${JSON.stringify(key)}: ${oneLine(field)}`);
    return fields.length === 0 ? '{}' : `{ ${fields.join(', ')} }`;
  }
  return JSON.stringify(value);
}

/** JSON as the article prints it: a value that fits the width on one line, a longer one opened up. */
function pretty(value, indent = '', taken = 0) {
  const flat = oneLine(value);
  if (value === null || typeof value !== 'object' || indent.length + taken + flat.length <= 76) return flat;
  const inner = `${indent}  `;
  if (Array.isArray(value)) return `[\n${value.map((item) => `${inner}${pretty(item, inner)}`).join(',\n')}\n${indent}]`;
  const fields = Object.entries(value).map(([key, field]) => `${inner}${JSON.stringify(key)}: ${pretty(field, inner, key.length + 4)}`);
  return `{\n${fields.join(',\n')}\n${indent}}`;
}

/** What `grep -n placeOrder Checkout.tsx` prints on the page's file as a reader saves it. */
function grepOfCheckout() {
  const source = readFileSync(join(repoRoot, folder, 'app-before/Checkout.tsx'), 'utf8');
  const lines = source.split('\n').filter((line) => !/\/\/ #(end)?region/.test(line));
  const found = lines.flatMap((line, index) => (line.includes('placeOrder') ? [`${index + 1}:${line}`] : []));
  return ['$ grep -n placeOrder Checkout.tsx', ...found].join('\n');
}

/** What the article quotes from a run, beside the whole record. */
export function snippets(record) {
  const waited = record.calls.find((call) => call.tool === 'wait_for_event');
  const quoted = { [`events-${record.name}.json`]: `${pretty({ events: waited.result.events })}\n` };
  if (record.name !== 'before') return quoted;
  return { ...quoted, 'grep-checkout.txt': `${grepOfCheckout()}\n` };
}

/**
 * Lets Node load the recipe's `.tsx` files as a bundler does: each is turned into JavaScript by
 * the esbuild that tsup brings, with React's automatic JSX. The `.ts` files Node loads itself.
 */
function loadTsx() {
  const tsupRequire = createRequire(createRequire(join(repoRoot, 'package.json')).resolve('tsup/package.json'));
  const esbuild = tsupRequire('esbuild');
  registerHooks({
    load(url, context, nextLoad) {
      if (!url.endsWith('.tsx')) return nextLoad(url, context);
      const source = readFileSync(fileURLToPath(url), 'utf8');
      const { code } = esbuild.transformSync(source, { loader: 'tsx', format: 'esm', jsx: 'automatic' });
      return { format: 'module', source: code, shortCircuit: true };
    },
  });
}

export async function drive(session) {
  // The page first (React reads it as it loads), then the libraries, before the hook is in place,
  // so Node's own loading of their CommonJS files is left as it is
  await import(pathToFileURL(join(repoRoot, folder, 'dom.ts')).href);
  const [{ act }, { createRoot }] = await Promise.all([import('react'), import('react-dom/client'), import('react/jsx-runtime')]);
  loadTsx();
  const run = runs.find((candidate) => candidate.name === process.argv[3]);
  const { Checkout } = await import(pathToFileURL(join(repoRoot, run.app)).href);
  const { createElement } = await import('react');

  const read = (name) => document.querySelector(`[data-shop="${name}"]`).textContent;
  const root = createRoot(document.getElementById('root'));
  await act(async () => root.render(createElement(Checkout)));
  await session.settle(400);

  session.say('PROMPT: A customer reports being charged twice after one click on "Place order". Is the page at fault?');
  const status = await session.call('status');
  console.log(`screen: ${read('status')}`);

  session.say('BROWSER (stand-in: a script over jsdom): click "Place order" once');
  await act(async () => document.querySelector('[data-shop="place"]').click());
  await session.settle(300);
  console.log(`screen: ${read('status')}`);
  console.log(`screen: ${document.querySelectorAll('[data-shop="status"]').length} confirmation element(s) on the page`);

  await session.call('wait_for_event', { since: status.cursor, detail: 'changes', settleMs: 300 });
  await session.call('get_state', { path: 'Orders' });
}
