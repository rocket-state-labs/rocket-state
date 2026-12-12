// "Rocket State vs. Zustand": the same cart in Zustand and in pods with the renders counted
// (`counts`), a selector that returns a new object (`pitfall`), the bridge between a store and a
// pod (`bridge`), and one coupon applied to a Zustand cart and a pod cart in one session
// (`coupon`). The agent's side is played by a script with the calls the server tells an agent to
// make: no model takes part.
//
// The apps are TypeScript and JSX, as a React app is written. Node runs the files of this
// article's folder through TypeScript's own transpiler (hooks below), so the capture runs the very
// files `pnpm recipes:check` type-checks and tests.
import { createRequire, register } from 'node:module';
import { pathToFileURL } from 'node:url';

const folder = 'recipes/blog/rocket-state-vs-zustand';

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
  { name: 'counts', app: `${folder}/render-counts.tsx` },
  { name: 'pitfall', app: `${folder}/selector-pitfall.tsx` },
  { name: 'bridge', app: `${folder}/bridge.tsx` },
  { name: 'coupon', app: `${folder}/coupon-both-routes.tsx` },
];

/** A value on one line, with a space after each colon and comma, as the article prints it. */
function compact(value) {
  return JSON.stringify(value)
    .replace(/":/g, '": ')
    .replace(/,"/g, ', "')
    .replace(/\{"/g, '{ "')
    .replace(/\}/g, ' }')
    .replace(/\{ +\}/g, '{}');
}

/** An event, trimmed to what the article reads: its type, who made it, what woke it, what it changed. */
function trimmed(event) {
  const { type, origin, action, triggeredBy, changes } = event;
  const head = compact({ type, origin, action }).slice(0, -2);
  const lines = [head];
  if (triggeredBy !== undefined) lines.push(`  "triggeredBy": ${compact(triggeredBy)}`);
  if (changes !== undefined) lines.push(`  "changes": ${compact(changes)}`);
  return `${lines.join(',\n')} }`;
}

/** What the article quotes from a run, beside the whole record. */
export function snippets(record) {
  if (record.name !== 'coupon') return { [`${record.name}.txt`]: `${record.screen.join('\n')}\n` };
  const { events } = record.calls.find((call) => call.tool === 'wait_for_event').result;
  const isStore = (event) => event.type.startsWith('zustand/');
  return {
    'coupon-zustand.json': `${events.filter(isStore).map(trimmed).join('\n')}\n`,
    'coupon-pods.json': `${events.filter((event) => !isStore(event)).map(trimmed).join('\n')}\n`,
  };
}

export async function drive(session, startApp) {
  const app = await startApp();
  if (app.applyCoupon === undefined) return; // the counts print themselves: no call is made
  await session.settle(600);
  const status = await session.call('status');
  session.say('One click applies the coupon ORBIT10 to both carts');
  await app.applyCoupon('ORBIT10');
  await session.call('wait_for_event', { since: status.cursor, detail: 'changes', settleMs: 300 });
}
