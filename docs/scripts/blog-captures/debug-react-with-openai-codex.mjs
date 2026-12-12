// "How to Debug React Applications With OpenAI Codex": a product list whose "In stock only" write
// drops the chosen category, rendered by React in jsdom with the store before the fix
// (`investigation`) and after it (`fixed`); the filters' tests against each store; TypeScript in
// strict mode on the store with the bug; and Codex CLI's own `codex mcp add` and `codex mcp get`,
// run against a scratch CODEX_HOME so no one's configuration is read or written (Codex CLI must be
// installed for that run). No Codex session was run: the server's calls are a script's, the ones
// the article asks Codex to make, and the clicks are a script's in jsdom. No model takes part.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { repoRoot } from './session.mjs';

const folder = 'recipes/blog/debug-react-with-openai-codex';
const inRecipe = (path) => join(repoRoot, folder, path);
const fromRecipe = (path) => import(pathToFileURL(inRecipe(path)).href);

export const libraries = ['zustand', 'react', 'react-dom', 'jsdom', 'typescript'];

export const runs = [
  { name: 'investigation', app: `${folder}/catalog.buggy.ts` },
  { name: 'fixed', app: `${folder}/catalog.ts` },
  { name: 'testBefore', app: `${folder}/catalog.spec.tsx` },
  { name: 'testAfter', app: `${folder}/catalog.spec.tsx` },
  { name: 'tsc', app: `${folder}/catalog.buggy.ts` },
  { name: 'codex', app: `${folder}/catalog.ts` },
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

/** An answer of wait_for_event as the article quotes it: each event without its time. */
function quotedWait(result) {
  const events = result.events.map(({ id, type, action, changes }) => ({ id, type, action, changes }));
  return `${pretty({ events, cursor: result.cursor, timedOut: result.timedOut })}\n`;
}

/** What the article quotes from a run, beside the whole record. */
export function snippets(record) {
  const resultsOf = (tool) => record.calls.filter((call) => call.tool === tool).map((call) => call.result);
  if (record.name === 'investigation') {
    const [status] = resultsOf('status');
    const [category, tick] = resultsOf('wait_for_event');
    const [filters] = resultsOf('get_state');
    const labels = status.labels.map(({ label, source, events }) => ({ label, source, events }));
    const quotedStatus = { running: status.running, connected: status.connected, app: status.app, cursor: status.cursor, errorEvents: status.errorEvents, labels };
    return {
      'status.json': `${pretty(quotedStatus)}\n`,
      'wait-category.json': quotedWait(category),
      'wait-tick.json': quotedWait(tick),
      'filters-before.json': `${onOneLine({ path: filters.path, state: filters.state })}\n`,
    };
  }
  if (record.name === 'fixed') {
    const [filters] = resultsOf('get_state');
    return { 'filters-after.json': `${onOneLine({ path: filters.path, state: filters.state })}\n` };
  }
  if (record.name === 'testAfter') {
    // The tests and the runner's counts, as it printed them, each test's time left out
    const lines = record.screen.filter((line) => /^ {2}✔ |^ℹ (tests|pass|fail) /.test(line));
    return { 'test-after.txt': `${lines.map((line) => line.trim().replace(/ \([\d.]+ms\)$/, '')).join('\n')}\n` };
  }
  if (record.name === 'codex') {
    const added = record.screen.slice(record.screen.indexOf('# codex mcp add') + 1, record.screen.indexOf('# config.toml'));
    const config = record.screen.slice(record.screen.indexOf('# config.toml') + 1, record.screen.indexOf('# codex mcp get'));
    return { 'codex-add.txt': `${added.join('\n')}\n`, 'codex-config.toml': `${config.join('\n')}\n` };
  }
  return {};
}

/** A command run as a reader runs it: what it printed is the screen, line by line, a failure's stack left out. */
function print(output) {
  for (const line of output.trimEnd().split('\n')) if (!/^\s+at \S/.test(line)) console.log(line);
}

function runTests(catalog) {
  const result = spawnSync(process.execPath, ['--import', './node-jsx.mjs', '--test', '--test-reporter=spec', 'catalog.spec.tsx'], {
    cwd: inRecipe('.'),
    encoding: 'utf8',
    env: { ...process.env, CATALOG: catalog },
  });
  print(result.stdout);
}

/** TypeScript in strict mode on the store with the bug: its version, what it printed, its exit code. */
function runTypeScript() {
  const tsc = join(repoRoot, 'node_modules/typescript/bin/tsc');
  const version = spawnSync(process.execPath, [tsc, '--version'], { encoding: 'utf8' });
  const result = spawnSync(
    process.execPath,
    [tsc, '--ignoreConfig', '--noEmit', '--strict', '--target', 'ES2022', '--module', 'nodenext', '--moduleResolution', 'nodenext', '--allowImportingTsExtensions', '--skipLibCheck', 'catalog.buggy.ts'],
    { cwd: inRecipe('.'), encoding: 'utf8' },
  );
  console.log(`# ${version.stdout.trim()}`);
  print(result.stdout);
  console.log(`exit ${result.status}`);
}

/** Codex CLI's own commands, against a scratch CODEX_HOME that is removed afterwards. */
function runCodex() {
  const home = mkdtempSync(join(tmpdir(), 'codex-home-'));
  const codex = (...args) => {
    const result = spawnSync('codex', args, { encoding: 'utf8', env: { ...process.env, CODEX_HOME: home } });
    if (result.error !== undefined) throw new Error(`Codex CLI is needed for this run: ${result.error.message}`);
    return `${result.stdout}${result.stderr}`.trim();
  };
  try {
    console.log(`# ${codex('--version')}`);
    console.log('# codex mcp add');
    print(codex('mcp', 'add', 'rocket-state', '--', 'npx', 'rocket-state', 'mcp'));
    console.log('# config.toml');
    print(readFileSync(join(home, 'config.toml'), 'utf8'));
    console.log('# codex mcp get');
    print(codex('mcp', 'get', 'rocket-state'));
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

export async function drive(session) {
  const runName = process.argv[3];
  if (runName === 'testBefore' || runName === 'testAfter') return runTests(runName === 'testBefore' ? 'buggy' : 'fixed');
  if (runName === 'tsc') return runTypeScript();
  if (runName === 'codex') return runCodex();

  // The page before React loads, and Node taught to load the app's .ts and .tsx files
  await fromRecipe('node-jsx.mjs');
  const { page, root } = await fromRecipe('dom.ts');
  const { act, createElement } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { rocketStateMcp } = await import('rocket-state/adapters');

  // The app's own switch, with the port this capture's server chose (an app uses the default)
  rocketStateMcp.enable({ name: 'Orbit Supply', port: session.port });
  const { catalog } = await import(pathToFileURL(join(repoRoot, runs.find((run) => run.name === runName).app)).href);
  const { CatalogList } = await fromRecipe('CatalogList.tsx');
  const mounted = createRoot(root);
  act(() => mounted.render(createElement(CatalogList, { store: catalog })));
  await session.settle();
  const shown = () => [...root.querySelectorAll('li')].map((item) => item.textContent);

  const first = await session.call('status');
  session.say('The user chooses the Fuel category (a script, in jsdom)');
  const category = root.querySelector('select');
  act(() => {
    category.value = 'fuel';
    category.dispatchEvent(new page.Event('change', { bubbles: true }));
  });
  console.log(`page after Fuel: ${JSON.stringify(shown())}`);
  const afterCategory = await session.call('wait_for_event', { since: first.cursor, detail: 'changes' });

  session.say('The user ticks "In stock only" (a script, in jsdom)');
  act(() => root.querySelector('input').click());
  console.log(`page after In stock only: ${JSON.stringify(shown())}`);
  await session.call('wait_for_event', { since: afterCategory.cursor, label: 'Catalog', detail: 'changes' });
  await session.call('get_state', { path: 'Catalog.filters' });

  act(() => mounted.unmount());
  rocketStateMcp.disable();
}
