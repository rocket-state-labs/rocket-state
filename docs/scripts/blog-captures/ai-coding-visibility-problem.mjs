// "The Problem With AI Coding Isn't Just Intelligence. It's Visibility.": a Redux Toolkit product
// list whose screen says "No products found" for two different reasons. The same app runs with an
// empty server answer (`empty`) and with an answer whose field is spelled `in_stock` (`renamed`);
// the one-name fix runs on the second (`fixed`); and a promotion whose write is exact but whose
// rule is a question of reasoning (`promo`). The agent's side is played by a script with the
// calls the server tells an agent to make: no model takes part.
import { createRequire, register } from 'node:module';
import { pathToFileURL } from 'node:url';

const folder = 'recipes/blog/ai-coding-visibility-problem';

// The shop app (`shop-app.ts`, `shop-app-fixed.ts`) is TypeScript, as the article shows it.
// Node runs those files through TypeScript's own transpiler (hooks below), so the capture runs the very
// files `pnpm recipes:check` type-checks and tests. The hooks run off the main thread
// (`register`): they read a `.ts` file of this article's folder and hand Node what TypeScript's
// transpiler makes of it. Nothing else is touched.
const typescript = pathToFileURL(createRequire(import.meta.url).resolve('typescript')).href;
const hooks = `
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { default: ts } = await import(${JSON.stringify(typescript)});
export async function load(url, context, nextLoad) {
  if (!url.includes(${JSON.stringify(`/${folder}/`)}) || !/\\.ts$/.test(url)) return nextLoad(url, context);
  const fileName = fileURLToPath(url);
  const { outputText } = ts.transpileModule(readFileSync(fileName, 'utf8'), {
    fileName,
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  return { format: 'module', source: outputText, shortCircuit: true };
}`;
register(`data:text/javascript,${encodeURIComponent(hooks)}`);

export const libraries = ['@reduxjs/toolkit', 'redux'];

export const runs = [
  { name: 'empty', app: `${folder}/shop-app.ts`, answer: 'empty' },
  { name: 'renamed', app: `${folder}/shop-app.ts`, answer: 'renamed' },
  { name: 'fixed', app: `${folder}/shop-app-fixed.ts`, answer: 'renamed' },
  { name: 'promo', app: `${folder}/promo-app.mjs` },
];

/** A value on one line, spaced as a reader writes it: `{ "id": "antenna", "in_stock": true }`. */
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
  if (value === null || typeof value !== 'object' || indent.length + taken + flat.length <= 72) return flat;
  const inner = `${indent}  `;
  if (Array.isArray(value)) return `[\n${value.map((item) => `${inner}${pretty(item, inner)}`).join(',\n')}\n${indent}]`;
  const fields = Object.entries(value).map(([key, field]) => `${inner}${JSON.stringify(key)}: ${pretty(field, inner, key.length + 4)}`);
  return `{\n${fields.join(',\n')}\n${indent}}`;
}

/** An event as the article shows it: the request's `meta` left out for length, nothing else changed. */
function withoutMeta(event) {
  const { meta: _meta, ...action } = event.action;
  return { ...event, action };
}

/** What the article quotes from a run, beside the whole record. */
export function snippets(record) {
  const listed = record.calls.find((call) => call.tool === 'list_events');
  if (record.name === 'promo') {
    const [event] = listed.result.events;
    const { type, action, changes } = event;
    return { 'promo.json': `${pretty({ type, action, changes })}\n` };
  }
  const fulfilled = listed.result.events.find((event) => event.action?.type === 'products/load/fulfilled');
  return {
    [`screen-${record.name}.txt`]: `${record.screen.join('\n')}\n`,
    [`fulfilled-${record.name}.json`]: `${pretty(withoutMeta(fulfilled))}\n`,
  };
}

export async function drive(session, startApp) {
  // The run's name, as `run.mjs <slug> <run> <output>` was started: it picks the server's answer
  const run = runs.find((candidate) => candidate.name === process.argv[3]);
  if (run.answer !== undefined) process.env.SERVER_ANSWER = run.answer;

  if (run.name === 'promo') {
    session.say('The app starts and the promotion is applied to a cart of 40');
    await startApp();
    await session.settle(800);
    session.say('The agent reads the promotion event');
    await session.call('list_events', { action: 'promo', detail: 'changes' });
    return;
  }

  session.say(`The app starts and asks the server for the products (server answer: ${run.answer})`);
  await startApp();
  await session.settle(1200);

  session.say('The agent asks what the app reports, then what the product requests did');
  await session.call('status');
  await session.call('list_events', { action: 'products/', detail: 'changes' });
}
