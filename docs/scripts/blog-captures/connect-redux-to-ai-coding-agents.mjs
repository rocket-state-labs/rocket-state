// "How to Connect Redux to Claude Code, Cursor and Other AI Coding Agents": a Redux Toolkit cart
// read the way an agent reads it (`cart`), what a sign-in and a token refresh leave in the report
// (`secrets`), the reporter before and after a middleware that refuses an action (`placement`),
// plain Redux with a thunk and with a reducer that changes its state in place (`legacy`), one
// store made twice under one label (`twoStores`), and what a production bundle of the cart holds
// (`production`). The app's actions are played by this script through what each app exports; the
// agent's side is played by the calls the server tells an agent to make: no model takes part.
import { createRequire, register } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { repoRoot } from './session.mjs';

const folder = 'recipes/blog/connect-redux-to-ai-coding-agents';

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

export const libraries = ['@reduxjs/toolkit', 'redux'];

export const runs = [
  { name: 'cart', app: `${folder}/main.ts` },
  { name: 'secrets', app: `${folder}/account-app.ts` },
  { name: 'placement', app: `${folder}/placement.ts` },
  { name: 'legacy', app: `${folder}/legacy-app.ts` },
  { name: 'twoStores', app: `${folder}/two-stores.ts` },
  { name: 'production', app: `${folder}/main.ts` },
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

const callsOf = (record, tool) => record.calls.filter((call) => call.tool === tool);

/** What the article quotes from a run. */
export function snippets(record) {
  if (record.name === 'cart') {
    const [status] = callsOf(record, 'status');
    const [waited] = callsOf(record, 'wait_for_event');
    const { connected, app, cursor, labels } = status.result;
    const trimmedStatus = {
      connected,
      app,
      cursor,
      labels: labels.map(({ label, source, events }) => ({ label, source, events })),
    };
    const events = waited.result.events.map(({ msSinceSessionStart, ...event }) => event);
    const eventLines = events.map((event, index) => {
      const { id, type, action, changes } = event;
      const end = index === events.length - 1 ? '' : ',';
      return [
        '    {',
        `      "id": ${id},`,
        `      "type": ${JSON.stringify(type)},`,
        `      "action": ${compact(action)},`,
        '      "changes": [',
        ...changes.map((change, changeIndex) => `        ${compact(change)}${changeIndex === changes.length - 1 ? '' : ','}`),
        '      ]',
        `    }${end}`,
      ].join('\n');
    });
    return {
      'status-cart.json': [
        '{',
        `  "connected": ${compact(trimmedStatus.connected)},`,
        `  "app": ${compact(trimmedStatus.app)},`,
        `  "cursor": ${compact(trimmedStatus.cursor)},`,
        `  "labels": ${compact(trimmedStatus.labels)}`,
        '}',
        '',
      ].join('\n'),
      'wait-cart.json': [
        '{',
        '  "events": [',
        ...eventLines,
        '  ],',
        `  "cursor": ${JSON.stringify(waited.result.cursor)},`,
        `  "timedOut": ${waited.result.timedOut}`,
        '}',
        '',
      ].join('\n'),
    };
  }
  if (record.name === 'secrets') {
    // The calls come in pairs of waits, once with the reporter as written, once sanitized
    const waits = callsOf(record, 'wait_for_event').map((call) => call.result.events[0]?.action);
    return {
      'action-signed-in.json': `${compact(waits[0])}\n`,
      'action-refreshed.json': `${compact(waits[1])}\n`,
    };
  }
  return {};
}

/** esbuild, as the repository's build tool installs it. */
async function loadEsbuild() {
  const rootRequire = createRequire(join(repoRoot, 'package.json'));
  const tsupRequire = createRequire(rootRequire.resolve('tsup/package.json'));
  return import(pathToFileURL(tsupRequire.resolve('esbuild')).href);
}

/**
 * Bundles the cart's entry for development and for production, with `@reduxjs/toolkit` left
 * external, and prints what each bundle holds: its size, and whether the reporter, the session's
 * switch, the package or the server's address is in it.
 */
async function bundleTheCart() {
  const { build } = await loadEsbuild();
  for (const [mode, minify] of [
    ['development', false],
    ['production', false],
    ['production', true],
  ]) {
    const result = await build({
      entryPoints: [join(repoRoot, folder, 'main.ts')],
      bundle: true,
      write: false,
      format: 'esm',
      platform: 'browser',
      external: ['@reduxjs/toolkit'],
      define: { 'process.env.NODE_ENV': JSON.stringify(mode) },
      minify,
      logLevel: 'error',
    });
    const code = result.outputFiles[0].text;
    console.log(
      JSON.stringify({
        mode,
        minify,
        bytes: Buffer.byteLength(code),
        mentionsReporter: /reduxReporter/.test(code),
        mentionsSwitch: /rocketStateMcp/.test(code),
        mentionsPackage: /rocket-state/.test(code),
        mentionsServerAddress: code.includes('127.0.0.1'),
      }),
    );
  }
}

const WAIT = { detail: 'changes' };

export async function drive(session, startApp) {
  // The run's name, as `run.mjs` was started with it
  const runName = process.argv[3];

  if (runName === 'production') {
    session.say('No app runs: its entry is bundled for development and for production');
    await bundleTheCart();
    return;
  }

  if (runName === 'twoStores') {
    // What the page's console shows, kept with the screen
    const warn = console.warn;
    console.warn = (...parts) => console.log(...parts);
    try {
      await startApp();
      await session.settle(600);
    } finally {
      console.warn = warn;
    }
    await session.call('status');
    return;
  }

  const app = await startApp();
  await session.settle(600);
  const status = await session.call('status');

  if (runName === 'cart') {
    session.say('The Add button dispatches cart/added with { id: "fuel-cell", price: 40 }');
    app.addToCart('fuel-cell', 40);
    const waited = await session.call('wait_for_event', { since: status.cursor, ...WAIT });
    await session.call('get_state', { path: 'Shop.cart' });
    session.say('The same kind of event with the default detail: paths only, shorter');
    app.addToCart('antenna', 15);
    await session.call('wait_for_event', { since: waited.cursor });
    await session.call('get_event', { id: waited.events[0].id, include: 'value' });
    await session.call('find_in_state', { text: 'antenna' });
    return;
  }

  if (runName === 'secrets') {
    let since = status.cursor;
    for (const reporter of [app.plainReporter(), app.sanitizedReporter()]) {
      const store = app.makeAccountStore(reporter);
      await session.settle(300);
      since = (await session.call('status')).cursor;
      session.say('A sign-in with an object payload: the token sits under a key the guard knows');
      store.dispatch(app.signedIn({ user: 'ada', accessToken: 'synthetic-token-001' }));
      const first = await session.call('wait_for_event', { since, ...WAIT });
      session.say('A token refresh whose payload is the bare token string');
      store.dispatch(app.tokenRefreshed('synthetic-token-002'));
      const second = await session.call('wait_for_event', { since: first.cursor, ...WAIT });
      since = second.cursor;
      await session.call('get_state', { path: 'Account' });
      reporter.stopReporting();
    }
    return;
  }

  if (runName === 'placement') {
    session.say('Both stores get two adds; the middleware of the app refuses the second one');
    for (const store of [app.reporterFirst, app.reporterLast]) {
      store.dispatch(app.added('fuel-cell'));
      store.dispatch(app.added('antenna'));
    }
    await session.settle(600);
    await session.call('list_events', { since: status.cursor, label: 'ReporterFirst', ...WAIT });
    await session.call('list_events', { since: status.cursor, label: 'ReporterLast', ...WAIT });
    await session.call('get_state', { paths: ['ReporterFirst.cart', 'ReporterLast.cart'] });
    return;
  }

  if (runName === 'legacy') {
    session.say('The app dispatches the thunk addToCart("rocket")');
    app.store.dispatch(app.addToCart('rocket'));
    const waited = await session.call('wait_for_event', { since: status.cursor, ...WAIT });
    session.say('The same action against a reducer that pushes into its state (its own label, Legacy)');
    app.inPlaceStore.dispatch({ type: 'ADD_TO_CART', productId: 'rocket' });
    const second = await session.call('wait_for_event', { since: waited.cursor, ...WAIT });
    await session.call('get_event', { id: second.events[0].id });
  }
}
