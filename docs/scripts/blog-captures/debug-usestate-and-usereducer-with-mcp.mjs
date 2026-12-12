// "How to Debug React useState and useReducer With MCP": a checkout whose coupon box forgets
// what was typed, rendered by React in jsdom. The shopper adds a fuel cell, types ORBIT10, adds
// an antenna and clicks Apply, with the bug (`bug`), with the fix (`fixed`), with the fix in
// StrictMode (`strict`) and with the draft's hook unlabelled (`unlabelled`); a last run (`tests`)
// runs the article's test against both files. The agent's side is played by a script with the
// calls the server tells an agent to make: no model takes part.
const folder = 'recipes/blog/debug-usestate-and-usereducer-with-mcp';

export const libraries = ['react', 'react-dom', 'jsdom'];

export const runs = [
  { name: 'bug', app: `${folder}/checkout-app.mjs` },
  { name: 'fixed', app: `${folder}/checkout-app-fixed.mjs` },
  { name: 'strict', app: `${folder}/checkout-app-strict.mjs` },
  { name: 'unlabelled', app: `${folder}/checkout-app-unlabelled.mjs` },
  { name: 'tests', app: `${folder}/coupon-tests.mjs` },
];

/** A value as one line of JSON with a space inside its braces: `{ "label": "Cart" }`. */
function compact(value) {
  return JSON.stringify(value, null, 1)
    .replace(/\n\s*/g, ' ')
    .replace(/\[ /g, '[')
    .replace(/ \]/g, ']');
}

/** An event as the article quotes it: no time, and its action and changes on lines of their own. */
function eventLines(event) {
  const { msSinceSessionStart, action, changes, ...rest } = event;
  const lines = [compact(rest).slice(0, -2)];
  if (action !== undefined) lines.push(`  "action": ${compact(action)}`);
  if (changes !== undefined) lines.push(`  "changes": ${compact(changes)}`);
  return lines.length === 1 ? compact(rest) : `${lines.join(',\n')} }`;
}

/** What the article quotes from the run with the bug: the screen, the labels, and what adding the antenna returned. */
export function snippets(record) {
  if (record.name !== 'bug') return {};
  const status = record.calls.find((call) => call.tool === 'status').result;
  const waits = record.calls.filter((call) => call.tool === 'wait_for_event');
  const antenna = waits[2].result.events.map(eventLines);
  const labels = status.labels.map(({ label, source }) => `  ${compact({ label, source })}`);
  return {
    'screen-bug.txt': `${record.screen.slice(1).join('\n')}\n`,
    'labels-bug.json': `"labels": [\n${labels.join(',\n')}\n]\n`,
    'antenna-events-bug.json': `${antenna.join(',\n')}\n`,
  };
}

export async function drive(session, startApp) {
  session.say('The page opens with the checkout');
  const { shop } = await startApp();
  if (shop === undefined) return;
  await session.settle(400);

  session.say('The agent keeps a cursor, then reads what each step of the shopper changed');
  const status = await session.call('status');
  let cursor = status.cursor;
  async function readEvents(timeoutMs = 3000) {
    const answer = await session.call('wait_for_event', { since: cursor, detail: 'changes', settleMs: 150, timeoutMs });
    cursor = answer.cursor ?? cursor;
  }
  await shop.add('fuel-cell');
  await readEvents();
  await shop.type('ORBIT10');
  await readEvents();
  await shop.add('antenna');
  await readEvents();
  await shop.apply();
  await readEvents(800);

  session.say('The agent reads what every label holds now');
  await session.call('get_state');
  await session.call('status');
}
