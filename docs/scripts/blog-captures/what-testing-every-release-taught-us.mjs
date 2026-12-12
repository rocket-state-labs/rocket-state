// "What 1,000+ State Management Library Releases Taught Us About Building Developer Tools": the
// article runs no release. Its one run is a reader of the compatibility engine's files, its record
// and its notes, and of the log of one scheduled run kept beside the article. The server starts
// as for every run and is asked nothing.
const folder = 'recipes/blog/what-testing-every-release-taught-us';

export const libraries = [];

export const runs = [{ name: 'record', app: `${folder}/read-record.mjs` }];

const listed = (versions) => `[ ${versions.map((version) => `'${version}'`).join(', ')} ]`;

/** What the article quotes: the selected lines of the run's log, and the two orders of versions. */
export function snippets(record) {
  const printed = record.screen.map((line) => JSON.parse(line));
  const run = printed.find((line) => line.selected !== undefined);
  const log = [];
  run.selected.forEach((line, index) => {
    if (index > 0 && run.selected[index - 1].job !== line.job) log.push('...');
    log.push(`${`[${line.job}]`.padEnd(13)}${line.text}`);
  });
  const orders = printed.find((line) => line.plainSort !== undefined);
  return {
    'watchdog-log.txt': `${log.join('\n')}\n`,
    'version-order.txt': `plain sort : ${listed(orders.plainSort)}\nengine sort: ${listed(orders.engineSort)}\n`,
  };
}

export async function drive(_session, startApp) {
  await startApp();
}
