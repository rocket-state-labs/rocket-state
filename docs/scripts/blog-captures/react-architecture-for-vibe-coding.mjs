// "The Best React Architecture for Vibe Coding": a React slice (catalog, cart, checkout, session)
// on Rocket State's pods. `ok` renders it in jsdom, clicks Add twice and signs in; `fail` has the
// products request answer 503; `alt` is the same slice on Zustand and TanStack Query; `renders`
// counts what rendered; `production` bundles the entry; `negative` type-checks writes from outside;
// `tests` runs the slice's tests. A script plays the user and the agent: no model takes part.
const folder = 'recipes/blog/react-architecture-for-vibe-coding/capture';

export const libraries = ['react', 'react-dom', 'zustand', '@tanstack/react-query', 'jsdom', 'typescript'];

export const runs = [
  { name: 'tests', app: `${folder}/tests.mjs` },
  { name: 'ok', app: `${folder}/ok.mjs` },
  { name: 'fail', app: `${folder}/fail.mjs` },
  { name: 'alt', app: `${folder}/alt.mjs` },
  { name: 'renders', app: `${folder}/renders-run.mjs` },
  { name: 'production', app: `${folder}/production.mjs` },
  { name: 'negative', app: `${folder}/negative.mjs` },
];

const withoutIdAndTime = ({ id, msSinceSessionStart, ...rest }) => rest;

/** Events as the article shows them: one event a line, ids and times left out. */
function eventList(events) {
  const lines = events.map((event, index) => `  ${JSON.stringify(withoutIdAndTime(event))}${index === events.length - 1 ? '' : ','}`);
  return ['{', '  "events": [', ...lines.map((line) => `  ${line}`), '  ]', '}', ''].join('\n');
}

export function snippets(record) {
  if (record.name === 'ok') {
    const catalog = record.calls.filter((call) => call.tool === 'list_events')[1].result.events;
    const second = record.calls.filter((call) => call.tool === 'wait_for_event')[1].result.events;
    return { 'catalog-events.json': eventList(catalog), 'second-add.json': eventList(second) };
  }
  if (record.name === 'negative') return { 'negative-tsc.txt': `${record.screen.join('\n')}\n` };
  return {};
}

export async function drive(session, startApp) {
  const scene = await startApp();
  await scene.play(session);
}
