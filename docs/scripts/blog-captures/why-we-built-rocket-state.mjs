// "State Management in the AI Era: Why We Built Rocket State": a cart whose free shipping does
// not apply at exactly $50, run with the bug (`buggy`) and with the fix (`fixed`); the render
// counts of three components that read one field each (`counts`); the same cart in Zustand
// (`zustand`); and a Zustand store beside a pod in one session (`twoKinds`). The agent's side is
// played by a script with the calls the server tells an agent to make: no model takes part.
//
// The cart's page is TypeScript and JSX, as a React app is written. Node runs the files of this
// article's folder through TypeScript's own transpiler (hooks below), so the capture runs the very
// files `pnpm recipes:check` type-checks and tests.
import { createRequire, register } from 'node:module';
import { pathToFileURL } from 'node:url';

const folder = 'recipes/blog/why-we-built-rocket-state';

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

export const libraries = ['react', 'react-dom', 'zustand', 'jsdom'];

export const runs = [
  { name: 'buggy', app: `${folder}/shop-buggy.tsx` },
  { name: 'fixed', app: `${folder}/shop-fixed.tsx` },
  { name: 'counts', app: `${folder}/narrow-subscription.tsx` },
  { name: 'zustand', app: `${folder}/same-cart-in-zustand.mjs` },
  { name: 'twoKinds', app: `${folder}/one-session-two-kinds.mjs` },
];

/** A value on one line, with a space after each colon and comma, as the article prints it. */
function compact(value) {
  return JSON.stringify(value).replace(/":/g, '": ').replace(/,"/g, ', "').replace(/\{"/g, '{ "').replace(/\}/g, ' }').replace(/\{ +\}/g, '{}');
}

/**
 * One event on a few short lines, so a page's column holds it: its id and time, its type and who
 * made it, what woke it, and what it changed.
 */
function eventLines(event) {
  const { id, msSinceSessionStart, triggeredBy, changes, ...kind } = event;
  const lines = [`    { ${compact({ id, msSinceSessionStart }).slice(2, -2)}`, `      ${compact(kind).slice(2, -2)}`];
  if (triggeredBy !== undefined) lines.push(`      "triggeredBy": ${compact(triggeredBy)}`);
  if (changes !== undefined) lines.push(`      "changes": ${compact(changes)}`);
  return lines.join(',\n') + ' }';
}

/** One event of a list quoted without the answer around it. */
function listed(event) {
  return eventLines(event).replace(/^ {4}/gm, '');
}

/** A `wait_for_event` answer, reformatted onto fewer lines and nothing else changed. */
function answerOf(result) {
  const events = result.events.map(eventLines).join(',\n');
  return `{\n  "events": [\n${events}\n  ],\n  "cursor": ${JSON.stringify(result.cursor)},\n  "timedOut": ${result.timedOut}\n}\n`;
}

/** What the article quotes from a run, beside the whole record. */
export function snippets(record) {
  const waited = record.calls.find((call) => call.tool === 'wait_for_event');
  if (record.name === 'counts') return { 'counts.txt': `${record.screen.join('\n')}\n` };
  if (record.name === 'buggy') {
    return {
      'events-buggy.json': answerOf(waited.result),
      'screen-buggy.txt': `${record.screen[record.screen.length - 1]}\n`,
    };
  }
  if (record.name === 'fixed') {
    // The two events the fix adds to the end of the list: the satellite, and the write it made
    return { 'events-fixed-last-two.json': `${waited.result.events.slice(-2).map(listed).join('\n')}\n` };
  }
  return { [`events-${record.name}.json`]: `${waited.result.events.map(listed).join('\n')}\n` };
}

export async function drive(session, startApp) {
  const app = await startApp();
  await session.settle(600);
  if (app.shop !== undefined) {
    session.say('Our script clicks "Add fuel cell" first: the first report of a pod is the whole pod');
    await app.shop.click('#add-fuel');
    await session.settle(600);
    const status = await session.call('status');
    session.say('Our script clicks "Add antenna"');
    await app.shop.click('#add-antenna');
    await session.call('wait_for_event', { since: status.cursor, detail: 'changes', settleMs: 200 });
    await session.call('get_state', { paths: ['Total', 'Shipping'] });
    return;
  }
  if (app.addToCart !== undefined) {
    app.addToCart({ id: 'fuel-cell', price: 30 });
    await session.settle(600);
    const status = await session.call('status');
    session.say('Our script adds the antenna');
    app.addToCart({ id: 'antenna', price: 20 });
    await session.call('wait_for_event', { since: status.cursor, detail: 'changes', settleMs: 200 });
  }
  // The render counts make no call: the app printed them as it ran
}
