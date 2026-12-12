// bench-rows.mjs: the rows of the stored benchmark this article quotes, for Rocket State and both
// lines of Legend-State, read from the benchmark's own result file
// (`benchmarks/krausest/results.json`, which `pnpm bench:report` writes). Nothing is measured here.
import { readFileSync } from 'node:fs';

const results = JSON.parse(
  readFileSync(new URL('../../../benchmarks/krausest/results.json', import.meta.url), 'utf8'),
);
const APPS = ['rocket-keyed', 'legend-keyed', 'legend-v3-keyed'];
const ROWS = [
  '01_run1k',
  '03_update10th1k',
  '04_select1k',
  '06_remove-one-1k',
  '07_create10k',
  '26_run-10k-memory',
];

console.log(`machine | ${results.metadata.machine.cpu}`);
for (const row of ROWS) {
  const means = APPS.map((app) => {
    const metric = results.apps[app][row];
    return (metric.durationMs ?? metric.heapMB).mean;
  });
  const first = results.apps[APPS[0]][row];
  const unit = first.heapMB === undefined ? 'ms' : 'MB';
  console.log(
    `${row} | ${first.name} | ${unit} | cpu ${first.cpuThrottling ?? 1} | ${means.join(' | ')}`,
  );
}
