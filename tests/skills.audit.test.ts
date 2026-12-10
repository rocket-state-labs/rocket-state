import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { readGuide } from '../src/mcp/guideSections';
import {
  runSkillsCommand,
  type SkillsCommandIo,
  type SkillsCommandOptions,
} from '../src/mcp/skillsCommand';

// What `npx rocket-state skills` does with a guide that ends inside a block, starts
// with a byte order mark, holds two sections after a merge, or is saved by an editor
// while the command asks its question (the consumer audits of 2026-11-29).

const skillsFolder = resolve(dirname(fileURLToPath(import.meta.url)), '../skills');
const BEGIN = '<!-- rocket-state:begin (written by `npx rocket-state skills`) -->';
const END = '<!-- rocket-state:end -->';
const RULE = 'Retain staging inventory for thirty days.';
const FENCE = '```';

const ADD: SkillsCommandOptions = {
  directory: '.claude/skills',
  agentsFile: 'AGENTS.md',
  agentsSection: 'add',
};
const ASK: SkillsCommandOptions = { ...ADD, agentsSection: 'ask' };

/** A project in memory; `onQuestion` runs while the question waits for its answer. */
function createProject(files: Record<string, string>, onQuestion?: () => void) {
  const projectFiles = new Map(Object.entries(files));
  const printed: string[] = [];
  const questions: string[] = [];
  const io: SkillsCommandIo = {
    readPackagedFile: (pathInSkills) => readFileSync(join(skillsFolder, pathInSkills), 'utf8'),
    readFile: (path) => projectFiles.get(path),
    writeFile: (path, text) => void projectFiles.set(path, text),
    print: (line) => void printed.push(line),
    isInteractive: onQuestion !== undefined,
    confirm: async (question) => {
      questions.push(question);
      onQuestion?.();
      return true;
    },
  };
  const guide = () => projectFiles.get('AGENTS.md') as string;
  return { io, projectFiles, printed, questions, guide };
}

/** Whether the guide has exactly one section, both of its markers at the top level. */
function hasOneSection(text: string): boolean {
  const reading = readGuide(text);
  return reading.sections.length === 1 && !reading.isIncomplete;
}

/** Runs the command twice and gives the guide after each run. */
async function runTwice(project: ReturnType<typeof createProject>, options = ADD) {
  await runSkillsCommand(options, project.io);
  const afterFirst = project.guide();
  await runSkillsCommand(options, project.io);
  return [afterFirst, project.guide()];
}

describe('a guide that ends inside a fenced code block', () => {
  const guide = ['# Maintenance', '', RULE, '', `${FENCE}sh`, 'npm run verify', ''].join('\n');

  it('is closed with its own fence, and the section is added after it, at the top level', async () => {
    const project = createProject({ 'AGENTS.md': guide });

    await runSkillsCommand(ADD, project.io);

    expect(project.guide().startsWith(`${guide}${FENCE}\n\n${BEGIN}\n`)).toBe(true);
    expect(hasOneSection(project.guide())).toBe(true);
  });

  it('is left as the first run left it by the next run', async () => {
    const [afterFirst, afterSecond] = await runTwice(createProject({ 'AGENTS.md': guide }));

    expect(afterSecond).toBe(afterFirst);
  });

  it('says which line opened the block it closed', async () => {
    const project = createProject({ 'AGENTS.md': guide });

    await runSkillsCommand(ADD, project.io);

    expect(project.printed).toContain('AGENTS.md ended inside the block that line 5 opens: it is');
    expect(project.printed).toContain(
      'ended there with ```, on a line of its own, before the section.',
    );
  });

  for (const fence of ['~~~', '`````', '~~~~~~']) {
    it(`is closed by a run as long as the one that opened it (${fence})`, async () => {
      const project = createProject({ 'AGENTS.md': `# Guide\n\n${fence}\n${FENCE}\ncode` });

      await runSkillsCommand(ADD, project.io);

      expect(project.guide().startsWith(`# Guide\n\n${fence}\n${FENCE}\ncode\n${fence}\n\n`)).toBe(
        true,
      );
      expect(hasOneSection(project.guide())).toBe(true);
    });
  }

  it('is closed inside the list item it is in, at the margin of the item', async () => {
    const listed = `- Run:\n\n  ${FENCE}sh\n  npm test\n`;
    const project = createProject({ 'AGENTS.md': listed });

    const [afterFirst, afterSecond] = await runTwice(project);

    expect(afterFirst.startsWith(`${listed}  ${FENCE}\n\n${BEGIN}`)).toBe(true);
    expect(afterSecond).toBe(afterFirst);
  });

  it('is closed inside the block quotes and list items it is in', async () => {
    const nested = `> 1. Run:\n>    ${FENCE}\n>    npm test`;
    const project = createProject({ 'AGENTS.md': nested });

    const [afterFirst, afterSecond] = await runTwice(project);

    expect(afterFirst.startsWith(`${nested}\n>    ${FENCE}\n\n${BEGIN}`)).toBe(true);
    expect(hasOneSection(afterFirst)).toBe(true);
    expect(afterSecond).toBe(afterFirst);
  });

  it('keeps CRLF line endings for the fence it adds', async () => {
    const project = createProject({ 'AGENTS.md': guide.replace(/\n/g, '\r\n') });

    await runSkillsCommand(ADD, project.io);

    expect(project.guide()).toContain(`npm run verify\r\n${FENCE}\r\n\r\n${BEGIN}\r\n`);
    expect(project.guide().replace(/\r\n/g, '')).not.toContain('\n');
  });

  it('is not closed again when it was closed already (the control)', async () => {
    const closed = ['# Maintenance', '', `${FENCE}sh`, 'npm run verify', FENCE].join('\n');
    const project = createProject({ 'AGENTS.md': closed });

    const [afterFirst, afterSecond] = await runTwice(project);

    expect(afterFirst.startsWith(`${closed}\n\n${BEGIN}`)).toBe(true);
    expect(afterSecond).toBe(afterFirst);
  });
});

describe('a guide the section is added to', () => {
  it('keeps the blank lines it ends with, and adds none', async () => {
    const project = createProject({ 'AGENTS.md': '# Ours\n\n\n' });

    await runSkillsCommand(ADD, project.io);

    expect(project.guide().startsWith(`# Ours\n\n\n${BEGIN}`)).toBe(true);
  });
});

describe('a guide that ends inside an HTML block that only its closing text ends', () => {
  const closings: [string, string][] = [
    ['<!-- Pending notes', '-->'],
    ['<script>', '</script>'],
    ['<STYLE media="print">', '</style>'],
    ['<pre class="log">', '</pre>'],
    ['<textarea', '</textarea>'],
    ['<?php', '?>'],
    ['<!DOCTYPE html', '>'],
    ['<![CDATA[', ']]>'],
  ];
  const guideOpening = (opener: string) =>
    ['# Maintenance', '', RULE, '', opener, 'npm run verify', ''].join('\n');

  for (const [opener, closing] of closings) {
    it(`is closed with its own closing text, and the section added after it (${opener})`, async () => {
      const guide = guideOpening(opener);
      const project = createProject({ 'AGENTS.md': guide });

      const [afterFirst, afterSecond] = await runTwice(project);

      expect(afterFirst.startsWith(`${guide}${closing}\n\n${BEGIN}\n`)).toBe(true);
      expect(hasOneSection(afterFirst)).toBe(true);
      expect(afterSecond).toBe(afterFirst);
    });
  }

  it('says which line opened the block, and what it was closed with', async () => {
    const project = createProject({ 'AGENTS.md': guideOpening('<!-- Pending notes') });

    await runSkillsCommand(ADD, project.io);

    expect(project.printed).toContain('AGENTS.md ended inside the block that line 5 opens: it is');
    expect(project.printed).toContain(
      'ended there with -->, on a line of its own, before the section.',
    );
  });

  it('is closed inside the list item it is in, at the margin of the item', async () => {
    const listed = `- Notes:\n\n  <!-- pending\n  text\n`;
    const project = createProject({ 'AGENTS.md': listed });

    const [afterFirst, afterSecond] = await runTwice(project);

    expect(afterFirst.startsWith(`${listed}  -->\n\n${BEGIN}`)).toBe(true);
    expect(afterSecond).toBe(afterFirst);
  });

  it('is closed inside the block quote it is in', async () => {
    const quoted = `> <script>\n> let pending;`;
    const project = createProject({ 'AGENTS.md': quoted });

    const [afterFirst, afterSecond] = await runTwice(project);

    expect(afterFirst.startsWith(`${quoted}\n> </script>\n\n${BEGIN}`)).toBe(true);
    expect(afterSecond).toBe(afterFirst);
  });

  it('is not closed when it is one that a blank line ends (the control)', async () => {
    const guide = `# Guide\n\n<div>\nnot closed`;
    const project = createProject({ 'AGENTS.md': guide });

    const [afterFirst, afterSecond] = await runTwice(project);

    expect(afterFirst.startsWith(`${guide}\n\n${BEGIN}`)).toBe(true);
    expect(afterSecond).toBe(afterFirst);
  });
});

describe('a guide that the section would not be read in as one section', () => {
  // Only a packaged section that leaves a block open does this: the check is the judge
  function withBrokenSection(project: ReturnType<typeof createProject>) {
    const readPackagedFile = project.io.readPackagedFile;
    project.io.readPackagedFile = (path) =>
      path === 'agents-section.md' ? '<!-- an opened comment' : readPackagedFile(path);
    return project;
  }

  it('is left as it is, and the command says so without asking', async () => {
    const guide = '# Ours\n';
    const project = withBrokenSection(createProject({ 'AGENTS.md': guide }, () => {}));

    await runSkillsCommand(ASK, project.io);

    expect(project.guide()).toBe(guide);
    expect(project.questions).toEqual([]);
    expect(project.printed).toContain(
      'whole Rocket State sections, not the one it should have. The file is left as it is.',
    );
  });
});

describe('a guide that starts with a byte order mark', () => {
  it('has the section on its first line brought up to date in place, the mark kept', async () => {
    const first = createProject({});
    await runSkillsCommand(ADD, first.io);
    const guide = `﻿${first.guide()}\n${RULE}\n`;
    const project = createProject({ 'AGENTS.md': guide });

    const [afterFirst, afterSecond] = await runTwice(project, { ...ADD, directory: 'moved' });

    expect(afterFirst.startsWith(`﻿${BEGIN}`)).toBe(true);
    expect(afterFirst.split(BEGIN)).toHaveLength(2);
    expect(afterFirst).toContain('moved/rocket-state/SKILL.md');
    expect(afterFirst.endsWith(`${END}\n\n${RULE}\n`)).toBe(true);
    expect(afterSecond).toBe(afterFirst);
  });

  it('keeps the mark when the section is added', async () => {
    const project = createProject({ 'AGENTS.md': `﻿# Guide\n` });

    await runSkillsCommand(ADD, project.io);

    expect(project.guide().startsWith(`﻿# Guide\n\n${BEGIN}`)).toBe(true);
  });
});

/** A section as an earlier run wrote it, for another folder. */
function oldSection(folder: string): string {
  return [
    BEGIN,
    '## State: Rocket State',
    '',
    `Read \`${folder}/rocket-state/SKILL.md\`.`,
    END,
  ].join('\n');
}

describe('a guide with two sections, after a merge', () => {
  const merged = [
    '# Team guide',
    '',
    oldSection('.claude/skills'),
    '',
    '## Handoff',
    'Store the handoff receipt in the run log.',
    '',
    oldSection('.agents/skills'),
    '',
  ].join('\n');

  it('keeps the first section, brought up to date, and removes the other', async () => {
    const project = createProject({ 'AGENTS.md': merged });

    await runSkillsCommand({ ...ADD, directory: '.cursor/skills' }, project.io);

    const updated = project.guide();
    expect(hasOneSection(updated)).toBe(true);
    expect(updated.startsWith(`# Team guide\n\n${BEGIN}`)).toBe(true);
    expect(updated).toContain('.cursor/skills/rocket-state/SKILL.md');
    expect(updated).not.toContain('.agents/skills');
    expect(
      updated.endsWith(`${END}\n\n## Handoff\nStore the handoff receipt in the run log.\n`),
    ).toBe(true);
  });

  it('says how many sections it removed, and on which lines they were', async () => {
    const project = createProject({ 'AGENTS.md': merged });

    await runSkillsCommand(ADD, project.io);

    const printed = project.printed.join('\n');
    expect(printed).toContain('AGENTS.md had 2 Rocket State sections');
    expect(printed).toContain(
      'the first is brought up to date, and the other one, on lines 12-16, removed.',
    );
    expect(project.printed).toContain('AGENTS.md: its Rocket State section is updated.');
  });

  it('names every section it removed when there were more', async () => {
    const guide = [oldSection('a'), '', 'Ours.', '', oldSection('b'), '', oldSection('c')].join(
      '\n',
    );
    const project = createProject({ 'AGENTS.md': guide });

    await runSkillsCommand(ADD, project.io);

    expect(project.printed.join('\n')).toContain('the others, on lines 9-13, 15-19, removed.');
    expect(project.guide().endsWith(`${END}\n\nOurs.\n`)).toBe(true);
  });

  it('keeps one blank line where a removed section stood between two paragraphs', async () => {
    const guide = [oldSection('a'), '', 'Before.', '', oldSection('b'), '', 'After.', ''].join(
      '\n',
    );
    const project = createProject({ 'AGENTS.md': guide });

    await runSkillsCommand(ADD, project.io);

    expect(project.guide().endsWith(`${END}\n\nBefore.\n\nAfter.\n`)).toBe(true);
  });

  it('puts a blank line where a removed section stood between two lines of text', async () => {
    const guide = [oldSection('a'), '', 'Before.', oldSection('b'), 'After.'].join('\n');
    const project = createProject({ 'AGENTS.md': guide });

    await runSkillsCommand(ADD, project.io);

    expect(project.guide().endsWith(`${END}\n\nBefore.\n\nAfter.`)).toBe(true);
  });

  it('removes a section that ends the guide without a newline, and the blank lines before it', async () => {
    const guide = [oldSection('a'), '', 'Ours.', '', '', oldSection('b')].join('\n');
    const project = createProject({ 'AGENTS.md': guide.replace(/\n/g, '\r\n') });

    await runSkillsCommand(ADD, project.io);

    expect(project.guide().endsWith(`${END}\r\n\r\nOurs.\r\n`)).toBe(true);
  });

  it('is left as it is by the next run', async () => {
    const [afterFirst, afterSecond] = await runTwice(createProject({ 'AGENTS.md': merged }));

    expect(afterSecond).toBe(afterFirst);
  });

  it('is left as it is when a begin marker after them has no end', async () => {
    const guide = `${merged}\n${BEGIN}\nhalf of a section\n`;
    const project = createProject({ 'AGENTS.md': guide });

    await runSkillsCommand(ADD, project.io);

    expect(project.guide()).toBe(guide);
    expect(project.printed.join('\n')).toContain('The file is left as it is.');
  });

  it('is left as it is with --no-agents', async () => {
    const project = createProject({ 'AGENTS.md': merged });

    await runSkillsCommand({ ...ADD, agentsSection: 'skip' }, project.io);

    expect(project.guide()).toBe(merged);
  });

  it('keeps what a section shown as an example holds', async () => {
    const shown = ['- Example:', '', `  ${BEGIN}`, '  shown', `  ${END}`].join('\n');
    const guide = [oldSection('a'), '', shown, '', oldSection('b'), ''].join('\n');
    const project = createProject({ 'AGENTS.md': guide });

    await runSkillsCommand(ADD, project.io);

    expect(project.guide().endsWith(`${END}\n\n${shown}\n`)).toBe(true);
  });
});

describe('a second section whose removal would move the text after it', () => {
  const guideWith = (indent: string) =>
    [
      oldSection('a'),
      '',
      'Steps:',
      '',
      '- Run the checks.',
      oldSection('b'),
      `${indent}Then sign the log.`,
      '',
    ].join('\n');

  for (const indent of ['  ', '   ', '    ']) {
    it(`stays where it is when text indented by ${indent.length} spaces would join the list item before it`, async () => {
      const guide = guideWith(indent);
      const project = createProject({ 'AGENTS.md': guide });

      await runSkillsCommand(ADD, project.io);

      const updated = project.guide();
      expect(updated).toContain('.claude/skills/rocket-state/SKILL.md');
      expect(
        updated.endsWith(`- Run the checks.\n${oldSection('b')}\n${indent}Then sign the log.\n`),
      ).toBe(true);
    });
  }

  it('is named, with why it stays, on every run', async () => {
    const project = createProject({ 'AGENTS.md': guideWith('  ') });

    const [afterFirst, afterSecond] = await runTwice(project);

    expect(afterSecond).toBe(afterFirst);
    // (On the second run it is further down: the first section is longer now)
    const notices = project.printed.filter((line) => /^\(lines \d+-\d+\): without it/.test(line));
    expect(notices).toHaveLength(2);
    expect(notices[0]).toContain('lines 10-14');
    expect(project.printed).toContain(
      'AGENTS.md: left where it is, a Rocket State section this command also wrote',
    );
    expect(project.printed).toContain('AGENTS.md: its Rocket State section is up to date.');
  });

  it('is removed when the text after it is not indented (the control)', async () => {
    const project = createProject({ 'AGENTS.md': guideWith('') });

    await runSkillsCommand(ADD, project.io);

    expect(project.guide().endsWith('- Run the checks.\n\nThen sign the log.\n')).toBe(true);
    expect(hasOneSection(project.guide())).toBe(true);
  });

  it('does not keep the other sections from being removed', async () => {
    const guide = `${guideWith('  ')}\n${oldSection('c')}\n`;
    const project = createProject({ 'AGENTS.md': guide });

    await runSkillsCommand(ADD, project.io);

    expect(project.guide()).not.toContain('`c/rocket-state');
    expect(project.guide()).toContain('`b/rocket-state');
    expect(project.printed.join('\n')).toContain('AGENTS.md had 3 Rocket State sections');
  });
});

describe('a guide whose lines end in a carriage return, or in a mix of endings', () => {
  const note = '## Inventory policy\n\nReconcile shipments with the loading dock after noon.\n';
  const ENDINGS: Record<string, string> = { CR: '\r', LF: '\n', CRLF: '\r\n' };

  for (const [name, ending] of Object.entries(ENDINGS)) {
    it(`has its section brought up to date in place, every ending kept (${name})`, async () => {
      const first = createProject({});
      await runSkillsCommand({ ...ADD, directory: 'old-guide-skills' }, first.io);
      const guide = `${note}\n${first.guide()}`.replace(/\n/g, ending);
      const project = createProject({ 'AGENTS.md': guide });

      await runSkillsCommand({ ...ADD, directory: 'current-guide-skills' }, project.io);

      const updated = project.guide();
      expect(updated.startsWith(note.replace(/\n/g, ending))).toBe(true);
      expect(updated.split(BEGIN)).toHaveLength(2);
      expect(updated).not.toContain('old-guide-skills');
      expect(updated.replace(/\r\n|\r|\n/g, ending)).toBe(updated);
    });

    it(`gets the section added with its own ending (${name})`, async () => {
      const guide = `# Guide${ending}${ending}${RULE}${ending}`;
      const project = createProject({ 'AGENTS.md': guide });

      const [afterFirst, afterSecond] = await runTwice(project);

      expect(afterFirst.startsWith(`${guide}${ending}${BEGIN}${ending}`)).toBe(true);
      expect(afterFirst.replace(/\r\n|\r|\n/g, ending)).toBe(afterFirst);
      expect(afterSecond).toBe(afterFirst);
    });
  }

  it('writes what it adds with the ending of the line it follows, and changes no other', async () => {
    const guide = `# Guide\n\nFrom one file.\r\nPasted from another.\r\n`;
    const project = createProject({ 'AGENTS.md': guide });

    await runSkillsCommand(ADD, project.io);

    expect(project.guide().startsWith(`${guide}\r\n${BEGIN}\r\n`)).toBe(true);
    expect(project.guide().endsWith(`${END}\r\n`)).toBe(true);
  });

  it('writes a line feed after a last line that ends in one, though the guide has CRLF lines', async () => {
    const guide = `# Guide\r\n\r\nPasted from another file.\n`;
    const project = createProject({ 'AGENTS.md': guide });

    await runSkillsCommand(ADD, project.io);

    expect(project.guide().startsWith(`${guide}\n${BEGIN}\n`)).toBe(true);
    expect(project.guide().slice(guide.length)).not.toContain('\r');
  });

  it('writes a section brought up to date with the ending of the line before it', async () => {
    const guide = `# Guide\r\n\r\n${oldSection('a')}\n\nAfter.\r`;
    const project = createProject({ 'AGENTS.md': guide });

    await runSkillsCommand(ADD, project.io);

    const updated = project.guide();
    const [section] = readGuide(updated).sections;
    const sectionText = updated.slice(section.begin, section.end);
    expect(updated.startsWith('# Guide\r\n\r\n<!--')).toBe(true);
    expect(sectionText.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
    expect(updated.endsWith(`${END}\n\nAfter.\r`)).toBe(true);
  });

  it('uses a line feed for a guide that has no line ending at all', async () => {
    const project = createProject({ 'AGENTS.md': '# Guide' });

    await runSkillsCommand(ADD, project.io);

    expect(project.guide().startsWith(`# Guide\n\n${BEGIN}\n`)).toBe(true);
  });

  it('takes a lone carriage return at the very end for the end of the last line', async () => {
    const project = createProject({ 'AGENTS.md': '# Guide\r' });

    await runSkillsCommand(ADD, project.io);

    expect(project.guide().startsWith(`# Guide\r\r${BEGIN}\r`)).toBe(true);
  });

  it('takes a carriage return before a CRLF for a blank line of its own, and keeps both', async () => {
    const guide = `Rule.\r\r\n${oldSection('a').replace(/\n/g, '\r\n')}\r\r\nAfter.\r\n`;
    const project = createProject({ 'AGENTS.md': guide });

    await runSkillsCommand(ADD, project.io);

    const updated = project.guide();
    expect(updated.startsWith(`Rule.\r\r\n${BEGIN}\r\n`)).toBe(true);
    expect(updated.endsWith(`${END}\r\r\nAfter.\r\n`)).toBe(true);
    expect(updated).not.toContain('old section');
  });

  it('finds a marker whose line ends in a carriage return among lines that end in a line feed', async () => {
    const guide = `# Guide\n\n${BEGIN}\rold\n${END}\n`;
    const project = createProject({ 'AGENTS.md': guide });

    await runSkillsCommand(ADD, project.io);

    expect(project.guide().split(BEGIN)).toHaveLength(2);
    expect(project.guide()).not.toContain('old\n');
  });

  it('reads a guide that starts with a byte order mark and has CR endings', async () => {
    const guide = `\uFEFF${oldSection('a').replace(/\n/g, '\r')}\r\r${RULE}\r`;
    const project = createProject({ 'AGENTS.md': guide });

    await runSkillsCommand(ADD, project.io);

    expect(project.guide().startsWith(`\uFEFF${BEGIN}\r`)).toBe(true);
    expect(project.guide().endsWith(`${END}\r\r${RULE}\r`)).toBe(true);
    expect(project.guide().split(BEGIN)).toHaveLength(2);
  });

  for (const [name, separator] of [
    ['a form feed', '\f'],
    ['a line separator', '\u2028'],
    ['a paragraph separator', '\u2029'],
  ]) {
    it(`does not take ${name} for the end of a line`, () => {
      expect(readGuide(`Rule.${separator}${BEGIN}\nold\n${END}\n`).sections).toEqual([]);
      expect(readGuide(`${BEGIN}${separator}\nold\n${END}\n`).sections).toEqual([]);
    });
  }
});

describe('a guide an editor saves while the command asks its question', () => {
  const guide = '# Warehouse guide\n\nUse the staging account for inventory checks.\n';
  const edit = '\nRetain receipts for thirty days after each overseas shipment.\n';

  it('keeps what the editor saved when the answer is yes', async () => {
    const project = createProject({ 'AGENTS.md': guide }, () => {
      project.projectFiles.set('AGENTS.md', guide + edit);
    });

    await runSkillsCommand(ASK, project.io);

    expect(project.guide().startsWith(`${guide}${edit}\n${BEGIN}`)).toBe(true);
    expect(project.printed).toContain('Added to AGENTS.md.');
  });

  it('brings up to date a section that was added meanwhile, instead of adding a second', async () => {
    const withSection = `${guide}\n${oldSection('elsewhere')}\n`;
    const project = createProject({ 'AGENTS.md': guide }, () => {
      project.projectFiles.set('AGENTS.md', withSection);
    });

    await runSkillsCommand(ASK, project.io);

    expect(hasOneSection(project.guide())).toBe(true);
    expect(project.guide()).not.toContain('elsewhere');
    expect(project.printed).toContain('AGENTS.md: its Rocket State section is updated.');
  });

  it('leaves the guide as it is when what was saved has half a section', async () => {
    const broken = `${guide}\n${BEGIN}\nhalf\n`;
    const project = createProject({ 'AGENTS.md': guide }, () => {
      project.projectFiles.set('AGENTS.md', broken);
    });

    await runSkillsCommand(ASK, project.io);

    expect(project.guide()).toBe(broken);
  });

  it('works the guide out again when it changes between being read and being written', async () => {
    const project = createProject({ 'AGENTS.md': guide });
    const readFile = project.io.readFile;
    let reads = 0;
    project.io.readFile = (path) => {
      reads += 1;
      // The editor saves between the two reads the command makes before it writes
      if (path === 'AGENTS.md' && reads === 5) {
        project.projectFiles.set('AGENTS.md', guide + edit);
      }
      return readFile(path);
    };

    await runSkillsCommand(ADD, project.io);

    expect(project.guide().startsWith(`${guide}${edit}\n${BEGIN}`)).toBe(true);
  });

  it('writes nothing, and says so, when the guide keeps changing', async () => {
    const project = createProject({ 'AGENTS.md': guide });
    const readFile = project.io.readFile;
    let saves = 0;
    project.io.readFile = (path) => {
      if (path === 'AGENTS.md') {
        saves += 1;
        project.projectFiles.set('AGENTS.md', `${guide}\nSave ${saves}.\n`);
      }
      return readFile(path);
    };
    const written: string[] = [];
    project.io.writeFile = (path) => void written.push(path);

    await runSkillsCommand(ADD, project.io);

    expect(written.filter((path) => path === 'AGENTS.md')).toEqual([]);
    expect(project.printed).toContain(
      'AGENTS.md kept changing while this command wrote it: it is left as it is.',
    );
  });
});
