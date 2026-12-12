// "Keep Your State Library. Give Your AI Superpowers.": a small shop with a Redux Toolkit store
// and a Zustand store, run as it is today (`adapters`), then with a pod for one new feature
// (`pod`). The user's clicks are made by this script, through the functions the app exports; the
// agent's side is played by the calls the server tells an agent to make: no model takes part.
import { createRequire, register } from 'node:module';
import { pathToFileURL } from 'node:url';

const folder = 'recipes/blog/keep-your-state-library';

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

export const libraries = ['@reduxjs/toolkit', 'redux', 'zustand'];

export const runs = [
  { name: 'adapters', app: `${folder}/shop-adapters-only.ts` },
  { name: 'pod', app: `${folder}/shop-with-pod.ts` },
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

/**
 * A `wait_for_event` result with its line breaks put where a reader reads it: an event's id, time
 * and type on one line, each other field on a line of its own, each change on a line of its own.
 * Every field is as the server returned it, in its order.
 */
function readable(result) {
  const lines = ['{', '  "events": ['];
  result.events.forEach((event, eventIndex) => {
    const { id, msSinceSessionStart, type, ...rest } = event;
    const fields = Object.entries(rest);
    const eventEnd = eventIndex === result.events.length - 1 ? ' }' : ' },';
    const head = `    { "id": ${id}, "msSinceSessionStart": ${msSinceSessionStart}, "type": ${JSON.stringify(type)}`;
    if (fields.length === 0) {
      lines.push(`${head}${eventEnd}`);
      return;
    }
    lines.push(`${head},`);
    fields.forEach(([key, value], fieldIndex) => {
      const fieldEnd = fieldIndex === fields.length - 1 ? eventEnd : ',';
      if (key !== 'changes') {
        lines.push(`      ${JSON.stringify(key)}: ${compact(value)}${fieldEnd}`);
        return;
      }
      value.forEach((change, changeIndex) => {
        const opening = changeIndex === 0 ? '      "changes": [ ' : '                   ';
        const ending = changeIndex === value.length - 1 ? ` ]${fieldEnd}` : ',';
        lines.push(`${opening}${compact(change)}${ending}`);
      });
    });
  });
  lines.push('  ],', `  "cursor": ${JSON.stringify(result.cursor)},`, `  "timedOut": ${result.timedOut}`, '}');
  return `${lines.join('\n')}\n`;
}

/** What the article quotes: each click's `wait_for_event` result, whole. */
export function snippets(record) {
  const waits = record.calls.filter((call) => call.tool === 'wait_for_event');
  return Object.fromEntries(waits.map((call, index) => [`wait-${record.name}-${index + 1}.json`, readable(call.result)]));
}

const WAIT = { detail: 'changes', settleMs: 100 };

export async function drive(session, startApp) {
  session.say('The app starts and turns the session on');
  const app = await startApp();
  await session.settle(600);

  if (typeof app.clickAddToCart === 'function') {
    const before = await session.call('status');
    session.say('The user clicks "Add to cart" on the fuel cell: the click dispatches to Redux and opens the cart drawer in Zustand');
    app.clickAddToCart();
    await session.call('wait_for_event', { since: before.cursor, ...WAIT });
    await session.call('get_state');
    return;
  }

  const first = await session.call('status');
  session.say('The user clicks "Save for later" on the fuel cell');
  app.clickSaveForLater();
  await session.call('wait_for_event', { since: first.cursor, ...WAIT });
  await session.call('find_in_state', { text: 'fuel-cell' });

  const second = await session.call('status');
  session.say('The user clicks "Move to cart": one click writes to the pod, to Redux and to Zustand');
  app.clickMoveToCart();
  await session.call('wait_for_event', { since: second.cursor, ...WAIT });
  await session.call('find_in_state', { text: 'fuel-cell' });
  await session.call('get_state');
  await session.call('status');
}
