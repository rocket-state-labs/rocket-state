// "How to Give AI Coding Agents Application Context Without Stuffing Their Context Windows": one
// question about one click, asked of the server in every way from wide to narrow (`measure`); the
// same shop left running for eight seconds after the click, with a noisy store reported (`noisy`)
// and left out in the app (`except`); and a store made to be cut, whose replies show where the
// server cuts (`limits`). A script plays the agent's side: no model takes part. The size of a
// reply is the length of the text the server sends, which the article's story works out from the
// result exactly as the server writes it.
//
// The shop is TypeScript, as an app's store is written. Node runs the `.ts` files of this
// article's folder through TypeScript's own transpiler (hooks below), so the capture runs the very
// file `pnpm recipes:check` type-checks and tests.
import { createRequire, register } from 'node:module';
import { pathToFileURL } from 'node:url';

const folder = 'recipes/blog/application-context-without-stuffing-the-context-window';

// The hooks run off the main thread (`register`): they read a `.ts` file of this folder and hand
// Node what TypeScript's transpiler makes of it. Nothing else is touched.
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

export const libraries = ['zustand'];

export const runs = [
  { name: 'measure', app: `${folder}/shop.ts` },
  { name: 'noisy', app: `${folder}/shop.ts` },
  { name: 'except', app: `${folder}/shop.ts`, options: { except: ['Clock'] } },
  { name: 'limits', app: `${folder}/limits-probe.mjs` },
];

/** How long the shop runs after the click in the two buffer runs. */
const RUN_AFTER_CLICK_MS = 8000;

const resultOf = (record, tool, matches = () => true) =>
  record.calls.find((call) => call.tool === tool && matches(call.args)).result;
const asJson = (value) => `${JSON.stringify(value, null, 2)}\n`;

/** What the article quotes from a run. */
export function snippets(record) {
  if (record.name === 'measure') {
    const shallow = resultOf(record, 'get_state', (args) => args.maxChars === 2000);
    return {
      'state-depth1.json': asJson(resultOf(record, 'get_state', (args) => args.depth === 1)),
      'state-paths.json': asJson(resultOf(record, 'get_state', (args) => Array.isArray(args.paths))),
      'event-filtered.json': asJson(resultOf(record, 'wait_for_event', (args) => args.label === 'Shop')),
      'shallower.json': asJson({ depthUsed: shallow.depthUsed, shallower: shallow.shallower }),
    };
  }
  if (record.name === 'noisy') return { 'noisy-shop-events.json': asJson(resultOf(record, 'list_events')) };
  return {};
}

async function measure(session, app) {
  await session.settle(800);
  session.say('The agent asks what the app reports, and keeps the cursor');
  const { cursor } = await session.call('status');
  await session.settle(700);
  session.say('The user clicks "Add" on sku-0007');
  app.shop.getState().add('sku-0007');
  await session.settle(700);
  // Not a server call: the whole state, written as the server writes its replies, for scale
  console.log(`whole state as JSON: ${JSON.stringify(app.data(), null, 1).length} characters`);

  session.say('State: from the whole thing to the exact paths');
  await session.call('get_state', {});
  await session.call('get_state', { path: 'Shop' });
  await session.call('get_state', { path: 'Shop', depth: 1 });
  await session.call('get_state', { path: 'Shop', maxChars: 2000 });
  await session.call('get_state', { path: 'Shop.cart' });
  await session.call('get_state', { paths: ['Shop.cart.items', 'Shop.cart.total'] });
  await session.call('find_in_state', { text: 'sku-0007', in: 'values', maxResults: 5 });
  await session.call('find_in_state', { text: 'sku-0007', path: 'Shop.cart' });

  session.say('Events: from everything to the one that matters');
  await session.call('wait_for_event', { since: cursor, detail: 'changes' });
  await session.call('wait_for_event', { since: cursor, detail: 'changes', except: { label: 'Clock' } });
  await session.call('wait_for_event', { since: cursor, detail: 'changes', label: 'Shop' });
  await session.call('wait_for_event', { since: cursor, detail: 'changes', path: 'Shop.cart' });
  await session.call('wait_for_event', { since: cursor, path: 'Shop.cart' });
  const one = await session.call('list_events', { since: cursor, label: 'Shop', detail: 'changes' });
  await session.call('get_event', { id: one.events[0].id, include: 'value' });
}

async function buffer(session, app) {
  await session.settle(500);
  session.say('The agent notes the cursor, the user clicks once, then the app runs on');
  const { cursor } = await session.call('status');
  app.shop.getState().add('sku-0007');
  await session.settle(RUN_AFTER_CLICK_MS);
  console.log(`ran ${RUN_AFTER_CLICK_MS} ms after the click`);
  await session.call('status');
  await session.call('list_events', { since: cursor, label: 'Shop', detail: 'changes' });
}

async function limits(session) {
  await session.settle(600);
  session.say('A store made to be cut: where does each cut fall, and what may a call ask for?');
  await session.call('get_state', { path: 'Probe' });
  await session.call('get_state', { path: 'Probe', maxChars: 1 });
  await session.call('get_state', { paths: Array.from({ length: 21 }, (_, index) => `Probe.many[${index}]`) });
}

export async function drive(session, startApp) {
  // `run.mjs` is started as `run.mjs <slug> <run> <output file>`: the run says what to play
  const run = runs.find((candidate) => candidate.name === process.argv[3]);
  const module = await startApp();
  if (run.name === 'limits') return limits(session);
  const app = module.startShop({ ...run.options });
  try {
    if (run.name === 'measure') await measure(session, app);
    else await buffer(session, app);
  } finally {
    app.stop();
  }
}
