// "Rocket State vs. Redux Toolkit": the same cart as a Redux Toolkit store with the reporter
// (`redux`), as the slice's reducer in a reducer pod (`pod`), as a plain pod written by calls
// (`plain`), and a Redux account beside the cart pod in one session (`both`); what runs on one
// dispatch with twenty other components (`counts`); and where the stored benchmark ran
// (`setting`). The agent's side is played by a script with the calls the server tells an agent to
// make: no model takes part.
//
// The apps are TypeScript, as a Redux Toolkit app is written. Node runs the files of this
// article's folder through TypeScript's own transpiler (hooks below), so the capture runs the very
// files `pnpm recipes:check` type-checks and tests.
import { readFileSync } from 'node:fs';
import { createRequire, register } from 'node:module';
import { pathToFileURL } from 'node:url';

const folder = 'recipes/blog/rocket-state-vs-redux-toolkit';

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

export const libraries = ['@reduxjs/toolkit', 'redux', 'react-redux', 'react', 'react-dom', 'jsdom', 'typescript'];

export const runs = [
  { name: 'redux', app: `${folder}/redux-cart.ts` },
  { name: 'pod', app: `${folder}/pod-cart.ts` },
  { name: 'plain', app: `${folder}/plain-cart.ts` },
  { name: 'both', app: `${folder}/both-in-one-session.ts` },
  { name: 'counts', app: `${folder}/counts.tsx` },
  { name: 'setting', app: `${folder}/benchmark-setting.mjs` },
];

/** A value on one line, with a space after each colon and comma, as the article prints it. */
function compact(value) {
  return JSON.stringify(value).replace(/":/g, '": ').replace(/,"/g, ', "').replace(/\{"/g, '{ "').replace(/\}/g, ' }').replace(/\{ +\}/g, '{}');
}

/**
 * One event on a few short lines, so a page's column holds it: its id and time, then each field
 * in the order the server gave it, a list of several changes one change a line.
 */
function eventLines(event) {
  const { id, msSinceSessionStart, ...fields } = event;
  const lines = [`    { ${compact({ id, msSinceSessionStart }).slice(2, -2)}`];
  for (const [key, value] of Object.entries(fields)) {
    const isLong = Array.isArray(value) && value.length > 1 && typeof value[0] === 'object';
    const shown = isLong ? `[\n${value.map((each) => `        ${compact(each)}`).join(',\n')}\n      ]` : compact(value);
    lines.push(`      ${JSON.stringify(key)}: ${shown}`);
  }
  return `${lines.join(',\n')} }`;
}

/** A `wait_for_event` answer's events, each on a few short lines. */
function eventsOf(record) {
  const { events } = record.calls.find((call) => call.tool === 'wait_for_event').result;
  return `{\n  "events": [\n${events.map(eventLines).join(',\n')}\n  ]\n}\n`;
}

/**
 * The statement of one of the article's files that holds a piece of code, as the file has it,
 * joined onto one line where the formatter broke it, without `export`.
 */
function lineOf(file, piece) {
  const lines = readFileSync(new URL(`../../../${folder}/${file}`, import.meta.url), 'utf8').split('\n');
  let index = lines.findIndex((line) => line.includes(piece));
  if (index < 0) throw new Error(`${file} has no line with ${piece}`);
  let text = lines[index].trim();
  const isOpen = () => (text.match(/\(/g) ?? []).length > (text.match(/\)/g) ?? []).length;
  while (isOpen() && index < lines.length - 1) {
    index += 1;
    text = `${text} ${lines[index].trim()}`;
  }
  return { file, text: text.replace(/^export /, '').replace(/\{ /g, '{ ').replace(/,\s*([}\])])/g, ' $1') };
}

/**
 * The lines the drawing "The same cart in two files" shows, read from the files the capture ran,
 * each with the pair it belongs to (0: the reducer, 1: the count, 2: the dispatch).
 */
function codeLines() {
  return {
    toolkit: [
      lineOf('cartSlice.ts', 'added(state, action'),
      { ...lineOf('reduxStore.ts', 'reducer: { cart: cartSlice.reducer }'), pair: 0 },
      { ...lineOf('reduxStore.ts', 'const selectItemCount'), pair: 1 },
      { ...lineOf('redux-cart.ts', 'store.dispatch(added(item))'), pair: 2 },
    ],
    pods: [
      { ...lineOf('cartPod.ts', 'reducerPod(cartSlice.reducer'), pair: 0 },
      { ...lineOf('cartPod.ts', 'const itemCount$'), pair: 1 },
      { ...lineOf('cartPod.ts', 'cart$.dispatch(() => added(item)'), pair: 2 },
    ],
    fieldCount: Number(/const FIELD_COUNT = (\d+);/.exec(readFileSync(new URL(`../../../${folder}/counts.tsx`, import.meta.url), 'utf8'))?.[1]),
  };
}

/** What the article quotes from a run, beside the whole record. */
export function snippets(record) {
  if (['redux', 'pod', 'both', 'plain'].includes(record.name)) return { [`events-${record.name}.json`]: eventsOf(record) };
  if (record.name === 'counts') return { 'counts.txt': `${record.screen.join('\n')}\n`, 'code-lines.json': `${JSON.stringify(codeLines(), null, 2)}\n` };
  return { [`${record.name}.txt`]: `${record.screen.join('\n')}\n` };
}

export async function drive(session, startApp) {
  const app = await startApp();
  if (app.addItem === undefined) return; // the counts and the setting print themselves
  await session.settle(600);
  // The first report of a label is the whole label, so one click warms the session up
  app.addItem({ id: 'fuel-cell', price: 40 });
  await session.settle(600);
  const status = await session.call('status');
  if (app.signInAndAdd !== undefined) {
    session.say('One click: the user signs in (Redux) and adds an antenna (pod)');
    app.signInAndAdd('ada', { id: 'antenna', price: 15 });
    await session.call('wait_for_event', { since: status.cursor, settleMs: 100 });
    return;
  }
  session.say('The Add button adds { id: "antenna", price: 15 }');
  app.addItem({ id: 'antenna', price: 15 });
  await session.call('wait_for_event', { since: status.cursor, detail: 'changes', settleMs: 100 });
}
