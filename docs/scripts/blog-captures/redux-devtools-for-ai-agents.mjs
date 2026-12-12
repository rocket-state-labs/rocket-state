// "What Redux DevTools Would Look Like If It Were Designed for AI Agents": a Redux Toolkit cart
// whose coupon is taken off twice (a listener recalculates from the discounted total), with a
// heartbeat action every 50 ms, run with the bug (`bug`) and with the fix (`fixed`). The agent's
// side is played by a script with the calls the server tells an agent to make: no model takes part.
import { createRequire, register } from 'node:module';
import { pathToFileURL } from 'node:url';

const folder = 'recipes/blog/redux-devtools-for-ai-agents';

// The store (`store.ts`, `store-fixed.ts`) is TypeScript, as the article shows it, and the shop
// imports it.
// Node runs those files through TypeScript's own transpiler (hooks below), so the capture runs the very
// files `pnpm recipes:check` type-checks and tests. The hooks run off the main thread
// (`register`): they read a `.ts` file of this article's folder and hand Node what TypeScript's
// transpiler makes of it. Nothing else is touched.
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

export const libraries = ['@reduxjs/toolkit', 'redux'];

export const runs = [
  { name: 'bug', app: `${folder}/shop-app.mjs` },
  { name: 'fixed', app: `${folder}/shop-app-fixed.mjs` },
];

/** A value as one line of JSON with a space inside its braces. */
function compact(value) {
  return JSON.stringify(value, null, 1)
    .replace(/\n\s*/g, ' ')
    .replace(/\[ /g, '[')
    .replace(/ \]/g, ']');
}

/** An event as the article quotes it: one field a line, each change on a line of its own. */
function eventBlock(event) {
  const { id, msSinceSessionStart, type, action, changes } = event;
  const fields = [`      "id": ${id}`, `      "msSinceSessionStart": ${msSinceSessionStart}`, `      "type": ${JSON.stringify(type)}`];
  if (action !== undefined) fields.push(`      "action": ${compact(action)}`);
  if (changes !== undefined) {
    const lines = changes.map((change) => `        ${compact(change)}`);
    fields.push(changes.length === 1 ? `      "changes": [${compact(changes[0])}]` : `      "changes": [\n${lines.join(',\n')}\n      ]`);
  }
  return `    {\n${fields.join(',\n')}\n    }`;
}

/** What the article quotes: the screen, the wait call's arguments, and what it returned. */
export function snippets(record) {
  const wait = record.calls.find((call) => call.tool === 'wait_for_event');
  const { events, timedOut } = wait.result;
  return {
    [`screen-${record.name}.txt`]: `${record.screen.join('\n')}\n`,
    [`wait-args-${record.name}.json`]: `${compact(wait.args)}\n`,
    [`wait-result-${record.name}.json`]: `{\n  "events": [\n${events.map(eventBlock).join(',\n')}\n  ],\n  "timedOut": ${timedOut}\n}\n`,
  };
}

export async function drive(session, startApp) {
  const { shop } = await startApp();
  await session.settle(600);
  const first = await session.call('status');
  await shop.fillCart();

  session.say('The agent keeps a cursor, then waits; the user applies the coupon 300 ms later');
  const now = await session.call('status');
  const waiting = session.call('wait_for_event', {
    since: now.cursor,
    except: { action: 'heartbeat' },
    settleMs: 200,
    detail: 'changes',
  });
  setTimeout(() => shop.applyCoupon(), 300);
  await waiting;
  shop.stopHeartbeat();
  await session.settle(600);

  session.say('Everything after the first cursor, then the part of it at or below the cart');
  await session.call('list_events', { since: first.cursor, limit: 100 });
  await session.call('list_events', { since: first.cursor, path: 'Shop.cart', detail: 'changes' });
  await session.call('get_state', { path: 'Shop.cart' });
}
