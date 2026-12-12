// coupon-tests.mjs: runs coupon.test.jsx against the checkout with the bug, then against the
// fixed one, and prints what Node's test runner printed. Stack lines are left out: they name
// folders of the machine that ran them.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const folder = fileURLToPath(new URL('.', import.meta.url));

for (const checkout of ['./Checkout.jsx', './CheckoutFixed.jsx']) {
  // (The page is made before the JSX hook is registered: jsdom's modules load without it)
  const options = [
    '--import',
    './page.mjs',
    '--import',
    './jsx.mjs',
    '--test',
    '--test-reporter=spec',
  ];
  console.log(`$ CHECKOUT=${checkout} node ${options.join(' ')} coupon.test.jsx`);
  const run = spawnSync(process.execPath, [...options, 'coupon.test.jsx'], {
    cwd: folder,
    encoding: 'utf8',
    env: { ...process.env, CHECKOUT: checkout, NODE_ENV: 'test' },
  });
  const printed = `${run.stdout}${run.stderr}`.split('\n');
  for (const line of printed) {
    if (line.trim() === '' || /^\s+at /.test(line) || line.includes(folder)) continue;
    console.log(line);
  }
}
