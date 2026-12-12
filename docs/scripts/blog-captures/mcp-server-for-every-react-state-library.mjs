// "We Built an MCP Server for Almost Every Major React State Library": one cart in each of
// eleven stores (Redux Toolkit, Zustand, MobX, Valtio, Jotai, Legend-State, XState, XState
// Store, TanStack Query, a store made by hand and a pod), in one process and one session, and the
// same write in each. The agent's side is played by a script with the calls the server tells an
// agent to make: no model takes part.
const folder = 'recipes/blog/mcp-server-for-every-react-state-library';

export const libraries = [
  '@reduxjs/toolkit',
  'redux',
  'zustand',
  'mobx',
  'valtio',
  'jotai',
  '@legendapp/state',
  'xstate',
  '@xstate/store',
  '@tanstack/query-core',
];

export const runs = [{ name: 'eleven', app: `${folder}/eleven-stores.mjs` }];

export function snippets() {
  return {};
}

export async function drive(session, startApp) {
  const { putFuelCellEverywhere } = await startApp();
  await session.settle(600);
  const first = await session.call('status');

  session.say('The same write in every store: put a fuel cell in the cart');
  await putFuelCellEverywhere();
  await session.settle(800);

  session.say('The agent lists what changed, then looks for the fuel cell in every store');
  await session.call('list_events', { since: first.cursor, detail: 'changes', limit: 40 });
  await session.call('find_in_state', { text: 'fuel-cell', maxResults: 40 });
  await session.call('status');
}
