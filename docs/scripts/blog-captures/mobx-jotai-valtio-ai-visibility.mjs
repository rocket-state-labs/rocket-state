// "How to Give AI Visibility Into MobX, Jotai and Valtio Applications": the same wishlist built
// in MobX, Jotai and Valtio, and the same five user actions on each (add a fuel cell, add an
// antenna, remove the fuel cell, mark the antenna seen, add a heat shield); then each app again
// with the one-line fix for the write that makes no event. The agent's side is played by a
// script with the calls the server tells an agent to make: no model takes part.
const folder = 'recipes/blog/mobx-jotai-valtio-ai-visibility';

export const libraries = ['mobx', 'jotai', 'valtio'];

export const runs = [
  ...['mobx', 'jotai', 'valtio', 'mobx-fixed', 'jotai-fixed', 'valtio-fixed'].map((name) => ({
    name,
    app: `${folder}/wishlist-${name}.mjs`,
  })),
  // The reader's script, run.mjs, as its own process for each library against the same server
  { name: 'reader', app: `${folder}/reader-runs.mjs` },
];

/** A value as one line of JSON with a space inside its braces: `{ "path": "Wishlist.count" }`. */
function compact(value) {
  return JSON.stringify(value, null, 1)
    .replace(/\n\s*/g, ' ')
    .replace(/\[ /g, '[')
    .replace(/ \]/g, ']');
}

/** An event as the article quotes it: one field a line, each change on a line of its own. */
function eventBlock(event) {
  const { id, msSinceSessionStart, type, action, changes } = event;
  const fields = [`  "id": ${id}`, `  "msSinceSessionStart": ${msSinceSessionStart}`, `  "type": ${JSON.stringify(type)}`];
  if (action !== undefined) fields.push(`  "action": ${compact(action)}`);
  if (changes !== undefined) fields.push(`  "changes": [\n${changes.map((change) => `    ${compact(change)}`).join(',\n')}\n  ]`);
  return `{\n${fields.join(',\n')}\n}`;
}

/** What the article quotes from each of the three runs: the removal's events, and the quiet write's answer. */
export function snippets(record) {
  if (record.name.endsWith('-fixed') || record.name === 'reader') return {};
  const waits = record.calls.filter((call) => call.tool === 'wait_for_event');
  const { events, cursor, timedOut } = waits[3].result;
  return {
    [`remove-${record.name}.json`]: `${waits[2].result.events.map(eventBlock).join('\n')}\n`,
    [`quiet-${record.name}.json`]: `${compact({ events, cursor, timedOut })}\n`,
  };
}

export async function drive(session, startApp) {
  const { userActions } = await startApp();
  await session.settle(800);
  if (userActions === undefined) {
    session.say('The reader\'s script has run for each library: the server says what it received');
    await session.call('status');
    return;
  }

  session.say('The script asks what the app reports, and reads the state it connected with');
  const status = await session.call('status');
  await session.call('get_state');
  let cursor = status.cursor;

  async function act(name, id, timeoutMs = 1500) {
    console.log(`user: ${name} ${id}`);
    userActions[name](id);
    const answer = await session.call('wait_for_event', { since: cursor, detail: 'changes', settleMs: 150, timeoutMs });
    cursor = answer.cursor ?? cursor;
  }

  await act('add', 'fuel-cell');
  await act('add', 'antenna');
  await act('remove', 'fuel-cell');
  // Opening the antenna's page marks it seen: the write that makes no event in the apps with the bug
  await act('markSeen', 'antenna', 800);
  console.log(`in the app, seen holds ${JSON.stringify(userActions.peekSeen())}`);
  await session.call('get_state');
  await act('add', 'heat-shield');
  console.log(`in the app, seen holds ${JSON.stringify(userActions.peekSeen())}`);
  await session.call('get_state');
  await session.call('status');
}
