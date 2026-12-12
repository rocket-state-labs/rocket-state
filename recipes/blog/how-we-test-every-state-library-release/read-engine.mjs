// read-engine.mjs: reads the compatibility engine's own files and its record, and prints what the
// article quotes from them, one JSON object per line. It installs nothing, runs no release and
// asks no registry. Three things it cannot ask the repository are read from what was recorded
// once, unchanged, beside the article (recorded/): a replay of Zustand releases, the CI run on the
// commit that put the adapters on main, and the planner asked of npm.
// Run from a checkout: node recipes/blog/how-we-test-every-state-library-release/read-engine.mjs
import { readFileSync } from 'node:fs';
import { LINES } from '../../../.github/scripts/compatibility/lines.ts';
import { compareVersions } from '../../../.github/scripts/compatibility/versions.ts';
import { WATCHDOGS } from '../../../.github/scripts/compatibility/watchdogs.ts';

const fromRepository = (path) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
const recorded = (name) =>
  fromRepository(
    `docs/.vitepress/theme/blog/articles/how-we-test-every-state-library-release/recorded/${name}`,
  );
const print = (line) => console.log(JSON.stringify(line));

/** The first number a pattern finds in a file, as a number. */
function numberIn(path, pattern) {
  const found = pattern.exec(fromRepository(path));
  if (found === null) throw new Error(`${path} has nothing like ${pattern}`);
  return Number(found[1]);
}

// The lines the engine follows, and what the record holds of each
const verified = JSON.parse(fromRepository('compatibility/verified.json'));
print({
  lines: LINES.map((line) => ({
    id: line.id,
    name: line.name,
    watchdog: line.watchdog,
    testCommand: line.testCommand.join(' '),
    minimum: line.minimum,
    excluded: line.excluded,
    pinned: line.pinned,
    verified: Object.keys(verified[line.id] ?? {}).length,
  })),
});
const reactMajors = {};
for (const version of Object.keys(verified.react ?? {})) {
  const major = version.split('.')[0];
  reactMajors[major] = (reactMajors[major] ?? 0) + 1;
}
print({ reactMajors });
// Zustand's releases in the record, oldest first, as the engine orders versions
print({ zustandRecorded: Object.keys(verified.zustand ?? {}).sort(compareVersions) });

// The engine's limits, each from the file that sets it
const cronHour = (path) => {
  const [minute, hour] = /cron: '(\d+) (\d+) /.exec(fromRepository(path))?.slice(1) ?? [];
  return `${hour.padStart(2, '0')}:${minute.padStart(2, '0')} UTC`;
};
print({
  limits: {
    reactCap: WATCHDOGS.react.defaultCap,
    adapterCap: WATCHDOGS.adapters.defaultCap,
    installMinutes: numberIn(
      '.github/scripts/compatibility/container.ts',
      /INSTALL_TIMEOUT_MS = (\d+) \* 60_000/,
    ),
    testMinutes: numberIn(
      '.github/scripts/compatibility/container.ts',
      /TEST_TIMEOUT_MS = (\d+) \* 60_000/,
    ),
    coverage: numberIn('vitest.config.ts', /thresholds: \{\s*statements: (\d+)/),
    failureIssues: numberIn(
      '.github/scripts/compatibility/issues.ts',
      /MAX_NEW_FAILURE_ISSUES = (\d+)/,
    ),
    stopAfterMinutes: numberIn(
      '.github/workflows/adapter-compatibility.yml',
      /--stop-after-minutes (\d+)/,
    ),
    reactSchedule: cronHour('.github/workflows/react-compatibility.yml'),
    adapterSchedule: cronHour('.github/workflows/adapter-compatibility.yml'),
  },
});

// What was recorded once: the CI run, summed up as `gh run view` lists its jobs
const run = JSON.parse(recorded('ci-run-48867956004.json'));
const jobsOf = (prefix) => run.jobs.filter((job) => job.name.startsWith(`${prefix} (`));
const adapterJobsByLine = {};
for (const job of jobsOf('adapters')) {
  const line = /^adapters \((\S+) /.exec(job.name)?.[1] ?? '';
  adapterJobsByLine[line] = (adapterJobsByLine[line] ?? 0) + 1;
}
const summary = {
  id: /runs\/(\d+)/.exec(run.url)?.[1],
  conclusion: run.conclusion,
  event: run.event,
  commit: run.headSha.slice(0, 7),
  jobs: run.jobs.length,
  adapterJobs: jobsOf('adapters').length,
  adapterJobsPassed: jobsOf('adapters').every((job) => job.conclusion === 'success'),
  reactJobs: jobsOf('react').length,
  reactJobsPassed: jobsOf('react').every((job) => job.conclusion === 'success'),
  adapterJobsByLine,
};
print({ ciRun: summary });
// The same, as the article's terminal shows it
const passed = (isPassed) => (isPassed ? 'all success' : 'not all success');
const byLine = Object.entries(adapterJobsByLine).map(([line, count]) => `${line} ${count}`);
const rows = [];
for (let start = 0; start < byLine.length; start += 6)
  rows.push(`  ${byLine.slice(start, start + 6).join('    ')}`);
print({
  ciRunText: [
    `conclusion: ${summary.conclusion}    event: ${summary.event}    commit: ${summary.commit}`,
    `jobs: ${summary.jobs}    adapters (...) jobs: ${summary.adapterJobs}, ${passed(summary.adapterJobsPassed)}    react (...) jobs: ${summary.reactJobs}, ${passed(summary.reactJobsPassed)}`,
    ...rows,
  ],
});

// What was recorded once: the replay of Zustand releases, one row per release
const sweep = [];
for (const row of recorded('zustand-sweep.txt').split('\n')) {
  const cells =
    /^(\d+\.\d+\.\d+)( \(excluded\))? \| (yes|no) \| .*?\| (\d+) passed \| (\d+) skipped \((\d+)\) \| \w+ \((\d+)\)$/.exec(
      row,
    );
  const files = /\| (?:\d+ failed \| )?(\d+) passed(?: \| \d+ skipped)? \((\d+)\) \|/.exec(row);
  if (cells === null || files === null) continue;
  sweep.push({
    version: cells[1],
    isExcluded: cells[2] !== undefined,
    isPinned: cells[3] === 'yes',
    filesPassed: Number(files[1]),
    files: Number(files[2]),
    passed: Number(cells[4]),
    skipped: Number(cells[5]),
    tests: Number(cells[6]),
    exit: Number(cells[7]),
  });
}
print({ sweep });

// What was recorded once: the planner asked of npm, and the versions npm lists for react
const plan = recorded('plan.txt');
print({
  plan: {
    inSeries: Number(/in-series on the registry now: (\d+)/.exec(plan)?.[1]),
    nothingNew: !/^\s{2}.+: (?!\(nothing new\)).+$/m.test(
      plan.slice(plan.indexOf('What one scheduled run')),
    ),
  },
});
print({
  reactOnNpm: JSON.parse(
    recorded('react-versions.txt').slice(recorded('react-versions.txt').indexOf('{')),
  ),
});
