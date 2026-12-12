// "How We Test Rocket State Against Over 1,100 State Library Releases": the article runs no
// release and asks no registry. Its one run is a reader of the compatibility engine's own files
// and its record (and of what was recorded once beside the article: a replay of Zustand
// releases, a CI run, the planner asked of npm). The server starts as for every run and is asked
// nothing.
const folder = 'recipes/blog/how-we-test-every-state-library-release';

export const libraries = [];

export const runs = [{ name: 'engine', app: `${folder}/read-engine.mjs` }];

/** What the article quotes: the CI run, summed up as `gh run view` lists it. */
export function snippets(record) {
  const printed = record.screen.map((line) => JSON.parse(line));
  const text = printed.find((line) => line.ciRunText !== undefined).ciRunText;
  return { 'ci-run.txt': `${text.join('\n')}\n` };
}

export async function drive(_session, startApp) {
  await startApp();
}
