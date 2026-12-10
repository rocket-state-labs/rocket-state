import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseCommand } from '../src/mcp/command';
import {
  runSkillsCommand,
  type SkillsCommandIo,
  type SkillsCommandOptions,
} from '../src/mcp/skillsCommand';

const skillsFolder = resolve(dirname(fileURLToPath(import.meta.url)), '../skills');

const DEFAULTS: SkillsCommandOptions = {
  directory: '.claude/skills',
  agentsFile: 'AGENTS.md',
  agentsSection: 'ask',
};

/** A project that exists only in memory, and a terminal that records what it was shown. */
function createProject(files: Record<string, string> = {}, answer?: boolean) {
  const projectFiles = new Map(Object.entries(files));
  const printed: string[] = [];
  const questions: string[] = [];
  const io: SkillsCommandIo = {
    readPackagedFile: (pathInSkills) => readFileSync(join(skillsFolder, pathInSkills), 'utf8'),
    readFile: (path) => projectFiles.get(path),
    writeFile: (path, text) => void projectFiles.set(path, text),
    print: (line) => void printed.push(line),
    isInteractive: answer !== undefined,
    confirm: async (question) => {
      questions.push(question);
      return answer === true;
    },
  };
  return { io, projectFiles, printed, questions };
}

const packagedSkill = (name: string) => readFileSync(join(skillsFolder, name, 'SKILL.md'), 'utf8');

describe('npx rocket-state skills', () => {
  describe('the skills', () => {
    it('writes both skills into .claude/skills', async () => {
      const { io, projectFiles } = createProject();

      await runSkillsCommand(DEFAULTS, io);

      expect(projectFiles.get('.claude/skills/rocket-state/SKILL.md')).toBe(
        packagedSkill('rocket-state'),
      );
      expect(projectFiles.get('.claude/skills/rocket-state-mcp/SKILL.md')).toBe(
        packagedSkill('rocket-state-mcp'),
      );
    });

    it('writes them where --dir says', async () => {
      const { io, projectFiles } = createProject();

      await runSkillsCommand({ ...DEFAULTS, directory: 'tools/agent-skills/' }, io);

      expect(projectFiles.has('tools/agent-skills/rocket-state/SKILL.md')).toBe(true);
      expect(projectFiles.has('.claude/skills/rocket-state/SKILL.md')).toBe(false);
    });

    it('says which were added, which were brought up to date and which already were', async () => {
      const { io, printed } = createProject({
        '.claude/skills/rocket-state/SKILL.md': 'an older version',
        '.claude/skills/rocket-state-mcp/SKILL.md': packagedSkill('rocket-state-mcp'),
      });

      await runSkillsCommand(DEFAULTS, io);

      expect(printed).toContain('  updated    .claude/skills/rocket-state/SKILL.md');
      expect(printed).toContain('  up to date .claude/skills/rocket-state-mcp/SKILL.md');
    });

    it('says what each skill is for', async () => {
      const { io, printed } = createProject();

      await runSkillsCommand(DEFAULTS, io);

      const output = printed.join('\n');
      expect(output).toContain('rocket-state      how to write code with the library');
      expect(output).toContain('rocket-state-mcp  how to see the running app');
    });
  });

  describe('the section for AGENTS.md', () => {
    it('shows the section it proposes, pointing at where the skills were put', async () => {
      const { io, printed } = createProject();

      await runSkillsCommand({ ...DEFAULTS, directory: 'agent/skills' }, io);

      const output = printed.join('\n');
      expect(output).toContain('## State: Rocket State');
      expect(output).toContain('agent/skills/rocket-state/SKILL.md');
      expect(output).not.toContain('{{SKILLS_DIR}}');
    });

    for (const directory of ['team$&/local skills', "a$'b", 'a$`b', 'a$$b', 'a$1b', 'a$<name>b']) {
      it(`writes a folder named ${JSON.stringify(directory)} as it is, dollar signs and all`, async () => {
        const { io, projectFiles } = createProject({}, true);

        await runSkillsCommand({ ...DEFAULTS, directory }, io);

        const agents = projectFiles.get('AGENTS.md') as string;
        expect(agents).toContain(`\`${directory}/rocket-state/SKILL.md\``);
        expect(agents).toContain(`\`${directory}/rocket-state-mcp/SKILL.md\``);
      });
    }

    it('asks, and adds the section to an AGENTS.md that exists when the answer is yes', async () => {
      const { io, projectFiles, questions, printed } = createProject(
        { 'AGENTS.md': '# Our project\n\nUse pnpm.\n' },
        true,
      );

      await runSkillsCommand(DEFAULTS, io);

      expect(questions).toEqual(['Add this section to AGENTS.md? [y/N] ']);
      const agents = projectFiles.get('AGENTS.md') as string;
      expect(agents.startsWith('# Our project\n\nUse pnpm.\n\n<!-- rocket-state:begin')).toBe(true);
      expect(agents).toContain('.claude/skills/rocket-state/SKILL.md');
      expect(agents.endsWith('<!-- rocket-state:end -->\n')).toBe(true);
      expect(printed).toContain('Added to AGENTS.md.');
    });

    it('creates AGENTS.md when there is none', async () => {
      const { io, projectFiles } = createProject({}, true);

      await runSkillsCommand(DEFAULTS, io);

      expect(projectFiles.get('AGENTS.md')?.startsWith('<!-- rocket-state:begin')).toBe(true);
    });

    it('leaves AGENTS.md alone when the answer is no, and says how to add it later', async () => {
      const { io, projectFiles, printed } = createProject({ 'AGENTS.md': '# Ours\n' }, false);

      await runSkillsCommand(DEFAULTS, io);

      expect(projectFiles.get('AGENTS.md')).toBe('# Ours\n');
      expect(printed).toContain('Not added. To add it later: npx rocket-state skills --yes');
    });

    it('does not ask, and adds nothing, when nobody is at the terminal', async () => {
      const { io, projectFiles, questions } = createProject({ 'AGENTS.md': '# Ours\n' });

      await runSkillsCommand(DEFAULTS, io);

      expect(questions).toEqual([]);
      expect(projectFiles.get('AGENTS.md')).toBe('# Ours\n');
    });

    it('adds it without asking with --yes, also when nobody is at the terminal', async () => {
      const { io, projectFiles, questions } = createProject({ 'AGENTS.md': '# Ours\n' });

      await runSkillsCommand({ ...DEFAULTS, agentsSection: 'add' }, io);

      expect(questions).toEqual([]);
      expect(projectFiles.get('AGENTS.md')).toContain('## State: Rocket State');
    });

    it('neither asks nor adds with --no-agents', async () => {
      const { io, projectFiles, questions } = createProject({ 'AGENTS.md': '# Ours\n' }, true);

      await runSkillsCommand({ ...DEFAULTS, agentsSection: 'skip' }, io);

      expect(questions).toEqual([]);
      expect(projectFiles.get('AGENTS.md')).toBe('# Ours\n');
    });

    it('writes to the file --agents-file names', async () => {
      const { io, projectFiles } = createProject({}, true);

      await runSkillsCommand({ ...DEFAULTS, agentsFile: 'CLAUDE.md' }, io);

      expect(projectFiles.has('CLAUDE.md')).toBe(true);
      expect(projectFiles.has('AGENTS.md')).toBe(false);
    });

    it('brings a section from an earlier run up to date in place, without asking again', async () => {
      const first = createProject({ 'AGENTS.md': '# Ours\n\nRule one.\n' }, true);
      await runSkillsCommand(DEFAULTS, first.io);
      const afterFirstRun = `${first.projectFiles.get('AGENTS.md')}\n## Our own section\n\nKept.\n`;

      const second = createProject({ 'AGENTS.md': afterFirstRun }, false);
      await runSkillsCommand({ ...DEFAULTS, directory: 'moved/skills' }, second.io);

      const agents = second.projectFiles.get('AGENTS.md') as string;
      expect(second.questions).toEqual([]);
      expect(agents).toContain('moved/skills/rocket-state/SKILL.md');
      expect(agents).not.toContain('.claude/skills/rocket-state/SKILL.md');
      expect(agents.match(/rocket-state:begin/g)).toHaveLength(1);
      expect(agents.startsWith('# Ours\n\nRule one.\n\n<!-- rocket-state:begin')).toBe(true);
      expect(agents.endsWith('\n## Our own section\n\nKept.\n')).toBe(true);
      expect(second.printed).toContain('AGENTS.md: its Rocket State section is updated.');
    });

    it('changes nothing on a second run of the same version', async () => {
      const first = createProject({}, true);
      await runSkillsCommand(DEFAULTS, first.io);
      const written: string[] = [];
      const second = createProject(Object.fromEntries(first.projectFiles));
      second.io.writeFile = (path) => void written.push(path);

      await runSkillsCommand(DEFAULTS, second.io);

      expect(written).toEqual([]);
      expect(second.printed).toContain('AGENTS.md: its Rocket State section is up to date.');
    });
  });

  describe('a section an earlier run wrote that is no longer whole', () => {
    const BEGIN = '<!-- rocket-state:begin (written by `npx rocket-state skills`) -->';
    const brokenGuide = [
      '# Team guide',
      '',
      BEGIN,
      'Half of a Rocket State section, left by a merge.',
      '',
      '## Deployment',
      'A person must review every production deployment.',
      '',
    ].join('\n');

    for (const agentsSection of ['ask', 'add', 'skip'] as const) {
      it(`leaves the file as it is, however often the command runs (${agentsSection})`, async () => {
        const { io, projectFiles, printed } = createProject({ 'AGENTS.md': brokenGuide }, true);

        await runSkillsCommand({ ...DEFAULTS, agentsSection }, io);
        await runSkillsCommand({ ...DEFAULTS, agentsSection }, io);

        expect(projectFiles.get('AGENTS.md')).toBe(brokenGuide);
        expect(printed.join('\n')).toContain('The file is left as it is.');
      });
    }

    it('does not take a second first line for the end of the section', async () => {
      const guide = `${BEGIN}\nold\n\n## Ours\nkeep this\n\n${BEGIN}\nnewer\n<!-- rocket-state:end -->\n`;
      const { io, projectFiles } = createProject({ 'AGENTS.md': guide });

      await runSkillsCommand({ ...DEFAULTS, agentsSection: 'add' }, io);

      expect(projectFiles.get('AGENTS.md')).toBe(guide);
    });
  });

  describe('markers that are only shown, in a code example', () => {
    it('are no section: the guide gets the section at its end and keeps everything it had', async () => {
      const BEGIN = '<!-- rocket-state:begin (written by `npx rocket-state skills`) -->';
      const END = '<!-- rocket-state:end -->';
      const guide = [
        '# Guide maintenance',
        '',
        'Start markers are HTML comments. Example:',
        '```markdown',
        BEGIN,
        '```',
        '',
        '## Deployments',
        'A human must approve regulated customer data migration.',
        '',
        'An end marker looks like this:',
        '~~~markdown',
        END,
        '~~~',
        '',
      ].join('\n');
      const { io, projectFiles } = createProject({ 'AGENTS.md': guide });

      await runSkillsCommand({ ...DEFAULTS, agentsSection: 'add' }, io);
      await runSkillsCommand({ ...DEFAULTS, agentsSection: 'add' }, io);

      const updated = projectFiles.get('AGENTS.md') as string;
      expect(updated.startsWith(guide.trimEnd())).toBe(true);
      expect(updated.split(BEGIN)).toHaveLength(3);
      expect(updated).toContain('A human must approve regulated customer data migration.');
    });
  });

  describe('a code example that shows a code example', () => {
    const BEGIN = '<!-- rocket-state:begin (written by `npx rocket-state skills`) -->';
    const END = '<!-- rocket-state:end -->';
    const RULE = 'A human must approve regulated customer data migration.';

    it('is not closed by a shorter run of backticks inside it', async () => {
      const guide = [
        '# Guide maintenance',
        '',
        '````markdown',
        'A section starts like this:',
        '```markdown',
        BEGIN,
        '```',
        '````',
        '',
        RULE,
        '',
        '````markdown',
        END,
        '````',
        '',
      ].join('\n');
      const { io, projectFiles } = createProject({ 'AGENTS.md': guide });

      await runSkillsCommand({ ...DEFAULTS, agentsSection: 'add' }, io);
      await runSkillsCommand({ ...DEFAULTS, agentsSection: 'add' }, io);

      const updated = projectFiles.get('AGENTS.md') as string;
      expect(updated.startsWith(guide.trimEnd())).toBe(true);
      expect(updated).toContain(RULE);
      expect(updated.split(BEGIN)).toHaveLength(3);
    });

    it('is not closed by a run that has text after it, or by the other kind of run', async () => {
      const guide = [
        '~~~markdown',
        '```',
        '~~~ not the end',
        BEGIN,
        '~~~',
        RULE,
        '```sh',
        END,
        '```',
        '',
      ].join('\n');
      const { io, projectFiles } = createProject({ 'AGENTS.md': guide });

      await runSkillsCommand({ ...DEFAULTS, agentsSection: 'add' }, io);

      const updated = projectFiles.get('AGENTS.md') as string;
      expect(updated.startsWith(guide.trimEnd())).toBe(true);
      expect(updated).toContain(RULE);
    });

    // CommonMark: a fence, opening or closing, has at most three spaces before it
    // (a tab goes on to the next multiple of four)
    for (const indent of ['    ', '\t', ' \t', '      ']) {
      it(`is not closed by a run with ${JSON.stringify(indent)} before it, which is part of the example`, async () => {
        const guide = [
          '# Maintainer guide',
          '',
          '```markdown',
          `${indent}\`\`\``,
          BEGIN,
          '```',
          '',
          '## Deployment',
          RULE,
          '',
          '```markdown',
          `${indent}\`\`\``,
          END,
          '```',
          '',
        ].join('\n');
        const { io, projectFiles } = createProject({ 'AGENTS.md': guide });

        await runSkillsCommand({ ...DEFAULTS, agentsSection: 'add' }, io);
        await runSkillsCommand({ ...DEFAULTS, agentsSection: 'add' }, io);

        const updated = projectFiles.get('AGENTS.md') as string;
        expect(updated.startsWith(guide.trimEnd())).toBe(true);
        expect(updated).toContain(RULE);
        expect(updated.split(BEGIN)).toHaveLength(3);
      });
    }

    it('is closed by a run with up to three spaces before it', async () => {
      const guide = ['```markdown', BEGIN, '   ```', BEGIN, 'old section', END, ''].join('\n');
      const { io, projectFiles } = createProject({ 'AGENTS.md': guide });

      await runSkillsCommand({ ...DEFAULTS, agentsSection: 'add' }, io);

      const updated = projectFiles.get('AGENTS.md') as string;
      expect(updated).not.toContain('old section');
      expect(updated.split(BEGIN)).toHaveLength(3);
    });

    it('is not opened by a run that is indented as code', async () => {
      const guide = [
        'A block looks like this:',
        '',
        '    ```sh',
        '    pnpm test',
        '',
        BEGIN,
        'old section',
        END,
        '',
      ].join('\n');
      const { io, projectFiles } = createProject({ 'AGENTS.md': guide });

      await runSkillsCommand({ ...DEFAULTS, agentsSection: 'add' }, io);

      const updated = projectFiles.get('AGENTS.md') as string;
      expect(updated).not.toContain('old section');
      expect(updated.split(BEGIN)).toHaveLength(2);
      expect(updated.startsWith('A block looks like this:\n\n    ```sh\n    pnpm test\n')).toBe(
        true,
      );
    });

    it('takes a line of code in a sentence for what it is: no block opens there', async () => {
      const guide = ['Write ``` `code` ``` like this.', BEGIN, 'old section', END, ''].join('\n');
      const { io, projectFiles } = createProject({ 'AGENTS.md': guide });

      await runSkillsCommand({ ...DEFAULTS, agentsSection: 'add' }, io);

      const updated = projectFiles.get('AGENTS.md') as string;
      expect(updated).not.toContain('old section');
      expect(updated.startsWith('Write ``` `code` ``` like this.')).toBe(true);
    });
  });

  describe('markers on lines that are indented as code', () => {
    const BEGIN = '<!-- rocket-state:begin (written by `npx rocket-state skills`) -->';
    const END = '<!-- rocket-state:end -->';
    const RULE = 'Retention deletions require a second operator to approve.';

    for (const indent of ['    ', '\t', '  \t']) {
      it(`are no section: ${JSON.stringify(indent)} before each`, async () => {
        const guide = [
          '# Maintainer guide',
          '',
          'This is an example of a section opener:',
          '',
          indent + BEGIN,
          '',
          '## Deployment',
          RULE,
          '',
          'This is an example of a section closer:',
          '',
          indent + END,
          '',
        ].join('\n');
        const { io, projectFiles } = createProject({ 'AGENTS.md': guide });

        await runSkillsCommand({ ...DEFAULTS, agentsSection: 'add' }, io);
        await runSkillsCommand({ ...DEFAULTS, agentsSection: 'add' }, io);

        const updated = projectFiles.get('AGENTS.md') as string;
        expect(updated.startsWith(guide.trimEnd())).toBe(true);
        expect(updated).toContain(RULE);
        expect(updated.split(BEGIN)).toHaveLength(3);
      });
    }

    it('still finds a section whose markers are indented by less than code is', async () => {
      const guide = ['# Guide', `   ${BEGIN}`, 'old section', `   ${END}`, 'after', ''].join('\n');
      const { io, projectFiles } = createProject({ 'AGENTS.md': guide });

      await runSkillsCommand({ ...DEFAULTS, agentsSection: 'add' }, io);

      const updated = projectFiles.get('AGENTS.md') as string;
      expect(updated).not.toContain('old section');
      expect(updated).toContain('after');
    });
  });

  describe('--no-agents', () => {
    it('leaves a whole section alone too', async () => {
      const first = createProject();
      await runSkillsCommand({ ...DEFAULTS, agentsSection: 'add' }, first.io);
      const outdated = (first.projectFiles.get('AGENTS.md') as string).replace(
        '.claude/skills',
        'an/older/place',
      );
      const { io, projectFiles, printed } = createProject({ 'AGENTS.md': outdated });

      await runSkillsCommand({ ...DEFAULTS, agentsSection: 'skip' }, io);

      expect(projectFiles.get('AGENTS.md')).toBe(outdated);
      expect(printed).toContain('AGENTS.md: left as it is (--no-agents).');
    });
  });

  describe('its options', () => {
    const parse = (...commandArguments: string[]) => parseCommand(commandArguments, {}, true);

    it('defaults to .claude/skills, AGENTS.md and asking', () => {
      expect(parse('skills')).toEqual({ kind: 'skills', options: DEFAULTS });
    });

    it('reads --dir, --agents-file, --yes and --no-agents', () => {
      expect(parse('skills', '--dir', 'a/b', '--agents-file', 'CLAUDE.md', '--yes')).toEqual({
        kind: 'skills',
        options: { directory: 'a/b', agentsFile: 'CLAUDE.md', agentsSection: 'add' },
      });
      expect(parse('skills', '-y')).toEqual({
        kind: 'skills',
        options: { ...DEFAULTS, agentsSection: 'add' },
      });
      expect(parse('skills', '--no-agents')).toEqual({
        kind: 'skills',
        options: { ...DEFAULTS, agentsSection: 'skip' },
      });
    });

    it('refuses an option it does not know, and one without its value', () => {
      expect(parse('skills', '--port', '1')).toEqual({
        kind: 'error',
        message: 'Unknown or incomplete option: --port',
      });
      expect(parse('skills', '--dir')).toEqual({
        kind: 'error',
        message: 'Unknown or incomplete option: --dir',
      });
    });

    it('does not take the next option for the value that was left out', () => {
      expect(parse('skills', '--dir', '--yes')).toEqual({
        kind: 'error',
        message: 'Unknown or incomplete option: --dir',
      });
      expect(parse('skills', '--agents-file', '-y')).toEqual({
        kind: 'error',
        message: 'Unknown or incomplete option: --agents-file',
      });
      expect(parse('mcp', '--host', '--no-stdio')).toEqual({
        kind: 'error',
        message: 'Unknown or incomplete option: --host',
      });
    });

    it('takes an IPv6 address for --host with or without its brackets', () => {
      for (const host of ['::1', '[::1]']) {
        expect(parse('mcp', '--host', host)).toMatchObject({
          kind: 'mcp',
          options: { host: '::1' },
        });
      }
      expect(parse('mcp', '--port', '-1')).toEqual({
        kind: 'error',
        message: 'Not a port number: -1',
      });
    });
  });
});
