// Draws the README's benchmark picture as the site draws its benchmarks, as race tables, from
// the measured results:
//
//   benchmarks/comparison.json   (written by benchmarks/generate-report.mjs)
//
//   node docs/scripts/build-readme-charts.mjs -> docs/public/readme/races-speed-{light,dark}.svg
//
// Up to four tests, two to a row. As on the home page, a test is drawn only while Rocket State
// is ahead of, or level with, every library on it: the first four of `SPEED_TESTS` that are
// make the picture, and with none there is no picture. A tie is the report's verdict, never
// worked out from the figures. Every number is the report's, formatted as the site does.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readColors } from './race-look.mjs';
import { drawRaceSheet } from './race-svg.mjs';
import { buildLeadingTable, extraLabel, formatValue, unitCaption } from './race-tables.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const outDir = join(repoRoot, 'docs/public/readme');
const reportPath = join(repoRoot, 'benchmarks/comparison.json');

const WIDTH = 880;
const NAME = 'races-speed';
const THEMES = ['light', 'dark'];
const MOST_TABLES = 4;

/** The tests the picture may show, in its order, named as `docs/why/speed.md` names them. */
const SPEED_TESTS = [
  ['04_select1k', 'Select one row of 1,000'],
  ['03_update10th1k', 'Update every 10th row of 1,000'],
  ['05_swap1k', 'Swap two rows of 1,000'],
  ['01_run1k', 'Create 1,000 rows'],
  ['06_remove-one-1k', 'Remove one row of 1,000'],
  ['02_replace1k', 'Replace all 1,000 rows'],
  ['08_append1k', 'Append 1,000 rows to 1,000'],
  ['09_clear1k', 'Clear 1,000 rows'],
  ['07_create10k', 'Create 10,000 rows'],
];

/** The table in words, for a reader who cannot see the picture. */
function describe(table) {
  const rows = table.contenders.map((contender) => {
    const label = extraLabel(table, contender);
    const figure = `${contender.name} ${formatValue(contender.value)}`;
    return label === '' ? figure : `${figure} (${label})`;
  });
  return `${table.title}, ${unitCaption(table)}, lower is better: ${rows.join('; ')}`;
}

/** A picture from an earlier report must not stay behind when this one has nothing to show. */
function removeOldPictures() {
  for (const theme of THEMES) {
    rmSync(join(outDir, `${NAME}-${theme}.svg`), { force: true });
  }
}

if (!existsSync(reportPath)) {
  console.log('benchmarks/comparison.json is missing: run `pnpm bench:report` first.');
} else {
  const comparison = JSON.parse(readFileSync(reportPath, 'utf8'));
  mkdirSync(outDir, { recursive: true });
  const tables = SPEED_TESTS.flatMap(([metricId, title]) => {
    const table = buildLeadingTable(comparison, metricId, title);
    return table === undefined ? [] : [table];
  }).slice(0, MOST_TABLES);
  if (tables.length === 0) {
    removeOldPictures();
    console.log(
      `${NAME}: no test in the report is led or tied by Rocket State: no picture written.`,
    );
  } else {
    const title = tables.map(describe).join('. ');
    for (const theme of THEMES) {
      const colors = readColors(theme);
      const svg = await drawRaceSheet({ tables, columns: 2, width: WIDTH, title, colors });
      writeFileSync(join(outDir, `${NAME}-${theme}.svg`), svg);
      const size = (Buffer.byteLength(svg) / 1024).toFixed(1);
      console.log(
        `${NAME}-${theme}.svg: ${tables.map((table) => table.id).join(', ')}; ${size} KB`,
      );
    }
  }
}
