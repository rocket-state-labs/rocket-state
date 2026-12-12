// The run "tests": the slice's tests with Node's own runner (register.mjs lets Node load the
// TypeScript). What the runner printed is kept as the capture's screen.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const folder = fileURLToPath(new URL('..', import.meta.url));

export async function play() {
  const run = spawnSync(
    process.execPath,
    ['--import', './register.mjs', '--test', '--test-reporter=spec', 'tests/shop.spec.ts'],
    { cwd: folder, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } },
  );
  for (const line of `${run.stdout}${run.stderr}`.split('\n')) console.log(line);
}
