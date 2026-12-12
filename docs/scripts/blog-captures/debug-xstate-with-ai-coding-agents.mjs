// "How to Debug XState State Machines With AI Coding Agents": a checkout machine (XState 5) and
// the same checkout as an XState Store store in one app and one session (`both`); the app again
// with the fixed machine (`fixed`); and the transition tests, run with Node's test runner on the
// original and the fixed machine and store (`tests`). The sends stand in for the shopper and the
// payment provider; the agent's side is played by the calls the server tells an agent to make:
// no model takes part.
import { spawnSync } from 'node:child_process';
import { createRequire, register } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { repoRoot } from './session.mjs';

const folder = 'recipes/blog/debug-xstate-with-ai-coding-agents';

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

// The tests run in processes of their own: the same hooks are registered there before they load
const registerInTests = `data:text/javascript,${encodeURIComponent(`import { register } from 'node:module'; register(${JSON.stringify(hooksUrl)});`)}`;

export const libraries = ['xstate', '@xstate/store'];

export const runs = [
  { name: 'both', app: `${folder}/app.ts` },
  { name: 'fixed', app: `${folder}/app-fixed.ts` },
  { name: 'tests', app: `${folder}/checkout.spec.ts` },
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

/** What the article quotes from the run of both: the payment event, and the machine as it is after it. */
export function snippets(record) {
  if (record.name !== 'both') return {};
  const events = record.calls.find((call) => call.tool === 'wait_for_event').result.events;
  const payment = events.find((event) => event.type === 'xstate/Checkout' && event.action?.type === 'PAYMENT_SUCCEEDED');
  const machine = record.calls.find((call) => call.tool === 'get_state').result.values.Checkout;
  const { value, status, handles, context } = machine;
  return {
    'payment-event.json': `${JSON.stringify(payment, null, 2).replace(/"action": \{[\s\S]*?\n {2}\}/, `"action": ${compact(payment.action)}`)}\n`,
    'machine-state.json': [
      `{ "value": ${compact(value)}, "status": ${compact(status)},`,
      `  "handles": ${compact(handles)},`,
      `  "context": ${compact(context)} }`,
      '',
    ].join('\n'),
  };
}

/** Runs a test file with Node's test runner, and prints what it printed under a heading. */
function runTests(heading, file, environment) {
  const result = spawnSync(process.execPath, ['--import', registerInTests, '--test', '--test-reporter=spec', file], {
    cwd: join(repoRoot, folder),
    encoding: 'utf8',
    env: { ...process.env, ...environment },
  });
  console.log(`== ${heading}`);
  for (const line of `${result.stdout}${result.stderr}`.split('\n')) console.log(line);
}

export async function drive(session, startApp) {
  // The run's name, as `run.mjs` was started with it
  const runName = process.argv[3];

  if (runName === 'tests') {
    session.say('The transition tests, on the original and the fixed machine and store');
    runTests('machine, original', 'checkout.spec.ts', {});
    runTests('machine, fixed', 'checkout.spec.ts', { MACHINE: './checkout-machine-fixed.ts' });
    runTests('store, original', 'checkout-store.spec.ts', {});
    runTests('store, fixed', 'checkout-store.spec.ts', { STORE: './checkout-store-fixed.ts' });
    return;
  }

  const { checkout, checkoutStore } = await startApp();
  await session.settle(600);
  const status = await session.call('status');

  session.say('The shopper adds a fuel cell ($40) and checks out');
  checkout.send({ type: 'ADD', item: 'fuel-cell', price: 40 });
  checkout.send({ type: 'CHECKOUT' });
  checkoutStore?.trigger.add({ item: 'fuel-cell', price: 40 });
  checkoutStore?.trigger.checkout();
  await session.settle(400);

  session.say('The provider reports a payment of 4000 cents');
  checkout.send({ type: 'PAYMENT_SUCCEEDED', amountPaid: 4000, paymentId: 'pay_demo_1' });
  checkoutStore?.trigger.paymentSucceeded({ amountPaid: 4000 });
  await session.settle(300);

  if (runName === 'both') {
    session.say('Then a payment whose event type is misspelled');
    checkout.send({ type: 'PAYMENT_SUCCESS', amountPaid: 4000, paymentId: 'pay_demo_2' });
    checkoutStore.send({ type: 'paymentSucceded', amountPaid: 4000 });
    await session.settle(300);
  }

  await session.call('wait_for_event', { since: status.cursor, detail: 'changes', settleMs: 500 });
  await session.call('get_state', { paths: runName === 'both' ? ['Checkout', 'Checkout store'] : ['Checkout'] });
}
