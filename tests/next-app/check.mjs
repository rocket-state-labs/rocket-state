/**
 * Builds a Next.js App Router app against the packed `rocket-state` tarball and checks,
 * in a real browser, what `docs/learn/react/server-rendering.md` promises.
 * Run it from the repository root: `pnpm test:next`.
 *
 * The app is built and checked twice: as it is, and with the React Compiler switched on.
 */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { readdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { detectChromePath, launchChrome } from '../../benchmarks/krausest/lib/chrome.mjs';

const appFolder = import.meta.dirname;
const repositoryFolder = resolve(appFolder, '../..');
const nextCommand = resolve(appFolder, 'node_modules/next/dist/bin/next');

function run(command, commandArguments, folder, extraEnvironment = {}) {
  execFileSync(command, commandArguments, {
    cwd: folder,
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, ...extraEnvironment },
  });
}

/** Packs the freshly built library and installs it into the app, like `npm install rocket-state`. */
function installPackedLibrary() {
  const { version } = JSON.parse(readFileSync(resolve(repositoryFolder, 'package.json'), 'utf8'));
  // `pnpm gates` has just built dist/ and passes --skip-build, so that nothing else
  // reading dist/ at the same moment finds it being emptied
  if (!process.argv.includes('--skip-build')) {
    run('pnpm', ['build'], repositoryFolder);
  }
  run('pnpm', ['pack', '--pack-destination', appFolder], repositoryFolder);
  renameSync(
    resolve(appFolder, `rocket-state-${version}.tgz`),
    resolve(appFolder, 'rocket-state.tgz'),
  );
  // Without this, an earlier install of a tarball with the same name could be reused
  rmSync(resolve(appFolder, 'node_modules/rocket-state'), { recursive: true, force: true });
  run('pnpm', ['install', '--no-lockfile', '--ignore-workspace'], appFolder);

  for (const builtFile of ['dist/index.js', 'dist/react/index.js']) {
    assert.equal(
      readFileSync(resolve(appFolder, 'node_modules/rocket-state', builtFile), 'utf8'),
      readFileSync(resolve(repositoryFolder, builtFile), 'utf8'),
      `the app must run the build that was just made (${builtFile})`,
    );
  }
}

function findFreePort() {
  return new Promise((resolvePort) => {
    const probe = createServer();
    probe.listen(0, () => {
      const { port } = probe.address();
      probe.close(() => resolvePort(port));
    });
  });
}

async function startServer(port) {
  const serverOutput = [];
  const server = spawn(process.execPath, [nextCommand, 'start', '-p', String(port)], {
    cwd: appFolder,
  });
  server.stdout.on('data', (chunk) => serverOutput.push(String(chunk)));
  server.stderr.on('data', (chunk) => serverOutput.push(String(chunk)));
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      await fetch(`http://127.0.0.1:${port}/`);
      return { server, serverOutput };
    } catch {
      await new Promise((resolveWait) => setTimeout(resolveWait, 100));
    }
  }
  server.kill();
  throw new Error(`next start did not answer on port ${port}:\n${serverOutput.join('')}`);
}

/**
 * What is left of a piece of HTML without its comments and its tags. Comments are taken out
 * until none is left: one pass over `<!<!-- a -->-- b -->` leaves `<!-- b -->`, a comment made
 * of what was around the one removed. (A comment may span lines, and ends at `-->` or at
 * `--!>`.) Tags are taken out the same way, which the code scanner asks for; for this pattern
 * the second pass finds nothing, because a `<` that one pass leaves has no `>` after it.
 */
function textOf(html) {
  let remaining = html;
  let before;
  do {
    before = remaining;
    remaining = remaining.replace(/<!--[\s\S]*?--!?>/g, '');
  } while (remaining !== before);
  do {
    before = remaining;
    remaining = remaining.replace(/<[^>]+>/g, '');
  } while (remaining !== before);
  return remaining;
}

/** The text inside the element with this id, without React's comment markers. */
function readServerText(html, elementId) {
  const match = new RegExp(`id="${elementId}"[^>]*>(.*?)</(?:p|span|ul)>`, 's').exec(html);
  assert.ok(match, `the server HTML has no #${elementId}`);
  return textOf(match[1]);
}

async function checkServerHtml(origin) {
  // Two requests at once, for two different users
  const [adaHtml, graceHtml] = await Promise.all(
    ['ada', 'grace'].map((user) =>
      fetch(`${origin}/?user=${user}`).then((response) => response.text()),
    ),
  );

  // A Server Component reads pods and uses the non-React entry points
  assert.equal(readServerText(adaHtml, 'server-read'), 'Ada / 2 checks / 0 launches');
  assert.equal(readServerText(adaHtml, 'server-greeting'), 'Welcome aboard, ada');
  assert.equal(readServerText(graceHtml, 'server-greeting'), 'Welcome aboard, grace');
  // A module-level async pod with initialArgs fetched on the server by itself
  assert.equal(readServerText(adaHtml, 'server-guidance'), 'Guidance go');
  // enable() on a server finds no extension and does nothing
  assert.equal(readServerText(adaHtml, 'server-devtools'), 'false');
  // A global pod hydrated in an effect keeps its initial value in the server HTML
  assert.equal(readServerText(adaHtml, 'rocket-count'), '0');

  // Per-request state through usePod() and context: each request has its own pod
  assert.equal(readServerText(adaHtml, 'profile-name'), 'ada');
  assert.equal(readServerText(graceHtml, 'profile-name'), 'grace');

  // Client components render the pods' values into the server HTML
  assert.equal(readServerText(adaHtml, 'fuel'), '100');
  assert.equal(readServerText(adaHtml, 'ready'), 'ready');
  assert.equal(readServerText(adaHtml, 'commander'), 'Ada');
  assert.equal(readServerText(adaHtml, 'check-count'), '2 checks');
  assert.equal(readServerText(adaHtml, 'checks'), 'FuelEngines');
  assert.equal(readServerText(adaHtml, 'boost'), '1');
  assert.equal(readServerText(adaHtml, 'steps'), '0');
  // useAsyncPod() fetches nothing on a server, and useSatellite() never starts there
  assert.equal(readServerText(adaHtml, 'weather'), 'Loading weather');
  assert.equal(readServerText(adaHtml, 'effect-runs'), '0');
}

async function checkMisuse(origin, serverOutput) {
  const response = await fetch(`${origin}/misuse`);
  assert.equal(
    response.status,
    500,
    'rocket-state/react in a Server Component must fail the request',
  );
  // A TypeError that names useRef; the bundler writes the call as `(0, h.useRef)` or `h.useRef`
  assert.match(serverOutput.join(''), /TypeError: .*\buseRef\)? is not a function/);
}

async function checkInBrowser(browser, origin) {
  const page = await browser.newPage();
  const problems = [];
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warn') {
      problems.push(message.text());
    }
  });
  page.on('pageerror', (error) => problems.push(String(error)));

  const readText = (selector) => page.$eval(selector, (element) => element.textContent);
  const click = async (selector) => {
    await page.click(selector);
    // Two frames: React has committed whatever the click caused
    await page.evaluate(
      () =>
        new Promise((resolveFrame) =>
          requestAnimationFrame(() => requestAnimationFrame(resolveFrame)),
        ),
    );
  };

  await page.goto(`${origin}/?user=ada`, { waitUntil: 'networkidle0' });

  // After hydration: the fetch on mount has finished and the satellite has run once
  await page.waitForFunction(
    () => document.querySelector('#weather')?.textContent === 'Clear skies over Kourou',
  );
  assert.equal(await readText('#effect-runs'), '1');
  // .hydrate() in an effect filled the global pod in the browser only
  assert.equal(await readText('#rocket-count'), '2');

  await click('#burn');
  assert.equal(await readText('#fuel'), '40');
  assert.equal(await readText('#ready'), 'hold');
  assert.equal(await readText('#effect-runs'), '2');

  await click('#rename');
  assert.equal(await readText('#commander'), 'Grace');

  await click('#add-check');
  assert.equal(await readText('#checks'), 'FuelEnginesWeather');
  assert.equal(await readText('#check-count'), '3 checks');

  await click('#launch');
  assert.equal(await readText('#launches'), '1');

  // useSyncedPod() follows useState, and useReducerPod() calls the latest render's reducer
  await click('#boost-up');
  assert.equal(await readText('#boost'), '5');
  await click('#step');
  assert.equal(await readText('#steps'), '5');

  await click('#upgrade');
  assert.equal(await readText('#profile-plan'), 'pro');

  assert.deepEqual(problems, [], 'no console errors, warnings or hydration mismatches');
  await page.close();
}

/**
 * How often the built client code checks the compiler's "nothing cached yet" marker.
 * React itself mentions it once; components rewritten by the compiler add more.
 */
function countCompilerMarkers() {
  const chunksFolder = resolve(appFolder, '.next/static/chunks');
  return readdirSync(chunksFolder, { recursive: true })
    .filter((fileName) => String(fileName).endsWith('.js'))
    .map((fileName) => readFileSync(resolve(chunksFolder, String(fileName)), 'utf8'))
    .reduce((total, code) => total + code.split('memo_cache_sentinel').length - 1, 0);
}

async function checkBuild(browser, usesReactCompiler) {
  const label = usesReactCompiler ? 'with the React Compiler' : 'without the React Compiler';
  rmSync(resolve(appFolder, '.next'), { recursive: true, force: true });
  run(process.execPath, [nextCommand, 'build'], appFolder, {
    ROCKET_REACT_COMPILER: usesReactCompiler ? '1' : '0',
  });

  const port = await findFreePort();
  const origin = `http://127.0.0.1:${port}`;
  const { server, serverOutput } = await startServer(port);
  try {
    await checkServerHtml(origin);
    await checkInBrowser(browser, origin);
    // What the browser did never reached the pods of the server process
    await checkServerHtml(origin);
    await checkMisuse(origin, serverOutput);
  } finally {
    server.kill();
  }
  console.log(`Next.js App Router ${label}: build, server HTML, hydration and interaction OK`);
  return countCompilerMarkers();
}

installPackedLibrary();
const browser = await launchChrome({ chromePath: detectChromePath(), headful: false });
try {
  const markersWithoutCompiler = await checkBuild(browser, false);
  const markersWithCompiler = await checkBuild(browser, true);
  assert.ok(
    markersWithCompiler > markersWithoutCompiler,
    'the second build must really contain components rewritten by the React Compiler',
  );
} finally {
  await browser.close();
}
