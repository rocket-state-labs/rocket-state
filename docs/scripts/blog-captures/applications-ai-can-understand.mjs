// "Beyond State Management: Building Applications That AI Can Understand": a checkout whose state
// is in four libraries (Redux Toolkit, Zustand, TanStack Query, XState) and one broadcast(). The
// shopper presses Pay before the shipping quote is in, then again after. Run with the default
// redaction list (`default`) and with the bank account's key added to it (`checked`). The agent's
// side is played by a script with the calls the server tells an agent to make: no model takes part.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from './session.mjs';

const folder = 'recipes/blog/applications-ai-can-understand';

export const libraries = ['@reduxjs/toolkit', 'zustand', '@tanstack/query-core', 'xstate'];

export const runs = [
  { name: 'default', app: `${folder}/checkout-app.mjs` },
  { name: 'checked', app: `${folder}/checkout-app.mjs` },
];

/** A value on one line, spaced as a reader writes it. */
function oneLine(value) {
  if (Array.isArray(value)) return `[${value.map(oneLine).join(', ')}]`;
  if (value !== null && typeof value === 'object') {
    const fields = Object.entries(value).map(([key, field]) => `${JSON.stringify(key)}: ${oneLine(field)}`);
    return fields.length === 0 ? '{}' : `{ ${fields.join(', ')} }`;
  }
  return JSON.stringify(value);
}

/** JSON as the article prints it: a value that fits the width on one line, a longer one opened up. */
function pretty(value, indent = '', taken = 0) {
  const flat = oneLine(value);
  if (value === null || typeof value !== 'object' || indent.length + taken + flat.length <= 76) return flat;
  const inner = `${indent}  `;
  if (Array.isArray(value)) return `[\n${value.map((item) => `${inner}${pretty(item, inner)}`).join(',\n')}\n${indent}]`;
  const fields = Object.entries(value).map(([key, field]) => `${inner}${JSON.stringify(key)}: ${pretty(field, inner, key.length + 4)}`);
  return `{\n${fields.join(',\n')}\n${indent}}`;
}

/** A store's value with the functions the server shows by name left out. */
function withoutFunctions(value) {
  return Object.fromEntries(Object.entries(value).filter(([, field]) => field?.__type !== 'Function'));
}

/**
 * The lines where the app names things for the agent, as they are in the file, each under the
 * comment the file puts above it, if any. Abbreviated from the file.
 */
const NAMING = [
  /rocketStateMcp\.enable\(/,
  /reduxReporter\(\{/,
  /zustandReporter\(\{/,
  /reportQueryClient\(queryClient/,
  /xstateInspector\(\{/,
  /PAY: \{ guard/,
  /broadcast\('/,
];
function namingLines() {
  const lines = readFileSync(join(repoRoot, folder, 'checkout-app.mjs'), 'utf8').split('\n');
  return NAMING.flatMap((pattern) => {
    const index = lines.findIndex((line) => pattern.test(line) && !line.trim().startsWith('import'));
    const above = lines[index - 1].trim();
    const comment = above.startsWith('// ') && !above.includes('#region') ? [above] : [];
    return [...comment, lines[index].trim()];
  }).join('\n');
}

/** What the article quotes from a run, beside the whole record. */
export function snippets(record) {
  const state = record.calls.find((call) => call.tool === 'get_state').result;
  const account = withoutFunctions(state.state.Account);
  const quoted = { [`account-${record.name}.json`]: `${pretty(account)}\n` };
  if (record.name !== 'default') return quoted;
  const refused = record.calls.find((call) => call.tool === 'get_event').result;
  return { ...quoted, 'get-event-default.json': `${pretty(refused)}\n`, 'naming.js': `${namingLines()}\n` };
}

export async function drive(session, startApp) {
  // The run's name, as `run.mjs <slug> <run> <output>` was started: it picks the redaction list
  process.env.REDACT = process.argv[3];
  const app = await startApp();
  await session.settle(700);

  session.say(`REDACT=${process.argv[3]}. The agent asks what the app reports; the cursor marks now`);
  const status = await session.call('status');
  session.say('The shopper signs in, adds a fuel cell, goes on to shipping, presses Pay at 400 ms and again at 1300 ms');
  await app.runShopper();
  await session.settle(2200);

  session.say('The agent asks what happened since the cursor');
  const listed = await session.call('list_events', { since: status.cursor, detail: 'changes', limit: 30 });
  session.say('The first PAY changed nothing: the agent asks for more of that one event');
  const refused = listed.events.find((event) => event.action?.type === 'PAY' && event.changes === undefined);
  await session.call('get_event', { id: refused.id });
  session.say('The agent looks for a planted synthetic bank account anywhere in the reported state');
  await session.call('find_in_state', { text: 'synthetic-account-0001', in: 'values' });
  session.say('Then what each store holds now');
  await session.call('get_state', { depth: 3 });
  await session.call('status');
}
