import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LINES, linesOfWatchdog } from '../.github/scripts/compatibility/lines.ts';

function readRepositoryFile(path: string): string {
  return readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
}

const CI = readRepositoryFile('.github/workflows/ci.yml');
const REACT_WATCHDOG = readRepositoryFile('.github/workflows/react-compatibility.yml');
const ADAPTERS_WATCHDOG = readRepositoryFile('.github/workflows/adapter-compatibility.yml');
const GATES = readRepositoryFile('scripts/run-gates.mjs');
const RELEASE = readRepositoryFile('.github/workflows/release.yml');
const DEPLOY_DOCS = readRepositoryFile('.github/workflows/deploy-docs.yml');

/** The lines of one job of a workflow: from `  <jobId>:` to the next job. */
function jobBlock(workflow: string, jobId: string): string {
  const lines = workflow.split('\n');
  const start = lines.indexOf(`  ${jobId}:`);
  if (start === -1) {
    throw new Error(`No job ${jobId}`);
  }
  const length = lines
    .slice(start + 1)
    .findIndex((line) => /^ {2}\S/.test(line) || /^\S/.test(line));
  return lines.slice(start, length === -1 ? undefined : start + 1 + length).join('\n');
}

const reactLine = LINES.find((line) => line.id === 'react');
const adapterLines = linesOfWatchdog('adapters');

describe('The pinned versions', () => {
  it("of React are the versions of ci.yml's react matrix", () => {
    const matrix = /\n {8}react:\n((?: {10}- '[^']+'\n)+)/.exec(jobBlock(CI, 'react'));
    const versions = Array.from(matrix?.[1].matchAll(/'([^']+)'/g) ?? [], (match) => match[1]);
    expect(versions).toEqual(reactLine?.pinned);
  });

  it("of each adapter's library are the versions of ci.yml's adapters matrix", () => {
    const entries = Array.from(
      jobBlock(CI, 'adapters').matchAll(/- line: (\S+)\n\s+version: '([^']+)'/g),
      (match) => `${match[1]} ${match[2]}`,
    );
    const pinned = adapterLines.flatMap((line) =>
      line.pinned.map((version) => `${line.id} ${version}`),
    );
    expect(entries).toEqual(pinned);
  });

  it('of React are the versions `pnpm gates -- --matrix` installs (the docs site reads them there)', () => {
    const list = /const REACT_VERSIONS = \[([^\]]*)\]/.exec(GATES)?.[1] ?? '';
    expect(Array.from(list.matchAll(/'([^']+)'/g), (match) => match[1])).toEqual(reactLine?.pinned);
  });
});

describe('The adapters watchdog', () => {
  it('offers every adapter line, and only those, as the line to test', () => {
    const options = /options:\n((?: {10}- \S+\n)+)/.exec(ADAPTERS_WATCHDOG)?.[1] ?? '';
    expect(Array.from(options.matchAll(/- (\S+)/g), (match) => match[1])).toEqual([
      'all',
      ...adapterLines.map((line) => line.id),
    ]);
  });

  it('tests each line in a job of its own, which uploads its own results', () => {
    const testJob = jobBlock(ADAPTERS_WATCHDOG, 'test');
    const matrix = /\n {8}line:\n((?: {10}- \S+\n)+)/.exec(testJob)?.[1] ?? '';
    expect(Array.from(matrix.matchAll(/- (\S+)/g), (match) => match[1])).toEqual(
      adapterLines.map((line) => line.id),
    );
    expect(testJob).toContain('--line "$MATRIX_LINE"');
    expect(testJob).toContain('name: compatibility-results-${{ matrix.line }}');
  });

  it("gives the report the test jobs' lines and cap, so that it computes their plan again", () => {
    expect(ADAPTERS_WATCHDOG).toContain(
      "\nenv:\n  # One value for every job: the report computes again the plan the test jobs were given.\n  LINE: ${{ inputs.line || 'all' }}\n  CAP: ${{ inputs.cap || '5' }}\n",
    );
    expect(jobBlock(ADAPTERS_WATCHDOG, 'report')).toContain(
      '--line "$LINE"\n          --cap "$CAP"',
    );
  });
});

describe('The React watchdog', () => {
  it('uploads its results under its line and gives the report the cap the test job had', () => {
    expect(REACT_WATCHDOG).toContain(
      "\nenv:\n  # One value for both jobs: the report computes again the plan the test job was given.\n  CAP: ${{ inputs.cap || '15' }}\n",
    );
    expect(jobBlock(REACT_WATCHDOG, 'test')).toContain('name: compatibility-results-react');
    expect(jobBlock(REACT_WATCHDOG, 'report')).toContain('--cap "$CAP"');
  });
});

describe('The jobs that hold a secret or an identity token', () => {
  it.each([
    ['release.yml', RELEASE],
    ['deploy-docs.yml', DEPLOY_DOCS],
  ])('%s restores no cache: a job of `main` could have planted it', (_name, workflow) => {
    expect(workflow).not.toMatch(/^ +cache:|actions\/cache|restore-keys/m);
    expect(workflow).toContain('package-manager-cache: false');
  });
});

describe("ci.yml's review branch check", () => {
  it('runs on every event, on the head of the branch, with main beside it', () => {
    const job = jobBlock(CI, 'review-branch');
    expect(job).toContain('name: review branch');
    expect(job).not.toMatch(/^ {4}if:/m);
    expect(job).toContain('ref: ${{ github.event.pull_request.head.sha || github.sha }}');
    expect(job).toContain('fetch-depth: 0');
    expect(job).toContain('node .github/scripts/compatibility/check-review-branch.ts');
  });
});

describe.each([
  ['react-compatibility.yml', REACT_WATCHDOG],
  ['adapter-compatibility.yml', ADAPTERS_WATCHDOG],
])('%s', (_name, workflow) => {
  it('gives no permission to the whole workflow', () => {
    expect(workflow).toContain('\npermissions: {}\n');
  });

  it('runs the releases in a job that can only read, and keeps no token for them', () => {
    const testJob = jobBlock(workflow, 'test');
    expect(testJob).toMatch(/permissions:\n {6}contents: read\n {4}(steps|strategy):/);
    expect(testJob).toContain('persist-credentials: false');
    expect(testJob).not.toMatch(/GH_TOKEN|GITHUB_TOKEN|secrets\.|github\.token/);
    // A cache saved here would carry what the releases left in the pnpm store to main's jobs.
    expect(testJob).not.toMatch(/^ +cache:|actions\/cache/m);
  });

  it('runs the releases in containers, and installs nothing on the runner', () => {
    const testJob = jobBlock(workflow, 'test');
    expect(testJob).toContain('node .github/scripts/compatibility/test-releases.ts');
    expect(testJob).not.toMatch(/--no-container|pnpm install|pnpm\/action-setup|sudo/);
  });

  it('records the results on the tested commit, in a job that installs nothing and runs no test', () => {
    const reportJob = jobBlock(workflow, 'report');
    expect(reportJob).toContain('ref: ${{ github.sha }}');
    expect(reportJob).toContain('pattern: compatibility-results-*');
    expect(reportJob).not.toMatch(/pnpm |vitest|test-releases|npm install|npm ci|^ +cache:/m);
  });

  it('never merges, approves or turns on auto-merge', () => {
    expect(workflow).not.toMatch(/gh pr (merge|review)|--auto|enable-auto-merge/);
  });
});

describe("Each line's tests", () => {
  const testFiles = readdirSync(new URL('../tests', import.meta.url)).map(
    (file) => `tests/${file}`,
  );

  function filtersOf(line: (typeof LINES)[number]): string[] {
    return line.testCommand.filter((argument) => argument.startsWith('tests/'));
  }

  it('name only test files that exist', () => {
    for (const line of adapterLines) {
      for (const filter of filtersOf(line)) {
        expect(
          testFiles.some((file) => file.includes(filter)),
          `${line.id}: ${filter}`,
        ).toBe(true);
      }
    }
  });

  it("include every adapter test that imports the line's library", () => {
    for (const line of adapterLines) {
      const names = line.installs.map((install) => install.installAs);
      const importing = testFiles.filter((file) => {
        if (!file.startsWith('tests/adapters.')) {
          return false;
        }
        const source = readRepositoryFile(file);
        return names.some(
          (name) => source.includes(`from '${name}'`) || source.includes(`from '${name}/`),
        );
      });
      for (const file of importing) {
        expect(
          filtersOf(line).some((filter) => file.includes(filter)),
          `${line.id} does not run ${file}`,
        ).toBe(true);
      }
    }
  });
});
