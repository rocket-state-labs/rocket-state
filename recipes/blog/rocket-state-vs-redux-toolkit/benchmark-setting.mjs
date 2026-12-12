// benchmark-setting.mjs: where the stored benchmark ran, read from its own result file
// (`benchmarks/krausest/results.json`, which `pnpm bench:report` writes): the machine and the
// versions of the libraries this article compares. Nothing is measured here.
import { readFileSync } from 'node:fs';

const results = JSON.parse(
  readFileSync(new URL('../../../benchmarks/krausest/results.json', import.meta.url), 'utf8'),
);
const { machine, versions } = results.metadata;
console.log(`machine | ${machine.cpu} (${machine.cores} cores, ${machine.memoryGB} GB)`);
console.log(`@reduxjs/toolkit | ${versions['@reduxjs/toolkit']}`);
console.log(`react-redux | ${versions['react-redux']}`);
console.log(`rocket-state | ${versions['rocket-state']}`);
