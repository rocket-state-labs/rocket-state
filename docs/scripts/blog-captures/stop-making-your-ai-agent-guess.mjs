// "Stop Making Your AI Coding Agent Guess": a React order summary on a Zustand store, mounted in
// jsdom, whose total does not change when the shopper ticks "Express shipping". Run as it is
// (`app`) and with the one-dependency fix (`fixed`). A script clicks as the shopper does, and plays
// the agent's side with the calls the server tells an agent to make: no model takes part.
import { readFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { repoRoot } from './session.mjs';

const folder = 'recipes/blog/stop-making-your-ai-agent-guess';

export const libraries = ['zustand', 'react', 'react-dom', 'jsdom'];

export const runs = [
  { name: 'app', app: `${folder}/app/OrderSummary.tsx` },
  { name: 'fixed', app: `${folder}/app-fixed/OrderSummary.tsx` },
];

/** The clicks of the shopper, by test id: a gift note, the details panel, the express box. */
const CLICKS = ['save-note', 'toggle-details', 'express'];

/** An event as the article shows it: its time left out, nothing else changed. */
function withoutTime({ msSinceSessionStart: _time, ...event }) {
  return event;
}

/** What the article quotes from a run, beside the whole record. */
export function snippets(record) {
  const state = record.calls.find((call) => call.tool === 'get_state');
  const byPath = record.calls.find((call) => call.tool === 'list_events' && call.args.path !== undefined);
  const quoted = {
    [`state-${record.name}.json`]: `${JSON.stringify({ values: state.result.values })}\n`,
    [`express-events-${record.name}.json`]: `${JSON.stringify({ events: byPath.result.events.map(withoutTime) }, null, 2)}\n`,
  };
  if (record.name !== 'app') return quoted;
  // The fix, as `diff` writes it, from the two files the runs mounted
  const read = (path) => readFileSync(join(repoRoot, folder, path), 'utf8').split('\n');
  const before = read('app/OrderSummary.tsx');
  const after = read('app-fixed/OrderSummary.tsx');
  const changed = before.flatMap((line, index) => (line === after[index] ? [] : [`-${line}`, `+${after[index]}`]));
  return { ...quoted, 'fix.diff': `${changed.join('\n')}\n` };
}

/**
 * Lets Node load the recipe's `.tsx` files as a bundler does: each is turned into JavaScript by
 * the esbuild that tsup brings, with React's automatic JSX. The `.ts` files Node loads itself.
 */
function loadTsx() {
  const tsupRequire = createRequire(createRequire(join(repoRoot, 'package.json')).resolve('tsup/package.json'));
  const esbuild = tsupRequire('esbuild');
  registerHooks({
    load(url, context, nextLoad) {
      if (!url.endsWith('.tsx')) return nextLoad(url, context);
      const source = readFileSync(fileURLToPath(url), 'utf8');
      const { code } = esbuild.transformSync(source, { loader: 'tsx', format: 'esm', jsx: 'automatic' });
      return { format: 'module', source: code, shortCircuit: true };
    },
  });
}

export async function drive(session) {
  // The libraries load before the hook is in place, so Node's own loading of their CommonJS
  // files is left as it is
  await Promise.all([import('jsdom'), import('react'), import('react/jsx-runtime'), import('react-dom/client')]);
  loadTsx();
  const run = runs.find((candidate) => candidate.name === process.argv[3]);
  const appFolder = run.name === 'fixed' ? 'app-fixed' : 'app';
  const { mountApp } = await import(pathToFileURL(join(repoRoot, folder, 'mountApp.tsx')).href);
  const page = await mountApp(appFolder);
  await session.settle(400);

  session.say(`app: ${appFolder}`);
  const status = await session.call('status');

  session.say('The shopper saves a gift note, opens the details, ticks Express shipping');
  console.log(`screen: ${page.text('total')}`);
  for (const testId of CLICKS) await page.click(testId);
  await session.settle(400);
  console.log(`screen: ${page.text('total')}`);

  session.say('Observe 1: the state the total is worked out from');
  await session.call('get_state', { paths: ['Order.quantity', 'Order.express'] });

  session.say('Observe 2: every event since the cursor, paths only');
  await session.call('list_events', { since: status.cursor });

  session.say('Observe 3: only the events that touched Order.express, with before and after');
  await session.call('list_events', { since: status.cursor, path: 'Order.express', detail: 'changes' });
  page.close();
}
