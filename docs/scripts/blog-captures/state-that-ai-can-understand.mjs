// "We Didn't Need Another State Management Library": one click on "Save for later" writes to an
// existing Valtio store and to new pods, and one list shows both. The user's clicks and the
// agent's side are played by this script, with the calls the server tells an agent to make: no
// model takes part.
const folder = 'recipes/blog/state-that-ai-can-understand';

export const libraries = ['valtio'];

export const runs = [{ name: 'save-for-later', app: `${folder}/orbit-app.mjs` }];

/** JSON on one line, spaced as a person writes it: `{ "id": "fuel-cell", "price": 40 }`. */
const oneLine = (value) => JSON.stringify(value, null, 1).replace(/\n\s*/g, ' ');

/** An event as the article quotes it: its id left out, its changes one to a line. */
function eventText(event) {
  const { id: _id, changes, ...head } = event;
  const opening = `    ${oneLine(head).slice(0, -2)}`;
  if (changes === undefined) return `${opening} }`;
  const lines = changes.map((change) => `        ${oneLine(change)}`);
  return `${opening},\n      "changes": [\n${lines.join(',\n')}\n      ] }`;
}

/** What the article quotes: the events one click reported, without their ids or the cursor. */
export function snippets(record) {
  const waited = record.calls.find((call) => call.tool === 'wait_for_event');
  const events = waited.result.events.map(eventText).join(',\n');
  return { 'wait-for-event.json': `{\n  "events": [\n${events}\n  ]\n}\n` };
}

export async function drive(session, startApp) {
  const app = await startApp();
  const fuelCell = { id: 'fuel-cell', price: 40 };
  const antenna = { id: 'antenna', price: 25 };
  session.say('Two items go in the cart, and one earlier click saves the antenna for later');
  app.addToCart(fuelCell);
  app.addToCart(antenna);
  // An earlier click: a pod's first report shows its whole label as new
  app.saveForLater(antenna);
  await session.settle(600);

  const status = await session.call('status');
  session.say('The user clicks "Save for later" on the fuel cell');
  app.saveForLater(fuelCell);
  await session.call('wait_for_event', { since: status.cursor, detail: 'changes', settleMs: 200 });
  await session.call('get_state', { path: 'Saved' });
  await session.call('get_state', { path: 'Cart' });
}
