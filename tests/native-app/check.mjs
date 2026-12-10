/**
 * Checks the packed `rocket-state` tarball in a React Native app (Expo), which is what
 * `docs/learn/install.md` and the README promise works.
 * Run it from the repository root: `pnpm test:native`.
 *
 * Without a device it checks three things:
 *  1. the checks of `engineChecks.js` pass in Node (so a failure on a device is the
 *     device's engine, not the check);
 *  2. Metro, React Native's bundler, finds every entry point of the package through
 *     its `exports` map and bundles the app for iOS and Android;
 *  3. the Hermes compiler turns both bundles into bytecode, and the library is in them.
 *
 * `pnpm test:native -- --device` goes on to run the app in the iOS Simulator (Expo Go,
 * on Hermes) and waits for the results the app sends back: every check of
 * `engineChecks.js`, the renderer checks of `App.js`, and one that reports to the built
 * `rocket-state mcp` command through `enable({ mcp })` and reads the report back. That needs a Mac with Xcode,
 * and takes a minute or two the first time (Expo installs Expo Go on the simulator).
 */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { readdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const appFolder = import.meta.dirname;
const repositoryFolder = resolve(appFolder, '../..');
const expoCommand = resolve(appFolder, 'node_modules/expo/bin/cli');
const exportFolder = resolve(appFolder, '.export');
const quietEnvironment = { ...process.env, EXPO_NO_TELEMETRY: '1', CI: '1' };

/** Strings that only Rocket State's own code contains: one per entry point the app imports. */
const LIBRARY_MARKERS = [
  'Rocket State: use .set() to change a pod',
  'Rocket State: dispatch() takes a function',
  '__REDUX_DEVTOOLS_EXTENSION__',
];

function run(command, commandArguments, folder, environment = process.env) {
  execFileSync(command, commandArguments, {
    cwd: folder,
    stdio: ['ignore', 'ignore', 'inherit'],
    env: environment,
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

function assertAllPassed(results, where) {
  const failed = results.filter((result) => !result.passed);
  assert.deepEqual(
    failed.map((result) => `${result.name}: ${result.detail}`),
    [],
    `checks that failed ${where}`,
  );
}

async function checkInNode() {
  const { runEngineChecks } = await import(
    pathToFileURL(resolve(appFolder, 'engineChecks.js')).href
  );
  const results = await runEngineChecks();
  assertAllPassed(results, 'in Node');
  console.log(`React Native app: its ${results.length} engine checks pass in Node`);
  return results.length;
}

function checkBundle(platform) {
  rmSync(exportFolder, { recursive: true, force: true });
  run(
    process.execPath,
    [expoCommand, 'export', '--platform', platform, '--output-dir', exportFolder],
    appFolder,
    quietEnvironment,
  );
  const bundleFolder = resolve(exportFolder, '_expo/static/js', platform);
  const bytecodeFiles = readdirSync(bundleFolder).filter((fileName) => fileName.endsWith('.hbc'));
  assert.equal(bytecodeFiles.length, 1, `one Hermes bytecode bundle for ${platform}`);
  const bytecode = readFileSync(resolve(bundleFolder, bytecodeFiles[0]));
  for (const marker of LIBRARY_MARKERS) {
    assert.ok(bytecode.includes(marker), `the ${platform} bundle contains "${marker}"`);
  }
  rmSync(exportFolder, { recursive: true, force: true });
  console.log(
    `React Native app: Metro bundled it for ${platform} and Hermes compiled it ` +
      `(${Math.round(bytecode.length / 1024)} kB of bytecode, with the library in it)`,
  );
}

/**
 * Listens on a free port for the results the app sends. Resolves, once it listens,
 * with the port and with a promise of the results (rejected when none came in time).
 */
function startReportServer(minutesToWait) {
  return new Promise((resolveServer) => {
    let resolveReport;
    let rejectReport;
    const report = new Promise((resolve, reject) => {
      resolveReport = resolve;
      rejectReport = reject;
    });
    const server = createServer((request, response) => {
      let body = '';
      request.on('data', (chunk) => (body += chunk));
      request.on('end', () => {
        response.writeHead(204).end();
        if (request.method === 'POST') {
          server.close();
          clearTimeout(deadline);
          resolveReport(JSON.parse(body));
        }
      });
    });
    const deadline = setTimeout(
      () => {
        server.close();
        rejectReport(new Error(`the app sent no results within ${minutesToWait} minutes`));
      },
      minutesToWait * 60 * 1000,
    );
    server.listen(0, '127.0.0.1', () => {
      resolveServer({ port: server.address().port, report });
    });
  });
}

/** The app Expo runs this one in. Left open, it would go on showing the run before this one. */
function closeExpoGo() {
  try {
    execFileSync('xcrun', ['simctl', 'terminate', 'booted', 'host.exp.Exponent'], {
      stdio: 'ignore',
    });
  } catch {
    // No simulator is booted yet, or Expo Go is not running on it: nothing to close
  }
}

/** Starts the built `rocket-state mcp` command on a free port, and resolves with the port it says it took. */
function startBuiltMcpServer() {
  const server = spawn(
    process.execPath,
    [resolve(repositoryFolder, 'dist/cli.js'), 'mcp', '--port', '0', '--no-stdio'],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );
  return new Promise((resolveServer, rejectServer) => {
    let said = '';
    server.stderr.on('data', (chunk) => {
      said += chunk;
      const port = /listening on http:\/\/127\.0\.0\.1:(\d+)/.exec(said)?.[1];
      if (port !== undefined) {
        resolveServer({ server, port: Number(port) });
      }
    });
    server.on('exit', () => rejectServer(new Error(`rocket-state mcp stopped: ${said}`)));
  });
}

async function checkOnDevice(expectedEngineChecks) {
  const { port, report } = await startReportServer(8);
  const mcp = await startBuiltMcpServer();
  closeExpoGo();
  // The simulator shares this machine's network, so the app reaches the server at localhost.
  // (No `CI` here: Expo may have to ask before it installs Expo Go on the simulator.)
  const expo = spawn(process.execPath, [expoCommand, 'start', '--ios', '--clear'], {
    cwd: appFolder,
    stdio: ['ignore', 'ignore', 'inherit'],
    env: {
      ...process.env,
      EXPO_NO_TELEMETRY: '1',
      EXPO_PUBLIC_REPORT_URL: `http://127.0.0.1:${port}/report`,
      // The app reports to this server through enable({ mcp }) and reads it back
      EXPO_PUBLIC_MCP_PORT: String(mcp.port),
    },
  });
  try {
    const { engine, results } = await report;
    assert.ok(engine.startsWith('Hermes'), `the app ran on Hermes (it says: ${engine})`);
    assert.ok(
      results.length > expectedEngineChecks,
      'the app ran the renderer checks on top of the engine checks',
    );
    assertAllPassed(results, 'in the app');
    assert.ok(
      results.some((result) => result.name.includes('MCP server')),
      'the app checked that it can report to the MCP server',
    );
    console.log(
      `React Native app on ${engine}: all ${results.length} checks pass in the iOS Simulator`,
    );
  } finally {
    expo.kill();
    mcp.server.kill();
  }
}

installPackedLibrary();
const engineCheckCount = await checkInNode();
checkBundle('ios');
checkBundle('android');
if (process.argv.includes('--device')) {
  await checkOnDevice(engineCheckCount);
}
