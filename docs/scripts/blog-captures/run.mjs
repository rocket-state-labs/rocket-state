// One run of an article's scenario, in a process of its own (an app enables one MCP session per
// program): starts the server, points the app at it, lets the scenario's script make its calls,
// and writes what happened as JSON. `capture-blog.mjs` starts it once per run.
//
//   node docs/scripts/blog-captures/run.mjs <slug> <run> <output file>
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { repoRoot, startSession } from './session.mjs';

const [slug, runName, outputFile] = process.argv.slice(2);

const session = await startSession();

// The apps turn the session on with no port, as a reader writes it: what they send to the default
// port reaches this run's server (`default-port.mjs`), here and in every Node process the run
// starts, which is handed the port in ROCKET_STATE_PORT
process.env.ROCKET_STATE_PORT = String(session.port);
const defaultPort = new URL('default-port.mjs', import.meta.url).href;
process.env.NODE_OPTIONS = `${process.env.NODE_OPTIONS ?? ''} --import=${defaultPort}`.trim();
await import(defaultPort);

const scenario = await import(pathToFileURL(join(repoRoot, 'docs/scripts/blog-captures', `${slug}.mjs`)).href);
const run = scenario.runs.find((candidate) => candidate.name === runName);

// What the app's "screen" prints is kept, in order, as the reader's terminal shows it
const screen = [];
const print = console.log;
console.log = (...parts) => {
  screen.push(parts.join(' '));
};
const startApp = () => import(pathToFileURL(join(repoRoot, run.app)).href);

try {
  await scenario.drive(session, startApp);
} finally {
  console.log = print;
}
const record = { name: runName, app: run.app, screen, calls: [] };
for (const entry of session.end()) {
  if (entry.kind === 'call') record.calls.push({ tool: entry.tool, args: entry.args, result: entry.result });
}
writeFileSync(outputFile, JSON.stringify({ record, server: session.serverInfo }));
process.exit(0);
