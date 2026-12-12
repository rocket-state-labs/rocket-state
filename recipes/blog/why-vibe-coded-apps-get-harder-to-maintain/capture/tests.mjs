// The run "tests": the checkout's tests with Node's own runner, on the shop before the repair and
// after it. What the runner printed is kept as the capture's screen, each run after a heading.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const folder = fileURLToPath(new URL('..', import.meta.url));

function runTests(shop, files) {
  const run = spawnSync(process.execPath, ['--test', '--test-reporter=spec', ...files], {
    cwd: folder,
    encoding: 'utf8',
    env: { ...process.env, SHOP: shop, NO_COLOR: '1' },
  });
  return `${run.stdout}${run.stderr}`.split('\n');
}

export async function play() {
  console.log('# SHOP=./shop-before.mjs node --test shop.test.mjs');
  for (const line of runTests('./shop-before.mjs', ['shop.test.mjs'])) console.log(line);
  console.log('# SHOP=./shop-after.mjs node --test shop.test.mjs order-summary.test.mjs');
  for (const line of runTests('./shop-after.mjs', ['shop.test.mjs', 'order-summary.test.mjs']))
    console.log(line);
}
