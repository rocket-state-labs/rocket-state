// "Why AI-First Software Architecture Will Look Different": one checkout four ways (one shared
// store with anonymous writes, the same with named writes, two small stores, the same two domains
// as pods), the same three actions of a shopper in each, and the calls the server tells an agent
// to make. The shopper and the agent are played by this script: no model takes part.
const folder = 'recipes/blog/ai-first-software-architecture';

export const libraries = ['zustand'];

export const runs = [
  { name: 'before-anon', app: `${folder}/shop-before.mjs` },
  { name: 'before-named', app: `${folder}/shop-named.mjs` },
  { name: 'after', app: `${folder}/shop-after.mjs` },
  { name: 'pods', app: `${folder}/shop-pods.mjs` },
];

/** What the article quotes from a run: its events, one compact line each, as the server sent them. */
export function snippets(record) {
  const waited = record.calls.find((call) => call.tool === 'wait_for_event');
  const lines = waited.result.events.map((event) => JSON.stringify(event));
  return { [`events-${record.name}.json`]: `${lines.join('\n')}\n` };
}

export async function drive(session, startApp) {
  const app = await startApp();
  await session.settle(600);
  session.say('status: the cursor marks now');
  const status = await session.call('status');
  session.say('The shopper opens the fuel cell, adds it to the cart and inspects line 0, one click every 200 ms');
  for (const click of app.clicks) {
    click();
    await session.settle(200);
  }
  await session.call('wait_for_event', { since: status.cursor, detail: 'changes', settleMs: 300 });
}
