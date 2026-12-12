// "What Redux DevTools Would Look Like If It Were Designed for AI Agents": a Redux Toolkit cart
// whose coupon is taken off twice (a listener recalculates from the discounted total), with a
// heartbeat action every 50 ms, run with the bug (`bug`) and with the fix (`fixed`). The agent's
// side is played by a script with the calls the server tells an agent to make: no model takes part.
const folder = 'recipes/blog/redux-devtools-for-ai-agents';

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
