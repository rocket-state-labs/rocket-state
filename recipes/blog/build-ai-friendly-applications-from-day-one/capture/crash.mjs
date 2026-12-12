// The runs "crash" and "crash-nohandler": an app whose timer throws, which nothing catches, run as
// a process of its own pointed at the session; then the agent's calls. The app's exit code is kept.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/**
 * @param {{ call: (tool: string, args?: object) => Promise<any>, settle: (ms?: number) => Promise<void> }} session
 * @param {string} app the crashing app, in crash/
 */
export async function crash(session, app) {
  const child = spawn(
    process.execPath,
    [fileURLToPath(new URL(`../crash/${app}`, import.meta.url))],
    {
      env: process.env,
      stdio: ['ignore', 'ignore', 'ignore'],
    },
  );
  const code = await new Promise((done) => child.on('exit', done));
  console.log(`the app exited with code ${code}`);
  await session.settle(500);
  await session.call('status');
  await session.call('list_events', { error: true });
}
