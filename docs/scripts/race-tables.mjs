// The README's race tables, shaped as the site shapes them, from the report the benchmark writes
// (benchmarks/comparison.json). This is the site's `components/raceTables.ts`, the formatting of
// `landing/bench/benchTables.ts` and that file's rule for which tests get a table, in plain
// JavaScript, because those files import the report through an alias of the site's build that
// Node does not know. Change them together.
//
// Which logo is whose is read from `benchTables.ts`, so a logo changed on the site changes here.
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const BENCH_TABLES_FILE = 'docs/.vitepress/theme/landing/bench/benchTables.ts';

/** The body of `const <name>... = { ... };` in a site file, its lines as `[key, value]`. */
function readObjectEntries(relativePath, name) {
  const source = readFileSync(join(repoRoot, relativePath), 'utf8');
  const found = source.match(new RegExp(`${name}\\b[^=]*=\\s*\\{([^}]*)\\}`));
  if (found === null) {
    throw new Error(
      `${relativePath} no longer has ${name}: change docs/scripts/race-tables.mjs with it`,
    );
  }
  return [...found[1].matchAll(/['"]?([\w-]+)['"]?\s*:\s*([^,\n]+)/g)].map((entry) => [
    entry[1],
    entry[2].trim(),
  ]);
}

/** Library id -> logo file under docs/public, as `landing/bench/benchTables.ts` says. */
const LOGOS = Object.fromEntries(
  readObjectEntries(BENCH_TABLES_FILE, 'LOGOS').map(([id, path]) => [
    id,
    path.replace(/['"]/g, ''),
  ]),
);

/** A measurement as the tables print it: three figures or so, never more than was measured. */
export function formatValue(value) {
  if (value < 10) {
    return value.toFixed(2);
  }
  if (value < 100) {
    return value.toFixed(1);
  }
  return value.toFixed(0);
}

/** A difference as a percentage, without its sign; under 2% with one decimal, as on the site. */
function formatPercent(share) {
  const percent = share * 100;
  const toTenths = Math.round(percent * 10) / 10;
  if (toTenths < 2) {
    // A difference the report measured is never printed as none
    return Math.max(0.1, toTenths).toFixed(1);
  }
  return Math.round(percent).toString();
}

/** "+1.4%" and "+12%" up to double, "2.6×" beyond it; "-8%" for one that took less. */
export function formatExtra(extra) {
  if (extra >= 1) {
    return `${(extra + 1).toFixed(1)}×`;
  }
  if (extra < 0) {
    return `-${formatPercent(-extra)}%`;
  }
  return `+${formatPercent(extra)}%`;
}

/** Sorted, with Rocket State in its place, and the word for first place only when it has it. */
function finishTable(table, contenders, bestWord) {
  // On equal figures Rocket State is listed first: it is the row the reader is looking for
  contenders.sort(
    (one, other) => one.value - other.value || Number(other.isRocket) - Number(one.isRocket),
  );
  return {
    ...table,
    contenders,
    longest: Math.max(...contenders.map((contender) => contender.value)),
    bestWord: contenders[0]?.isRocket ? bestWord : '',
    hasTie: contenders.some((contender) => contender.isTied),
  };
}

/** The verdicts, from Rocket State's side, with which a test gets a table, as on the home page. */
const LEADING_VERDICTS = new Set(['ahead', 'tied']);

/**
 * One test of the benchmark, every library on it. As on the home page, a test gets a table
 * only while Rocket State is ahead of, or level with, every library the report measured: it
 * is `undefined` otherwise, and when the report has no such test.
 */
export function buildLeadingTable(comparison, metricId, title) {
  const metric = comparison.metrics.find((other) => other.id === metricId);
  if (metric?.rocket === undefined) {
    return undefined;
  }
  const results = Object.values(metric.libraries);
  if (!results.every((library) => LEADING_VERDICTS.has(library.result?.verdict))) {
    return undefined;
  }
  const ours = metric.rocket.mean;
  const contenders = comparison.libraries.flatMap((library) => {
    const measured = metric.libraries[library.id];
    if (measured?.stat === undefined) {
      return [];
    }
    const value = measured.stat.mean;
    return [
      {
        id: library.id,
        name: library.label,
        logo: LOGOS[library.id],
        isRocket: false,
        value,
        extra: value / ours - 1,
        // The report's verdict, never worked out from the figures
        isTied: measured.result?.verdict === 'tied',
      },
    ];
  });
  contenders.push({
    id: comparison.rocket.id,
    name: comparison.rocket.label,
    isRocket: true,
    value: ours,
    extra: 0,
    isTied: false,
  });
  const isLight = metric.kind === 'memory' || metric.kind === 'size';
  return finishTable(
    { id: metric.id, title, unit: metric.unit, cpuSlowdown: metric.cpuThrottling },
    contenders,
    isLight ? 'lightest' : 'fastest',
  );
}

/** What a row says in its last column, as `BenchRace.vue` decides it. */
export function extraLabel(table, contender) {
  if (contender.isRocket) {
    return table.hasTie ? 'tie' : table.bestWord;
  }
  if (contender.isTied) {
    return 'tie';
  }
  // One that took less shows its figure, which says it
  if (contender.extra < 0) {
    return '';
  }
  return formatExtra(contender.extra);
}

/** The caption beside a table's title: its unit, and the CPU slowdown where there was one. */
export function unitCaption(table) {
  return table.cpuSlowdown > 1 ? `${table.unit}, CPU slowed ${table.cpuSlowdown}×` : table.unit;
}
