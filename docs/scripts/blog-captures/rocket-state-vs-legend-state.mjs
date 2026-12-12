// "Rocket State vs. Legend-State": the same todo app on Rocket State and both lines of
// Legend-State with its renders counted (`counts`), a plain .get() in a component (`naive`), a
// write against a value already held (`snapshots`), a setting saved to storage (`persist`), a
// Legend-State observable and a pod in one session (`agent`), a synced Legend-State 3 observable
// whose save the server refuses (`synced`), and the stored benchmark's rows (`bench`). The agent's
// side is played by a script with the calls the server tells an agent to make: no model takes
// part.
//
// The apps are TypeScript and JSX, as a React app is written. Node runs the files of this
// article's folder through TypeScript's own transpiler (hooks below), so the capture runs the very
// files `pnpm recipes:check` type-checks and tests.
import { createRequire, register } from 'node:module';
import { pathToFileURL } from 'node:url';

const folder = 'recipes/blog/rocket-state-vs-legend-state';

// The hooks run off the main thread (`register`): they read a `.ts` or `.tsx` file of this folder
// and hand Node what TypeScript's transpiler makes of it. Nothing else is touched.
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
register(`data:text/javascript,${encodeURIComponent(hooks)}`);

export const libraries = ['@legendapp/state', '@legendapp/state-v3', 'react', 'react-dom', 'jsdom'];

export const runs = [
  { name: 'counts', app: `${folder}/render-counts.tsx` },
  { name: 'naive', app: `${folder}/naive-get.tsx` },
  { name: 'snapshots', app: `${folder}/snapshots.ts` },
  { name: 'persist', app: `${folder}/persist.ts` },
  { name: 'agent', app: `${folder}/agent-session.ts` },
  { name: 'synced', app: `${folder}/synced-legend3.ts` },
  { name: 'bench', app: `${folder}/bench-rows.mjs` },
];

/** A value on one line, with a space after each colon and comma, as the article prints it. */
function compact(value) {
  return JSON.stringify(value).replace(/":/g, '": ').replace(/,"/g, ', "').replace(/\{"/g, '{ "').replace(/\}/g, ' }').replace(/\{ +\}/g, '{}');
}

/** An event trimmed to what the article reads: its type, who made it, what woke it, what it changed. */
function trimmed(event, { withId = false } = {}) {
  const { id, type, origin, triggeredBy, changes } = event;
  const fields = withId ? { id, type, origin } : { type, origin };
  const lines = [`${compact(fields).slice(0, -2)}`];
  if (triggeredBy !== undefined) lines.push(`  "triggeredBy": ${compact(triggeredBy)}`);
  if (changes !== undefined) lines.push(`  "changes": ${compact(changes)}`);
  return `${lines.join(',\n')} }`;
}

const resultsOf = (record, tool) => record.calls.filter((call) => call.tool === tool).map((call) => call.result);

/** What the article quotes from a run, beside the whole record. */
export function snippets(record) {
  if (record.name === 'agent') {
    const [cart, wishlist] = resultsOf(record, 'wait_for_event');
    return {
      'agent-legend.json': `${cart.events.filter((event) => event.type.startsWith('legend/Cart')).map((event) => trimmed(event, { withId: true })).join('\n')}\n`,
      'agent-pod.json': `${wishlist.events.map((event) => trimmed(event)).join('\n')}\n`,
    };
  }
  if (record.name === 'synced') {
    const [listed] = resultsOf(record, 'list_events');
    const [waited] = resultsOf(record, 'wait_for_event');
    const loaded = listed.events.filter((event) => event.origin === 'sync');
    const refused = waited.events.filter((event) => event.type === 'legend/Todos sync' && event.changes?.some((change) => /numPendingSets|error/.test(change.path)));
    return {
      'synced-loaded.json': `${loaded.map((event) => trimmed(event)).join('\n')}\n`,
      'synced-refused.json': `${refused.map((event) => trimmed(event)).join('\n')}\n`,
    };
  }
  return { [`${record.name}.txt`]: `${record.screen.join('\n')}\n` };
}

export async function drive(session, startApp) {
  const app = await startApp();
  if (app.addToWishlist !== undefined) {
    await session.settle(600);
    // The first report of a label names the whole label, so each store is written once first
    app.addToCart('antenna');
    app.addToWishlist('antenna');
    await session.settle(600);
    const start = await session.call('status');
    session.say('The user adds a fuel cell to the cart (Legend-State)');
    app.addToCart('fuel-cell');
    await session.call('wait_for_event', { since: start.cursor, detail: 'changes', settleMs: 150 });
    const second = await session.call('status');
    session.say('The user adds a fuel cell to the wishlist (a pod, with an origin)');
    app.addToWishlist('fuel-cell');
    await session.call('wait_for_event', { since: second.cursor, detail: 'changes', settleMs: 150 });
    return;
  }
  if (app.addTodoTheServerRefuses !== undefined) {
    await session.settle(600);
    session.say('The page has loaded: the first get() of the synced observable resolved');
    await session.call('list_events', { detail: 'changes' });
    const status = await session.call('status');
    session.say('The server will refuse the next save. The user adds a todo.');
    app.addTodoTheServerRefuses('Pack the antenna');
    await session.settle(400);
    await session.call('wait_for_event', { since: status.cursor, detail: 'changes', settleMs: 300 });
    await session.call('get_state', { path: 'Todos sync' });
  }
  // The other runs print what they found: no call is made
}
