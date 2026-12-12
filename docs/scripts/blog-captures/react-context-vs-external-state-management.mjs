// "React Context vs. External State Management": the same three values held seven ways, and how
// many components React renders for each write (`renders`, `scale`, `lines`, `try-it`, counted
// in jsdom, no server call), then a Context provider whose hooks are labelled, clicked once, and
// read by a script with the calls the server tells an agent to make (`agent`). No model takes part.
const folder = 'recipes/blog/react-context-vs-external-state-management';

export const libraries = ['react', 'react-dom', 'zustand', 'jsdom'];

export const runs = [
  { name: 'renders', app: `${folder}/renders.mjs` },
  { name: 'scale', app: `${folder}/scale.mjs` },
  { name: 'lines', app: `${folder}/lines.mjs` },
  { name: 'try-it', app: `${folder}/try-it.mjs` },
  { name: 'agent', app: `${folder}/agent-app.mjs` },
];

/** What the article quotes: the try-it output, and the event the agent's call returned. */
export function snippets(record) {
  if (record.name === 'try-it') return { 'try-it.txt': `${record.screen.join('\n')}\n` };
  if (record.name !== 'agent') return {};
  const waited = record.calls.find((call) => call.tool === 'wait_for_event');
  return { 'wait-for-event.json': `${JSON.stringify(waited.result.events[0], null, 2)}\n` };
}

export async function drive(session, startApp) {
  const app = await startApp();
  if (typeof app.clickAdd !== 'function') return;
  // Let the first reports of the labelled hooks reach the server
  await session.settle(600);
  const status = await session.call('status');
  session.say('The user clicks "Add a fuel cell" (the script clicks the button in jsdom)');
  await app.clickAdd();
  await session.settle(600);
  await session.call('wait_for_event', { since: status.cursor, detail: 'changes', timeoutMs: 1000 });
  await session.call('get_state');
}
