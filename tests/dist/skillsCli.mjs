// Runs the built command, `node dist/cli.js skills`, in an empty project: the skills
// must come out of the package (they are read from `skills/`, next to `dist/`), and
// AGENTS.md must be written only when told to.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryFolder = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const command = join(repositoryFolder, 'dist/cli.js');
const project = mkdtempSync(join(tmpdir(), 'rocket-state-skills-'));
const run = (...commandArguments) =>
  execFileSync(process.execPath, [command, 'skills', ...commandArguments], {
    cwd: project,
    encoding: 'utf8',
    // Nobody is at this terminal: the command must not wait for an answer
    stdio: ['ignore', 'pipe', 'pipe'],
  });

try {
  const firstOutput = run();
  for (const name of ['rocket-state', 'rocket-state-mcp']) {
    const installed = readFileSync(join(project, '.claude/skills', name, 'SKILL.md'), 'utf8');
    const packaged = readFileSync(join(repositoryFolder, 'skills', name, 'SKILL.md'), 'utf8');
    assert.equal(installed, packaged, `${name} is installed as the package has it`);
    assert.match(installed, new RegExp(`^---\\nname: ${name}\\n`), `${name} starts with its frontmatter`);
  }
  assert.match(firstOutput, /added +\.claude\/skills\/rocket-state\/SKILL\.md/);
  assert.match(firstOutput, /## State: Rocket State/, 'the section is shown');
  assert.ok(!existsSync(join(project, 'AGENTS.md')), 'nothing is added without a yes');

  const secondOutput = run('--yes');
  assert.match(secondOutput, /up to date \.claude\/skills\/rocket-state\/SKILL\.md/);
  const agents = readFileSync(join(project, 'AGENTS.md'), 'utf8');
  assert.match(agents, /\.claude\/skills\/rocket-state\/SKILL\.md/);

  // The package ships the skills folder, or `npx rocket-state skills` would find nothing
  const packageFile = JSON.parse(readFileSync(join(repositoryFolder, 'package.json'), 'utf8'));
  assert.ok(packageFile.files.includes('skills'), '"files" in package.json includes skills');
  console.log('rocket-state skills: installs both skills from the package, and AGENTS.md only on a yes.');
} finally {
  rmSync(project, { recursive: true, force: true });
}
