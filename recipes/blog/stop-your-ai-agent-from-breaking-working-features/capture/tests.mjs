// The run "tests": the same test file, run with Node's own runner in each version of the cart, and
// the size of the coupon change as git counts it. What they printed is kept as the capture's screen,
// each part after a heading.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const folder = fileURLToPath(new URL('..', import.meta.url));
const run = (command, args, cwd = folder) => {
  const result = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1' },
  });
  return `${result.stdout}${result.stderr}`.split('\n');
};

export async function play() {
  for (const version of ['before', 'after', 'fixed', 'control']) {
    console.log(`# tests in ${version}`);
    for (const line of run(
      process.execPath,
      ['--test', '--test-reporter=spec', 'cart.test.mjs'],
      `${folder}${version}`,
    ))
      console.log(line);
  }
  for (const [from, to] of [
    ['before', 'after'],
    ['after', 'fixed'],
  ]) {
    console.log(`# git diff ${from} ${to}`);
    for (const line of run('git', [
      'diff',
      '--no-index',
      '--unified=1',
      `${from}/cart.mjs`,
      `${to}/cart.mjs`,
    ]))
      console.log(line);
  }
  console.log('# git diff --numstat before after');
  for (const line of run('git', [
    'diff',
    '--no-index',
    '--numstat',
    'before/cart.mjs',
    'after/cart.mjs',
  ]))
    console.log(line);
}
