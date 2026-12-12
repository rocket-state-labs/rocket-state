// The run "tests": the cart's tests and the Zustand cart's tests, with Node's own runner (Node
// runs the TypeScript itself). What the runner printed is kept as the capture's screen.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const folder = fileURLToPath(new URL('..', import.meta.url));

export async function play() {
  for (const file of ['src/cart/state.spec.ts', 'zustand/cartStore.spec.ts']) {
    console.log(`# node --test ${file}`);
    const run = spawnSync(process.execPath, ['--test', '--test-reporter=spec', file], {
      cwd: folder,
      encoding: 'utf8',
      env: { ...process.env, NO_COLOR: '1' },
    });
    for (const line of run.stdout.split('\n')) console.log(line);
  }
}
