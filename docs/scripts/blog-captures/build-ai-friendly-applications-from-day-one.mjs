// "How to Build AI-Friendly Applications From Day One": a small cart on Rocket State's pods, with
// the five habits. `transcript` plays a user and the agent's calls around each action; `sprawl` is
// the cart grown without the habits; `zustand` is the same cart in a Zustand store; `crash` and
// `crash-nohandler` are an app whose timer throws; `tests` and `bundles` run the tests and the
// bundler. A script plays the user and the agent: no model takes part.
const folder = 'recipes/blog/build-ai-friendly-applications-from-day-one/capture';

export const libraries = ['zustand'];

export const runs = [
  { name: 'tests', app: `${folder}/tests.mjs` },
  { name: 'transcript', app: `${folder}/transcript.mjs` },
  { name: 'sprawl', app: `${folder}/sprawl.mjs` },
  { name: 'zustand', app: `${folder}/zustand.mjs` },
  { name: 'crash', app: `${folder}/crash-handled.mjs` },
  { name: 'crash-nohandler', app: `${folder}/crash-nohandler.mjs` },
  { name: 'bundles', app: `${folder}/bundles.mjs` },
];

const withoutIdAndTime = ({ id, msSinceSessionStart, ...rest }) => rest;
const waitsOf = (record) => record.calls.filter((call) => call.tool === 'wait_for_event').map((call) => call.result);

/** Events one a line, as the article shows them: ids and times left out. */
const eventLines = (events) => `${events.map((event) => JSON.stringify(withoutIdAndTime(event))).join('\n')}\n`;

/** The tests of one file as the runner printed them, without the timings. */
function testLines(screen, file) {
  const start = screen.indexOf(`# node --test ${file}`);
  const end = screen.findIndex((line, index) => index > start && line.startsWith('# '));
  const lines = screen.slice(start + 1, end === -1 ? undefined : end);
  return lines
    .filter((line) => /^\s*[▶✔✖] |^ℹ (tests|pass|fail) /.test(line))
    .filter((line) => !/^✔ the cart/.test(line))
    .map((line) => line.replace(/ \([\d.]+ms\)$/, ''));
}

export function snippets(record) {
  if (record.name === 'tests') return { 'tests.txt': `${testLines(record.screen, 'src/cart/state.spec.ts').join('\n')}\n` };
  if (record.name === 'transcript') {
    // The waits, in the order of the user's actions: checkout, add, add, save, sign in
    const [refused, , , saved, signedIn] = waitsOf(record);
    return {
      'events-refused.json': eventLines(refused.events),
      'events-save.json': eventLines(saved.events),
      'events-sign-in.json': eventLines(signedIn.events.map((event) => ({ path: event.changes?.[0]?.path, after: event.changes?.[0]?.after }))),
    };
  }
  if (record.name === 'sprawl') return { 'events-heart.json': eventLines(waitsOf(record)[2].events) };
  if (record.name === 'zustand') return { 'events-zustand-save.json': eventLines(waitsOf(record)[0].events.slice(-1)) };
  if (record.name === 'crash') {
    const { events } = record.calls.find((call) => call.tool === 'list_events').result;
    return { 'events-crash.json': eventLines(events) };
  }
  return {};
}

export async function drive(session, startApp) {
  const scene = await startApp();
  await scene.play(session);
}
