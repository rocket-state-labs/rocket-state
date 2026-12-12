// "React Context vs. External State Management": the same three values held seven ways, and how
// many components React renders for each write (`renders`, `scale`, `lines`, `try-it`, counted
// in jsdom, no server call), then a Context provider whose hooks are labelled, clicked once, and
// read by a script with the calls the server tells an agent to make (`agent`). No model takes part.
//
// The components are TypeScript and JSX, as a React app is written. Node runs the files of this
// article's folder through TypeScript's own transpiler (hooks below), so the capture runs the very
// files `pnpm recipes:check` type-checks and tests.
import { createRequire, register } from 'node:module';
import { pathToFileURL } from 'node:url';

const folder = 'recipes/blog/react-context-vs-external-state-management';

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
  { name: 'renders', app: `${folder}/renders.tsx` },
  { name: 'scale', app: `${folder}/scale.tsx` },
  { name: 'lines', app: `${folder}/lines.tsx` },
  { name: 'try-it', app: `${folder}/try-it.tsx` },
  { name: 'agent', app: `${folder}/agent-app.tsx` },
];

/** What the article quotes: the try-it output, and the event the agent's call returned. */
export function snippets(record) {
  if (record.name === 'try-it') return { 'try-it.txt': `${record.screen.join('\n')}\n` };
  if (record.name !== 'agent') return {};
  const waited = record.calls.find((call) => call.tool === 'wait_for_event');
  return { 'wait-for-event.json': `${JSON.stringify(waited.result.events[0], null, 2)}\n` };
}

export async function drive(session, startApp) {
  const app = await startApp();
  if (typeof app.clickAdd !== 'function') return;
  // Let the first reports of the labelled hooks reach the server
  await session.settle(600);
  const status = await session.call('status');
  session.say('The user clicks "Add a fuel cell" (the script clicks the button in jsdom)');
  await app.clickAdd();
  await session.settle(600);
  await session.call('wait_for_event', { since: status.cursor, detail: 'changes', timeoutMs: 1000 });
  await session.call('get_state');
}
