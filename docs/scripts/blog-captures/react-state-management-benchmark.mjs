// "Benchmarking React State Management": the article publishes the stored run of the benchmark
// and runs none. Its one run is a reader of the files the repository already holds (results.json,
// the harness's README, BENCHMARKS.md): what it prints is what the article's figures and drawings
// read beyond benchmarks/comparison.json. The server starts as for every run and is asked nothing.
const folder = 'recipes/blog/react-state-management-benchmark';

export const libraries = [];

export const runs = [{ name: 'stored-results', app: `${folder}/read-results.mjs` }];

export function snippets() {
  return {};
}

export async function drive(_session, startApp) {
  await startApp();
}
