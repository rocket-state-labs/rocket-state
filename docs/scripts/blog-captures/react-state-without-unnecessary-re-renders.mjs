// "React State Management Without Unnecessary Re-Renders": one todo tree written eight ways,
// the same six steps on each, and how many components ran after each (`all`); the same with the
// shell's children in React.memo (`memoChildren`) and with nine separate writes in place of one
// batch (`oneByOne`); and how often a reaction outside React runs for nine writes (`batching`).
// Nothing here talks to the MCP server: the apps print what they counted.
//
// The apps are TypeScript and JSX, as a React app is written. Node runs the files of this
// article's folder through TypeScript's own transpiler (hooks below), so the capture runs the very
// files `pnpm recipes:check` type-checks and tests.
import { createRequire, register } from 'node:module';
import { pathToFileURL } from 'node:url';

const folder = 'recipes/blog/react-state-without-unnecessary-re-renders';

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
  { name: 'all', app: `${folder}/run-all.tsx` },
  { name: 'memoChildren', app: `${folder}/run-memo-children.tsx` },
  { name: 'oneByOne', app: `${folder}/run-one-by-one.tsx` },
  { name: 'batching', app: `${folder}/batching.mjs` },
];

/** What the article quotes from a run, beside the whole record: the batching run's four lines. */
export function snippets(record) {
  return record.name === 'batching' ? { 'batching.txt': `${record.screen.join('\n')}\n` } : {};
}

export async function drive(session, startApp) {
  // The apps count and print as they run: no call is made
  await startApp();
}
