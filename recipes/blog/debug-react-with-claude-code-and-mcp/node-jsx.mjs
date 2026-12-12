// node-jsx.mjs: lets Node run this example's `.ts` and `.tsx` files as they are, the way `tsx`
// does, by compiling each one with TypeScript as it loads (types removed, JSX made calls to
// React). The capture loads it before the shop, and the regression tests run with it:
//
//   node --import ./node-jsx.mjs --test app-before/cartStore.spec.ts
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { fileURLToPath } from 'node:url';
import { isMainThread } from 'node:worker_threads';

// Node runs the hooks below on a thread of their own: this file registers itself there once
if (isMainThread) register(import.meta.url);

/** Compiles a `.ts` or `.tsx` file of ours; everything else loads as Node loads it. */
export async function load(url, context, nextLoad) {
  const isOurs = url.startsWith('file:') && !url.includes('/node_modules/') && /\.tsx?$/.test(url);
  if (!isOurs) return nextLoad(url, context);
  const { default: ts } = await import('typescript');
  const fileName = fileURLToPath(url);
  const { outputText } = ts.transpileModule(await readFile(fileName, 'utf8'), {
    fileName,
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  });
  return { format: 'module', source: outputText, shortCircuit: true };
}
