// Captures what the MCP server built from this repository really returns when an article's
// scenario is played, and writes it beside the article's drawings, where its visuals, its
// figures and its quoted output read it:
//
//   docs/.vitepress/theme/blog/articles/<slug>/captured/capture.json   every run: what the app's
//       screen printed and every tool call with what it returned, and what it was captured with
//   docs/.vitepress/theme/blog/articles/<slug>/captured/<snippet>       what the article quotes
//
// An article's scenario is docs/scripts/blog-captures/<slug>.mjs: its runs (an app in recipes/
// each) and the calls the agent's side makes. Each run is its own process, so each app has the
// one MCP session a program may have. The server is dist/cli.js: run `pnpm build` first.
//
//   pnpm docs:blog-captures                 every article that has a scenario
//   pnpm docs:blog-captures <slug> ...      those articles
//
// Ids, times and cursors are kept as the server returned them: an article reads every figure it
// shows from the capture, so a new capture changes the text and the drawings together, and
// `pnpm docs:check` fails while a capture is missing or was made with another release.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { machinePathIn, repoRoot, withoutMachinePaths } from './blog-captures/session.mjs';
import { releaseOfSource } from './blog-release.mjs';

const scenariosDir = join(repoRoot, 'docs/scripts/blog-captures');
const articlesDir = join(repoRoot, 'docs/.vitepress/theme/blog/articles');
const ownFiles = new Set(['session.mjs', 'run.mjs', 'default-port.mjs']);

const requested = process.argv.slice(2);
const available = readdirSync(scenariosDir)
  .filter((name) => name.endsWith('.mjs') && !ownFiles.has(name))
  .map((name) => name.replace(/\.mjs$/, ''));
const slugs = requested.length > 0 ? requested : available;

function versionOf(packageName) {
  return JSON.parse(readFileSync(join(repoRoot, 'node_modules', packageName, 'package.json'), 'utf8')).version;
}

// The newest release tag whose src/ is this one (package.json's version is the series' first)
const release = releaseOfSource();
const commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: repoRoot, encoding: 'utf8' }).trim();

for (const slug of slugs) {
  if (!available.includes(slug)) throw new Error(`No scenario is written for "${slug}" (docs/scripts/blog-captures/${slug}.mjs)`);
  const scenario = await import(pathToFileURL(join(scenariosDir, `${slug}.mjs`)).href);
  const scratch = mkdtempSync(join(tmpdir(), 'rocket-blog-capture-'));
  const runs = {};
  let server;
  for (const run of scenario.runs) {
    const outputFile = join(scratch, `${run.name}.json`);
    const child = spawnSync(process.execPath, [join(scenariosDir, 'run.mjs'), slug, run.name, outputFile], {
      cwd: repoRoot,
      stdio: 'inherit',
      // The apps report in development, as a reader runs them
      env: { ...process.env, NODE_ENV: 'development' },
    });
    if (child.status !== 0) throw new Error(`The run "${run.name}" of ${slug} failed`);
    // Read through `withoutMachinePaths`: what is committed names no folder of this machine
    const output = JSON.parse(withoutMachinePaths(readFileSync(outputFile, 'utf8')));
    runs[run.name] = output.record;
    server = output.server;
  }
  const capturedWith = {
    release,
    server: `${server.name} ${server.version}`,
    commit,
    node: process.version.replace(/^v/, ''),
    libraries: Object.fromEntries(scenario.libraries.map((name) => [name, versionOf(name)])),
  };
  const folder = join(articlesDir, slug, 'captured');
  const files = { 'capture.json': `${JSON.stringify({ article: slug, capturedWith, runs }, null, 2)}\n` };
  for (const record of Object.values(runs)) {
    for (const [name, text] of Object.entries(scenario.snippets(record))) files[name] = withoutMachinePaths(text);
  }
  for (const [name, text] of Object.entries(files)) {
    const found = machinePathIn(text);
    if (found !== undefined) throw new Error(`The capture of ${slug} would commit a folder of a machine in ${name}: ${found}`);
  }
  mkdirSync(folder, { recursive: true });
  for (const [name, text] of Object.entries(files)) writeFileSync(join(folder, name), text);
  console.log(`Captured ${slug}: ${Object.keys(runs).join(', ')}, with ${capturedWith.server} (${commit})`);
}
