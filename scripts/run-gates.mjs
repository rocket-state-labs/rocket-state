// Runs the verification gates in as little time as is safe: `pnpm gates`.
//
// What may run side by side, and why:
//
//   Stage 1  typecheck, format:check, test:coverage, both React Compiler passes, the
//            suite with shortened internal names, the suite with the freeze check,
//            docs:build and build. None of them
//            reads a file another one writes.
//   Stage 2  test:dist, size and test:next. They only read `dist/`, which stage 1 built
//            (`tsup` empties `dist/` first, so nothing may read it while it builds).
//   --matrix The React version matrix, alone: it reinstalls `react` in `node_modules`,
//            which every other gate reads. Versions run one after another.
//   --bench  `pnpm bench:report`, alone, last: it measures time, and any other process
//            on the machine would change what it measures.
//
// Each gate is exactly the command a contributor would run by hand; only the schedule
// differs. A gate that fails next to others is run again on its own, and both results
// are shown: a pass is only ever reported for a run that passed.
import { spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const repositoryFolder = resolve(import.meta.dirname, '..');
const requested = new Set(process.argv.slice(2));

const STAGE_1 = [
  { name: 'typecheck', command: 'pnpm typecheck' },
  { name: 'format:check', command: 'pnpm format:check' },
  { name: 'test:coverage', command: 'pnpm test:coverage' },
  { name: 'test:compiler (app)', command: 'pnpm vitest run --config vitest.compiler.config.mjs' },
  {
    name: 'test:compiler (library)',
    command: 'pnpm vitest run --config vitest.compiler.config.mjs --mode library',
  },
  { name: 'test:shortnames', command: 'pnpm test:shortnames' },
  { name: 'test:freeze', command: 'pnpm test:freeze' },
  { name: 'docs:build', command: 'pnpm docs:build' },
  { name: 'build', command: 'pnpm build' },
];

const STAGE_2 = [
  { name: 'test:dist', command: 'pnpm test:dist' },
  { name: 'size', command: 'pnpm size' },
  { name: 'test:next', command: 'node tests/next-app/check.mjs --skip-build' },
  { name: 'test:native', command: 'node --no-warnings tests/native-app/check.mjs --skip-build' },
];

/**
 * After the two test apps were checked: the Next.js and React Native recipes are
 * type-checked against the packages those apps install.
 */
const STAGE_3 = [{ name: 'recipes:check', command: 'pnpm recipes:check' }];

const REACT_VERSIONS = ['16.8.0', '17.0.2', '18.3.1', '19.0.0'];

function run(gate) {
  return new Promise((resolveRun) => {
    const startedAt = Date.now();
    const child = spawn(gate.command, { cwd: repositoryFolder, shell: true });
    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    child.on('close', (exitCode) => {
      resolveRun({
        ...gate,
        passed: exitCode === 0,
        output,
        seconds: (Date.now() - startedAt) / 1000,
      });
    });
  });
}

function report(result, note = '') {
  const status = result.passed ? 'pass' : 'FAIL';
  console.log(
    `  ${status}  ${result.name.padEnd(26)} ${result.seconds.toFixed(1).padStart(6)} s  ${note}`,
  );
}

/** Runs the gates together; a failure is repeated alone, so load can never hide or fake a result. */
async function runTogether(title, gates) {
  console.log(`\n${title}`);
  const startedAt = Date.now();
  const results = await Promise.all(gates.map(run));
  const failures = [];
  for (const result of results) {
    if (result.passed) {
      report(result);
      continue;
    }
    report(result, 'next to the other gates; running it again alone');
    const alone = await run(result);
    report(
      alone,
      alone.passed ? 'alone: it fails only under load, which is itself a defect' : 'alone',
    );
    failures.push(alone.passed ? result : alone);
  }
  console.log(`  ${((Date.now() - startedAt) / 1000).toFixed(1)} s for the stage`);
  return failures;
}

async function runAlone(title, gates) {
  console.log(`\n${title}`);
  const failures = [];
  for (const gate of gates) {
    const result = await run(gate);
    report(result);
    if (!result.passed) {
      failures.push(result);
    }
  }
  return failures;
}

/** Installs each React version for real, runs the full suite, and puts the lockfile back exactly. */
async function runReactMatrix() {
  const backupFolder = mkdtempSync(join(tmpdir(), 'rocket-state-gates-'));
  for (const fileName of ['package.json', 'pnpm-lock.yaml']) {
    copyFileSync(resolve(repositoryFolder, fileName), join(backupFolder, fileName));
  }
  try {
    return await runAlone(
      'React versions (alone: each one is installed into node_modules)',
      REACT_VERSIONS.map((version) => ({
        name: `react ${version}`,
        command: `pnpm add -D react@${version} react-dom@${version} && pnpm test`,
      })),
    );
  } finally {
    for (const fileName of ['package.json', 'pnpm-lock.yaml']) {
      copyFileSync(join(backupFolder, fileName), resolve(repositoryFolder, fileName));
    }
    const restored = await run({ name: 'restore', command: 'pnpm install --frozen-lockfile' });
    console.log(
      `  package.json and pnpm-lock.yaml restored${restored.passed ? '' : ' (INSTALL FAILED)'}`,
    );
  }
}

const startedAt = Date.now();
const failures = [];
failures.push(...(await runTogether('Stage 1 (side by side)', STAGE_1)));
if (failures.some((failure) => failure.name === 'build')) {
  console.log('\nThe build failed, so the gates that read dist/ were not run.');
} else {
  failures.push(...(await runTogether('Stage 2 (side by side, reading dist/)', STAGE_2)));
}
failures.push(...(await runAlone('Stage 3 (the recipes)', STAGE_3)));
if (requested.has('--matrix')) {
  failures.push(...(await runReactMatrix()));
}
if (requested.has('--bench')) {
  failures.push(
    ...(await runAlone('Benchmarks (alone: they measure time)', [
      { name: 'bench:report', command: 'pnpm bench:report' },
    ])),
  );
}

console.log(`\n${((Date.now() - startedAt) / 1000).toFixed(1)} s in all`);
for (const failure of failures) {
  console.log(`\n----- ${failure.name} failed -----\n${failure.output.slice(-4000)}`);
}
process.exitCode = failures.length === 0 ? 0 : 1;
