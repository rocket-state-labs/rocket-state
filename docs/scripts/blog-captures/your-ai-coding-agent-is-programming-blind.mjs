// "Your AI Coding Agent Is Programming Blind": a small Zustand cart whose saved-cart answer
// arrives after the user's click, run as it is (`replace`) and with the one-line fix (`merge`).
// The agent's side is played by a script with the calls the server tells an agent to make: no
// model takes part.
const folder = 'recipes/blog/your-ai-coding-agent-is-programming-blind';

export const libraries = ['zustand'];

export const runs = [
  { name: 'replace', app: `${folder}/cart-app.mjs` },
  { name: 'merge', app: `${folder}/cart-app-fixed.mjs` },
];

/** What the article quotes from a run, beside the whole record: the events of the cart. */
export function snippets(record) {
  const listed = record.calls.find((call) => call.tool === 'list_events');
  return {
    [`list-events-${record.name}.json`]: `${JSON.stringify({ events: listed.result.events }, null, 2)}\n`,
    [`screen-${record.name}.txt`]: `${record.screen.join('\n')}\n`,
  };
}

export async function drive(session, startApp) {
  session.say('The app starts: it asks for the saved cart; the user clicks "Add a fuel cell" at 0.5 s');
  await startApp();
  // The app has done everything it does by now
  await session.settle(2300);

  session.say('The agent asks what the app reports, then what happened to the cart');
  await session.call('status');
  await session.call('list_events', { action: 'cart/', detail: 'changes' });
  await session.call('get_state', { path: 'Cart', depth: 2 });
}
