// reader-runs.mjs: runs the reader's script, run.mjs, as its own process for each library,
// against the server the capture started, with a short step, and prints how each ended.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const folder = fileURLToPath(new URL('.', import.meta.url));

for (const library of ['mobx', 'jotai', 'valtio']) {
  const run = spawnSync(process.execPath, ['run.mjs', library], {
    cwd: folder,
    encoding: 'utf8',
    env: { ...process.env, STEP_MS: '300' },
  });
  const steps = run.stdout.split('\n').filter((line) => line.startsWith('user: ')).length;
  console.log(`node run.mjs ${library}: ${steps} steps, exit code ${run.status}`);
}
