import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { readGuide } from '../src/mcp/guideSections';
import {
  findSection,
  runSkillsCommand,
  type SkillsCommandIo,
  type SkillsCommandOptions,
} from '../src/mcp/skillsCommand';

// Where `npx rocket-state skills` takes a line for one of its markers, read as
// CommonMark reads a document: only a line at the top level of the document,
// outside every container and block, is one. Everywhere else a marker is an
// example, and the text around it is the project's.

const skillsFolder = resolve(dirname(fileURLToPath(import.meta.url)), '../skills');
const BEGIN = '<!-- rocket-state:begin (written by `npx rocket-state skills`) -->';
const END = '<!-- rocket-state:end -->';
const RULE = 'Retention deletions require a second operator to approve.';
const FENCE = '```';

const OPTIONS: SkillsCommandOptions = {
  directory: '.claude/skills',
  agentsFile: 'AGENTS.md',
  agentsSection: 'add',
};

function createProject(files: Record<string, string>) {
  const projectFiles = new Map(Object.entries(files));
  const printed: string[] = [];
  const io: SkillsCommandIo = {
    readPackagedFile: (pathInSkills) => readFileSync(join(skillsFolder, pathInSkills), 'utf8'),
    readFile: (path) => projectFiles.get(path),
    writeFile: (path, text) => void projectFiles.set(path, text),
    print: (line) => void printed.push(line),
    isInteractive: false,
    confirm: async () => false,
  };
  return { io, projectFiles, printed };
}

type Verdict = { begin: number; end: number } | 'none' | 'incomplete';

/** What `findSection` says of `lines`, with the section given as the lines (from 1) of its markers. */
function verdictOf(lines: string[], lineEnding = '\n'): Verdict {
  const text = lines.join(lineEnding);
  const { place } = findSection(text);
  if (typeof place === 'string') {
    return place;
  }
  const lineAt = (offset: number) => text.slice(0, offset).split('\n').length;
  return { begin: lineAt(place.begin), end: lineAt(place.end) };
}

/** A section an earlier run wrote, with text in it that a refresh replaces. */
const OLD_SECTION = [BEGIN, '## State: Rocket State', '', 'old section', END];

interface Case {
  name: string;
  lines: string[];
  verdict: Verdict;
}

const EXAMPLES: Case[] = [
  {
    name: 'two list items, each with a fenced example indented to the item',
    lines: [
      '# Maintainer guide',
      '',
      '- This is an example of a section opener:',
      '',
      `    ${FENCE}html`,
      `  ${BEGIN}`,
      `    ${FENCE}`,
      '',
      '## Deployment',
      RULE,
      '',
      '- This is an example of a section closer:',
      '',
      `    ${FENCE}html`,
      `  ${END}`,
      `    ${FENCE}`,
      '',
    ],
    verdict: 'none',
  },
  {
    name: 'a nested list item with a fence at its own margin',
    lines: [
      '- Outer',
      '  - Inner',
      '',
      `    ${FENCE}`,
      `    ${BEGIN}`,
      `    ${FENCE}`,
      RULE,
      '- Outer',
      '  - Inner',
      `    ${FENCE}`,
      `    ${END}`,
      `    ${FENCE}`,
    ],
    verdict: 'none',
  },
  {
    name: 'ordered items, "1." and "1)", with fences indented three columns',
    lines: [
      '1. Open with:',
      '',
      `   ${FENCE}`,
      `   ${BEGIN}`,
      `   ${FENCE}`,
      '',
      RULE,
      '',
      '1) Close with:',
      `   ~~~`,
      `   ${END}`,
      `   ~~~`,
    ],
    verdict: 'none',
  },
  {
    name: 'list items whose first line is the fence',
    lines: [
      `- ${FENCE}html`,
      `  ${BEGIN}`,
      `  ${FENCE}`,
      RULE,
      `- ${FENCE}html`,
      `  ${END}`,
      `  ${FENCE}`,
    ],
    verdict: 'none',
  },
  {
    name: 'fences inside block quotes',
    lines: [`> ${FENCE}`, `> ${BEGIN}`, `> ${FENCE}`, '', RULE, '', `> ${FENCE}`, `> ${END}`],
    verdict: 'none',
  },
  {
    name: 'block quotes inside list items, with no fence',
    lines: [`- > ${BEGIN}`, '', RULE, '', `- > ${END}`],
    verdict: 'none',
  },
  {
    name: 'markers in list items, outside any fence',
    lines: ['- Opener:', '', `  ${BEGIN}`, '', RULE, '', '1. Closer:', '', `   ${END}`],
    verdict: 'none',
  },
  {
    name: 'a lazy continuation line, which keeps its list item open',
    lines: [
      '- An item whose paragraph',
      'goes on at the margin.',
      '',
      `  ${BEGIN}`,
      '',
      RULE,
      '',
      '- Another item whose paragraph',
      'goes on at the margin.',
      '',
      `  ${END}`,
    ],
    verdict: 'none',
  },
  {
    name: 'tabs as the indentation of a list item',
    lines: [
      '-\tOpener:',
      '',
      `\t${FENCE}`,
      `\t${BEGIN}`,
      `\t${FENCE}`,
      RULE,
      '-\tCloser:',
      '',
      `  \t${END}`,
    ],
    verdict: 'none',
  },
  {
    name: 'items that start blank, whose content is on the next line',
    lines: ['-', `  ${BEGIN}`, RULE, '-   ', `  ${END}`],
    verdict: 'none',
  },
  {
    name: 'an item that starts with indented code (§5.2, rule 2: its margin is one space past the marker)',
    lines: ['-      code in an item', `  ${BEGIN}`, RULE, '-      more code', `  ${END}`],
    verdict: 'none',
  },
  {
    name: 'an indented line that goes on with a paragraph',
    lines: ['Some text', `    ${BEGIN}`, RULE, 'More text', `    ${END}`],
    verdict: 'none',
  },
  {
    name: 'an HTML tag alone on its line after a setext heading, which opens a block',
    lines: ['Title', '===', '<custom-tag>', BEGIN, RULE, END],
    verdict: 'none',
  },
  {
    name: 'an HTML block opened before the marker (§4.6: the marker is part of it)',
    lines: ['<details>', BEGIN, '</details>', '', RULE, '', '<pre>', END, '', '</pre>'],
    verdict: 'none',
  },
  {
    name: 'a comment of several lines, which the begin marker closes',
    lines: ['<!-- Notes for maintainers', BEGIN, RULE, END],
    verdict: 'none',
  },
];

const EVERY_EXAMPLE = EXAMPLES.flatMap((example) => [...example.lines, '', '# Next', '']);

const SECTIONS: Case[] = [
  { name: 'a section alone', lines: OLD_SECTION, verdict: { begin: 1, end: 5 } },
  {
    name: 'a section after a fence left open in a list item that has ended',
    lines: ['- Example:', '', `  ${FENCE}`, `  ${BEGIN}`, '', RULE, '', ...OLD_SECTION],
    verdict: { begin: 8, end: 12 },
  },
  {
    name: 'a section right after a paragraph, which its first marker interrupts',
    lines: ['Our rules.', ...OLD_SECTION],
    verdict: { begin: 2, end: 6 },
  },
  {
    name: 'a section after a list item that is empty, which a blank line ends (§5.2, rule 3)',
    lines: ['-', '', `  ${BEGIN}`, 'old section', END],
    verdict: { begin: 3, end: 5 },
  },
  {
    name: 'a section after lines that cannot interrupt a paragraph, and so go on with it',
    lines: ['Text', '2. is no list', '*', '<custom-tag>', '', `   ${BEGIN}`, 'old section', END],
    verdict: { begin: 6, end: 8 },
  },
  {
    name: 'a section that ends right after a list item, as the written one does',
    lines: [BEGIN, '## State: Rocket State', '', '- In tests, call it.', END],
    verdict: { begin: 1, end: 5 },
  },
  {
    name: 'a section right after a lazy line of a block quote',
    lines: ['> A quote', 'that goes on lazily', ...OLD_SECTION],
    verdict: { begin: 3, end: 7 },
  },
  {
    name: 'a section whose markers are indented by up to three spaces',
    lines: [`   ${BEGIN}`, 'old section', `  ${END}`],
    verdict: { begin: 1, end: 3 },
  },
  {
    name: 'a section after every kind of example above',
    lines: [...EVERY_EXAMPLE, ...OLD_SECTION],
    verdict: { begin: EVERY_EXAMPLE.length + 1, end: EVERY_EXAMPLE.length + 5 },
  },
  {
    name: 'a begin marker at the top level whose end is only shown in a list item',
    lines: [BEGIN, RULE, '', `- ${END}`],
    verdict: 'incomplete',
  },
];

describe('the markers that make a section of AGENTS.md', () => {
  describe('are not taken where they are only shown', () => {
    for (const { name, lines, verdict } of EXAMPLES) {
      it(name, () => {
        expect(verdictOf(lines)).toEqual(verdict);
      });
    }
  });

  describe('are taken at the top level of the document', () => {
    for (const { name, lines, verdict } of SECTIONS) {
      it(name, () => {
        expect(verdictOf(lines)).toEqual(verdict);
      });
    }
  });

  it('are read the same with CRLF line endings', () => {
    for (const { lines, verdict } of [...EXAMPLES, ...SECTIONS]) {
      expect(verdictOf(lines, '\r\n')).toEqual(verdict);
    }
  });

  it('say which lines are only examples', () => {
    expect(findSection(EXAMPLES[0].lines.join('\n')).shownMarkerLines).toEqual([6, 15]);
  });
});

describe('npx rocket-state skills, with markers shown as examples', () => {
  const testersGuide = `${EXAMPLES[0].lines.join('\n')}`;

  it('keeps the policy between two examples in list items, and adds its section at the end', async () => {
    const { io, projectFiles } = createProject({ 'AGENTS.md': testersGuide });

    await runSkillsCommand(OPTIONS, io);
    await runSkillsCommand(OPTIONS, io);

    const updated = projectFiles.get('AGENTS.md') as string;
    expect(updated.startsWith(testersGuide.trimEnd())).toBe(true);
    expect(updated).toContain(RULE);
    expect(updated.split(BEGIN)).toHaveLength(3);
  });

  it('says which marker lines it took for examples', async () => {
    const { io, printed } = createProject({ 'AGENTS.md': testersGuide });

    await runSkillsCommand(OPTIONS, io);

    expect(printed.join('\n')).toContain(
      'AGENTS.md: the Rocket State markers on lines 6, 15 are inside a list item',
    );
  });

  it('says so of a single one too, when it finds no whole section', async () => {
    const { io, printed } = createProject({ 'AGENTS.md': `- Opener:\n\n  ${BEGIN}\n` });

    await runSkillsCommand({ ...OPTIONS, agentsSection: 'skip' }, io);

    expect(printed.join('\n')).toContain('the Rocket State marker on line 3 is inside');
  });

  it('says nothing of examples when it brings the section up to date', async () => {
    const guide = ['- Opener:', '', `  ${BEGIN}`, '', ...OLD_SECTION, ''].join('\n');
    const { io, printed } = createProject({ 'AGENTS.md': guide });

    await runSkillsCommand(OPTIONS, io);

    expect(printed).toContain('AGENTS.md: its Rocket State section is updated.');
    expect(printed.join('\n')).not.toContain('an example of a marker');
  });

  it('keeps the CRLF line endings of a file it adds the section to', async () => {
    const guide = testersGuide.replace(/\n/g, '\r\n');
    const { io, projectFiles } = createProject({ 'AGENTS.md': guide });

    await runSkillsCommand(OPTIONS, io);

    const updated = projectFiles.get('AGENTS.md') as string;
    expect(updated.startsWith(guide.trimEnd())).toBe(true);
    expect(updated.replace(/\r\n/g, '')).not.toContain('\n');
  });

  it('brings a section of a CRLF file up to date in place, CRLF and all', async () => {
    const guide = ['# Ours', '', ...OLD_SECTION, '', 'After.', ''].join('\r\n');
    const { io, projectFiles } = createProject({ 'AGENTS.md': guide });

    await runSkillsCommand(OPTIONS, io);

    const updated = projectFiles.get('AGENTS.md') as string;
    expect(updated).not.toContain('old section');
    expect(updated.startsWith(`# Ours\r\n\r\n${BEGIN}\r\n`)).toBe(true);
    expect(updated.endsWith(`${END}\r\n\r\nAfter.\r\n`)).toBe(true);
    expect(updated.replace(/\r\n/g, '')).not.toContain('\n');
  });

  it('brings up to date a section that ends the file without a newline', async () => {
    const guide = ['# Ours', '', ...OLD_SECTION].join('\n');
    const { io, projectFiles } = createProject({ 'AGENTS.md': guide });

    await runSkillsCommand(OPTIONS, io);

    const updated = projectFiles.get('AGENTS.md') as string;
    expect(updated.startsWith(`# Ours\n\n${BEGIN}\n## State: Rocket State`)).toBe(true);
    expect(updated.endsWith(END)).toBe(true);
    expect(updated).not.toContain('old section');
  });
});

/**
 * Pieces of guide text, each closed in itself and each showing markers as examples,
 * from which the random test below builds documents around a real section.
 */
const PIECES: string[][] = [
  ...EXAMPLES.map((example) => example.lines),
  ['Plain text with a rule.', RULE],
  [`    ${BEGIN}`, `\t${END}`],
  [FENCE, BEGIN, FENCE],
  ['````markdown', FENCE, END, FENCE, '````'],
  ['- One', '  - Two', '    - Three', '', `      ${BEGIN}`],
  ['10) Ten', '', `    ${END}`],
  ['> Quoted', '> - and listed', '>', `>   ${BEGIN}`],
  [`- ${FENCE}`, `  ${END}`],
  ['* Lazy', 'line', `  ${END}`],
];

/** A small seeded generator (mulberry32), so that a failure names a seed that repeats it. */
function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** How a random guide may end: a block left open, of each kind, or none. */
const OPEN_ENDINGS: string[] = [
  '',
  `${FENCE}sh\nnpm run verify`,
  '~~~~\ncode\n',
  `- Run:\n\n  ${FENCE}\n  npm test`,
  `> ${FENCE}\n> npm test`,
  '- An item that is still open',
  '> A quote that is still open',
  '<div>\nan HTML block that a blank line ends',
  '<!-- Pending notes\nnot closed',
  '<script>\nlet pending;',
];

/** The lines of `text`, each with its ending: `\n`, `\r` or `\r\n` (CommonMark §2.1). */
const linesWithEndings = (text: string) => text.match(/[^\r\n]*(?:\r\n|\r|\n)|[^\r\n]+$/g) ?? [];
/** The lines that hold more than spaces and tabs, each with its ending. */
const textLines = (text: string) => linesWithEndings(text).filter((line) => line.trim() !== '');
/** The endings in `text`. */
const endingsIn = (text: string) => text.match(/\r\n|\r|\n/g) ?? [];

/**
 * `true` for a line the command may add to end the guide's last block: a closing fence, or
 * the text that ends an HTML block, behind any quote markers.
 */
function endsABlock(line: string): boolean {
  const text = line.replace(/^[> ]*/, '').trimEnd();
  return text === '-->' || text === '</script>' || /^(?:`{3,}|~{3,})$/.test(text);
}

/** Endings of one kind, or of each kind at random ("mixed"), one per line feed of `text`. */
function withEndings(text: string, kind: string, random: () => number): string {
  const kinds = ['\n', '\r\n', '\r'];
  return text.replace(/\n/g, () => (kind === 'mixed' ? kinds[Math.floor(random() * 3)] : kind));
}

/**
 * The invariant of every run, byte for byte, line endings included: every byte the
 * user wrote outside the sections an earlier run wrote is still there, in order.
 * Outside the section, the only bytes the command may add are one line that ends the
 * block the guide ended in (a fence, `-->`, `</script>`) and blank lines, all with the
 * ending of the line they follow; it may take out a later section, with blank lines
 * next to it. Guides end their lines in LF, CRLF, CR, and a mix of the three.
 */
async function checkRandomGuide(seed: number): Promise<void> {
  const random = createRandom(seed);
  const pick = <Item>(items: Item[]) => items[Math.floor(random() * items.length)];
  const pickPieces = () =>
    Array.from({ length: Math.floor(random() * 4) }, () => pick(PIECES).join('\n'));
  const endingKind = pick(['\n', '\r\n', '\r', 'mixed']);
  const sectionCount = Math.floor(random() * 4);
  const ending = pick(OPEN_ENDINGS);
  const byteOrderMark = random() < 0.2 ? '\uFEFF' : '';
  // The user's text: `parts[0]` before the first section, `parts[n]` after the n-th
  const parts: string[] = [];
  if (sectionCount === 0) {
    parts.push([...pickPieces(), ending].filter((piece) => piece !== '').join('\n\n'));
  } else {
    parts.push([...pickPieces(), ''].join('\n\n'));
    for (let index = 1; index < sectionCount; index += 1) {
      parts.push(['', ...pickPieces(), ''].join('\n\n'));
    }
    parts.push(['', ...pickPieces(), ending].join('\n\n'));
  }
  const userParts = parts.map((part, index) =>
    withEndings(index === 0 ? byteOrderMark + part : part, endingKind, random),
  );
  const oldSections = userParts
    .slice(1)
    .map(() => withEndings(OLD_SECTION.join('\n'), endingKind, random));
  const guide = userParts.map((part, index) => part + (oldSections[index] ?? '')).join('');
  const { io, projectFiles } = createProject({ 'AGENTS.md': guide });

  await runSkillsCommand(OPTIONS, io);
  const updated = projectFiles.get('AGENTS.md') as string;
  await runSkillsCommand(OPTIONS, io);

  const failure = `seed ${seed}`;
  expect(projectFiles.get('AGENTS.md'), `${failure}: a second run changes nothing`).toBe(updated);
  const reading = readGuide(updated);
  expect(reading.isIncomplete, failure).toBe(false);
  const [{ begin, end }, ...keptSections] = reading.sections;
  // A later section stays only when its removal would move the text after it
  for (const kept of keptSections) {
    expect(oldSections, failure).toContain(updated.slice(kept.begin, kept.end));
  }
  expect(updated.slice(begin, end), failure).not.toContain('old section');
  // What the command writes takes the ending of the line it follows (`\n` when there is none)
  const textBefore = sectionCount === 0 ? guide : userParts[0];
  const endingsBefore = endingsIn(textBefore);
  const expectedEnding = endingsBefore[endingsBefore.length - 1] ?? endingsIn(guide)[0] ?? '\n';
  const written = sectionCount === 0 ? updated.slice(guide.length) : updated.slice(begin, end);
  expect(new Set(endingsIn(written)), `${failure}: endings written`).toEqual(
    new Set([expectedEnding]),
  );
  if (sectionCount === 0) {
    // Everything the guide had, then perhaps one line that ends its last block, blank lines
    // and the section
    expect(updated.startsWith(guide), failure).toBe(true);
    const added = textLines(updated.slice(guide.length, begin));
    expect(added.every(endsABlock), `${failure}: ${JSON.stringify(added)}`).toBe(true);
    expect([added.length <= 1, keptSections.length], failure).toEqual([true, 0]);
    expect(updated.slice(end), failure).toBe(expectedEnding);
    return;
  }
  expect(updated.slice(0, begin), failure).toBe(userParts[0]);
  if (sectionCount === 1) {
    expect(updated.slice(end), failure).toBe(userParts[1]);
  }
  // Every line the user wrote after the first section is there, ending and all, around
  // the sections that stayed
  let rest = updated.slice(end);
  for (const kept of keptSections.reverse()) {
    rest = rest.slice(0, kept.begin - end) + rest.slice(kept.end - end);
  }
  expect(textLines(rest), failure).toEqual(userParts.slice(1).flatMap(textLines));
}

describe('a run, around examples of every shape', () => {
  it('keeps every byte the user wrote outside the sections, in order, in 400 random guides', async () => {
    for (let seed = 1; seed <= 400; seed += 1) {
      await checkRandomGuide(seed);
    }
  });
});
