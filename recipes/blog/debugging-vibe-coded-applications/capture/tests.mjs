// The run "tests": the shop's two tests with Node's own runner, against the shop before the fix
// and after it. What the runner printed is kept as the capture's screen, each run after a heading.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const folder = fileURLToPath(new URL('..', import.meta.url));

function runTests(shop) {
  const run = spawnSync(
    process.execPath,
    ['--import', './register.mjs', '--test', '--test-reporter=spec', 'shop.spec.tsx'],
    {
      cwd: folder,
      encoding: 'utf8',
      env: { ...process.env, SHOP: shop, NO_COLOR: '1' },
    },
  );
  return `${run.stdout}${run.stderr}`.split('\n');
}

export async function play() {
  for (const [name, shop] of [
    ['before the fix', './Shop.before.tsx'],
    ['after the fix', './Shop.tsx'],
  ]) {
    console.log(`# ${name}`);
    for (const line of runTests(shop)) console.log(line);
  }
}
