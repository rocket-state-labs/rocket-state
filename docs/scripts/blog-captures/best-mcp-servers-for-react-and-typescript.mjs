// "The Best MCP Servers for React and TypeScript Developers": a button stuck on "Saving..." after
// a save that failed (`stuck`), and the same app with the failure path fixed (`fixed`). jsdom
// stands in for the browser and performs the click; a stub stands in for the server and keeps the
// request log. The state step is the real server. The agent's side is played by a script: no model
// takes part, and no browser MCP server is run.
const folder = 'recipes/blog/best-mcp-servers-for-react-and-typescript';

export const libraries = ['react', 'react-dom', 'zustand', 'jsdom'];

export const runs = [
  { name: 'stuck', app: `${folder}/stuck-button.mjs` },
  { name: 'fixed', app: `${folder}/stuck-button-fixed.mjs` },
];

/** A result on one line, spaced as a reader writes it: `{ "events": [], "timedOut": true }`. */
function oneLine(value) {
  if (Array.isArray(value)) return `[${value.map(oneLine).join(', ')}]`;
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  const fields = Object.entries(value).map(([key, field]) => `${JSON.stringify(key)}: ${oneLine(field)}`);
  return fields.length === 0 ? '{}' : `{ ${fields.join(', ')} }`;
}

/** What the article quotes from a run: the second wait, after the save. */
export function snippets(record) {
  const waits = record.calls.filter((call) => call.tool === 'wait_for_event');
  return { [`second-wait-${record.name}.json`]: `${oneLine(waits[1].result)}\n` };
}

export async function drive(session, startApp) {
  const app = await startApp();
  await session.settle(600);

  session.say('The agent marks now; the browser step clicks "Add to cart"');
  const status = await session.call('status');
  await app.clickAddToCart();

  session.say('The state step: what did the click do, and was there anything after it?');
  const first = await session.call('wait_for_event', { since: status.cursor, detail: 'changes', settleMs: 300 });
  await session.call('wait_for_event', { since: first.cursor, detail: 'changes', timeoutMs: 1500 });
  await session.call('get_state', { path: 'Cart.status' });
}
