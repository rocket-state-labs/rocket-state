// read-record.mjs: reads the compatibility engine's files, its record and its notes, and prints
// what the article quotes from them, one JSON object per line. It installs nothing and runs no
// release. The log of one scheduled run, read once from GitHub, is kept unchanged beside the
// article (recorded/) and read from there.
// Run from a checkout: node recipes/blog/what-testing-every-release-taught-us/read-record.mjs
import { readFileSync } from 'node:fs';
import { LINES } from '../../../.github/scripts/compatibility/lines.ts';
import { compareVersions } from '../../../.github/scripts/compatibility/versions.ts';

const fromRepository = (path) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
const print = (line) => console.log(JSON.stringify(line));
const verified = JSON.parse(fromRepository('compatibility/verified.json'));

/** A line's releases, recorded and left out, in the engine's order. */
const releasesOf = (line) =>
  [...Object.keys(verified[line.id] ?? {}), ...Object.keys(line.excluded)].sort(compareVersions);

// Every release left out, its reason, and the release the record holds next
const excluded = LINES.flatMap((line) =>
  Object.entries(line.excluded).map(([version, reason]) => {
    const all = releasesOf(line);
    const next = all
      .slice(all.indexOf(version) + 1)
      .find((candidate) => verified[line.id]?.[candidate] !== undefined);
    return { line: line.id, name: line.name, version, reason, nextRecorded: next ?? null };
  }),
);
print({ excluded });
const adapterLines = LINES.filter((line) => line.watchdog === 'adapters');
print({
  adapterReleases: adapterLines.reduce(
    (sum, line) => sum + Object.keys(verified[line.id] ?? {}).length,
    0,
  ),
});

// The record around two gaps: two releases either side of a run of releases left out
const around = (lineId, firstLeftOut) => {
  const line = LINES.find((candidate) => candidate.id === lineId) ?? LINES[0];
  const all = releasesOf(line);
  const start = all.indexOf(firstLeftOut);
  let end = start;
  while (line.excluded[all[end + 1]] !== undefined) end += 1;
  return all
    .slice(Math.max(0, start - 2), end + 3)
    .map((version) => ({ version, isRecorded: verified[lineId]?.[version] !== undefined }));
};
print({
  gaps: { valtio: around('valtio', '1.1.1'), 'tanstack-query': around('tanstack-query', '5.94.4') },
});

// What runs on every pull request, and how a run is capped
print({
  pinned: LINES.reduce((sum, line) => sum + line.pinned.length, 0),
  limits: {
    reactCap: Number(
      /CAP: \$\{\{ inputs\.cap \|\| '(\d+)' \}\}/.exec(
        fromRepository('.github/workflows/react-compatibility.yml'),
      )?.[1],
    ),
    adapterCap: Number(
      /CAP: \$\{\{ inputs\.cap \|\| '(\d+)' \}\}/.exec(
        fromRepository('.github/workflows/adapter-compatibility.yml'),
      )?.[1],
    ),
    stopAfterMinutes: Number(
      /--stop-after-minutes (\d+)/.exec(
        fromRepository('.github/workflows/react-compatibility.yml'),
      )?.[1],
    ),
    failureIssues: Number(
      /MAX_NEW_FAILURE_ISSUES = (\d+)/.exec(
        fromRepository('.github/scripts/compatibility/issues.ts'),
      )?.[1],
    ),
  },
});

// Where a cancelled fetch changed, as the comment above TanStack Query's line says
const supported = fromRepository('.github/scripts/compatibility/supported-versions.ts');
print({
  cancelled: {
    putBack: /(\d+\.\d+\.\d+): a cancelled fetch is put back/.exec(supported)?.[1],
    lastError: /\((\d+\.\d+\.\d+) is the last of those\)/.exec(supported)?.[1],
    insideCall: /from (\d+\.\d+\.\d+) that happens inside the cancelling call/.exec(supported)?.[1],
  },
});

// How many test files of the React run test the site, as the architecture notes count them
const siteTests = /and (\w+) files of it test the site/.exec(
  fromRepository('ARCHITECTURE.md'),
)?.[1];
print({ siteTests });

// Version order: the engine's against a plain sort
const sample = ['3.0.0-beta.9', '3.0.0', '3.0.0-alpha.35', '3.0.0-beta.48'];
print({ plainSort: [...sample].sort(), engineSort: [...sample].sort(compareVersions) });

// One scheduled run with nothing new: its selected lines, each job's own
const log = fromRepository(
  'docs/.vitepress/theme/blog/articles/what-testing-every-release-taught-us/recorded/ci-run-48891052755.txt',
);
const SELECTED = [
  /^Testing at most/,
  /^React: /,
  /^Artifact .* has been successfully uploaded!/,
  /^\d+ recorded as verified/,
  /^Nothing passed/,
];
const selected = [];
/** @type {Record<string, string[]>} */
const permissions = { 'test job': [], 'record job': [] };
for (const row of log.split('\n')) {
  const permission =
    /^(test new React releases|record React releases)\tUNKNOWN STEP\t\S+ (\w+: (?:read|write))$/.exec(
      row,
    );
  if (permission !== null)
    permissions[permission[1].startsWith('test') ? 'test job' : 'record job'].push(permission[2]);
  const parts = /^(test new React releases|record React releases)\tUNKNOWN STEP\t\S+ (.*)$/.exec(
    row,
  );
  if (parts === null || !SELECTED.some((pattern) => pattern.test(parts[2]))) continue;
  const job = parts[1].startsWith('test') ? 'test job' : 'record job';
  selected.push({ job, text: parts[2].replace(/ Artifact ID is \d+$/, '') });
}
print({ runId: /· (\d+)/.exec(log)?.[1], selected, permissions });
