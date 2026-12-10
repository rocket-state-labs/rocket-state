/**
 * `npx rocket-state skills`: puts the two skills a coding agent learns Rocket State
 * from into the project, and offers a section for the project's `AGENTS.md` that
 * tells every agent to use them.
 *
 * Everything that touches the real machine (files, the terminal) comes in through
 * `SkillsCommandIo`, so the command is tested without either.
 */
import { type GuideSection, readGuide, SECTION_BEGIN, SECTION_END } from './guideSections';
import { type GuidePlan, planGuide } from './guideUpdate';

type GuideRefusal = Exclude<GuidePlan, { kind: 'write' }>;
type GuideWrite = GuidePlan & { kind: 'write' };

/** The skills this command installs: each is a folder with a `SKILL.md`, in the package's `skills/`. */
export const SKILL_NAMES = ['rocket-state', 'rocket-state-mcp'] as const;

/** Where Claude Code looks for a project's skills. Another agent's folder is given with `--dir`. */
export const DEFAULT_SKILLS_DIRECTORY = '.claude/skills';
export const DEFAULT_AGENTS_FILE = 'AGENTS.md';

export interface SkillsCommandOptions {
  /** The folder the skills go into, as the user wrote it (relative to where the command runs). */
  directory: string;
  agentsFile: string;
  /** Whether to add the section: asked on a terminal, or settled by `--yes` / `--no-agents`. */
  agentsSection: 'ask' | 'add' | 'skip';
}

export interface SkillsCommandIo {
  /** Reads a file of the package's own `skills/` folder. */
  readPackagedFile(pathInSkills: string): string;
  /** A file of the project, or `undefined` when there is none. */
  readFile(path: string): string | undefined;
  /** Writes a file of the project, creating the folders above it. */
  writeFile(path: string, text: string): void;
  print(line: string): void;
  /** `true` when a person is at the terminal and can be asked. */
  isInteractive: boolean;
  /** Asks a yes-or-no question; anything but a yes is a no. */
  confirm(question: string): Promise<boolean>;
}

function joinPath(directory: string, ...parts: string[]): string {
  return [directory.replace(/\/+$/, ''), ...parts].join('/');
}

/** Writes one file and says whether the project had it, had another version of it, or had this one. */
function installFile(io: SkillsCommandIo, path: string, text: string): string {
  const current = io.readFile(path);
  if (current === text) {
    return 'up to date';
  }
  io.writeFile(path, text);
  return current === undefined ? 'added' : 'updated';
}

/** The section as it goes into `AGENTS.md`: the packaged text, pointing at where the skills now are. */
function buildSection(io: SkillsCommandIo, directory: string): string {
  const folder = directory.replace(/\/+$/, '');
  // (Given as a function, the folder is put in as it is: in a replacement string,
  // `$&` and `$'` of a folder's name would stand for parts of the text)
  const body = io
    .readPackagedFile('agents-section.md')
    .replace(/\{\{SKILLS_DIR\}\}/g, () => folder)
    .replace(/\r\n?/g, '\n')
    .trim();
  return `${SECTION_BEGIN}\n${body}\n${SECTION_END}`;
}

/** Where the first section an earlier run wrote is in `agentsText`, or what is wrong with it. */
export type SectionPlace = { begin: number; end: number } | 'none' | 'incomplete';

/** What `findSection` found: the section, and the lines (from 1) of markers that are only shown. */
export interface SectionSearch {
  place: SectionPlace;
  shownMarkerLines: number[];
}

/** The first whole section of `agentsText` (see `readGuide`). */
export function findSection(agentsText: string): SectionSearch {
  const { sections, isIncomplete, shownMarkerLines } = readGuide(agentsText);
  const first = sections[0];
  if (isIncomplete) {
    return { place: 'incomplete', shownMarkerLines };
  }
  return { place: first === undefined ? 'none' : first, shownMarkerLines };
}

/** Says which marker lines were taken for examples, when that is why no section was brought up to date. */
function printShownMarkers(io: SkillsCommandIo, agentsFile: string, lines: number[]): void {
  if (lines.length === 0) {
    return;
  }
  const where =
    lines.length === 1
      ? `the Rocket State marker on line ${lines[0]} is`
      : `the Rocket State markers on lines ${lines.join(', ')} are`;
  io.print(`${agentsFile}: ${where} inside a list item, a block quote, a code`);
  io.print('block or an HTML block: an example of a marker, not a section this command wrote.');
  io.print('Nothing around them is changed.');
}

/** Says why the guide is left as it is. */
function printRefusal(io: SkillsCommandIo, agentsFile: string, plan: GuideRefusal): void {
  if (plan.kind === 'incomplete') {
    // Never guessed at: writing over it could take the project's own text with it
    io.print(`${agentsFile} has the first line of a Rocket State section, but not its`);
    io.print(`last (${SECTION_END}). The file is left as it is. Take that`);
    io.print(
      'first line out, or put the last line back where the section ends, and run this again.',
    );
    return;
  }
  // (Not met with any guide: the packaged section would have to leave a block open)
  io.print(`${agentsFile}: with the section put in, it would be read as having ${plan.found}`);
  io.print('whole Rocket State sections, not the one it should have. The file is left as it is.');
}

const linesOf = (sections: GuideSection[]) =>
  sections.map((section) => `${section.firstLine}-${section.lastLine}`).join(', ');

/** Says what the guide got besides the section, and what of it was left where it is. */
function printChanges(io: SkillsCommandIo, agentsFile: string, plan: GuideWrite): void {
  const { closedBlock, removed, kept } = plan;
  if (closedBlock !== undefined) {
    io.print(`${agentsFile} ended inside the block that line ${closedBlock.line} opens: it is`);
    io.print(
      `ended there with ${closedBlock.closing.trim()}, on a line of its own, before the section.`,
    );
  }
  if (removed.length > 0) {
    const others = removed.length === 1 ? 'the other one, on lines' : 'the others, on lines';
    io.print(
      `${agentsFile} had ${1 + removed.length + kept.length} Rocket State sections (a merge, perhaps):`,
    );
    io.print(`the first is brought up to date, and ${others} ${linesOf(removed)}, removed.`);
  }
  if (kept.length > 0) {
    io.print(`${agentsFile}: left where it is, a Rocket State section this command also wrote`);
    io.print(`(lines ${linesOf(kept)}): without it, the indented text after it would become part`);
    io.print(
      'of the list item before it. Take it out by hand, keeping that text where it belongs.',
    );
  }
}

/** How many times the guide is read again when it changed between being read and being written. */
const ATTEMPTS_TO_WRITE_GUIDE = 3;

/**
 * Puts the section into the guide as the guide is now. The guide is read here, and
 * not before a question was asked: an editor may have saved it while the person was
 * answering. It is read once more right before it is written, and worked out again
 * when it changed; only a save in the moment between that read and the write is
 * still lost (Node has no write that fails when the file changed).
 */
function writeGuide(io: SkillsCommandIo, options: SkillsCommandOptions, section: string): void {
  for (let attempt = 0; attempt < ATTEMPTS_TO_WRITE_GUIDE; attempt += 1) {
    const agentsText = io.readFile(options.agentsFile);
    const plan = planGuide(agentsText, section);
    if (plan.kind !== 'write') {
      printRefusal(io, options.agentsFile, plan);
      return;
    }
    if (plan.text === agentsText) {
      printChanges(io, options.agentsFile, plan);
      io.print(`${options.agentsFile}: its Rocket State section is up to date.`);
      return;
    }
    if (io.readFile(options.agentsFile) !== agentsText) {
      continue;
    }
    io.writeFile(options.agentsFile, plan.text);
    printChanges(io, options.agentsFile, plan);
    io.print(
      plan.hadSection
        ? `${options.agentsFile}: its Rocket State section is updated.`
        : `Added to ${options.agentsFile}.`,
    );
    return;
  }
  io.print(`${options.agentsFile} kept changing while this command wrote it: it is left as it is.`);
  io.print('Run this again when it is saved.');
}

export async function runSkillsCommand(
  options: SkillsCommandOptions,
  io: SkillsCommandIo,
): Promise<void> {
  io.print(`Rocket State skills, in ${options.directory}:`);
  for (const name of SKILL_NAMES) {
    const path = joinPath(options.directory, name, 'SKILL.md');
    const outcome = installFile(io, path, io.readPackagedFile(`${name}/SKILL.md`));
    io.print(`  ${outcome.padEnd(10)} ${path}`);
  }
  io.print('');
  io.print('  rocket-state      how to write code with the library: its rules, its API, the');
  io.print('                    mistakes to check for, and where in the docs to read more.');
  io.print("  rocket-state-mcp  how to see the running app's state and what each change caused,");
  io.print('                    through `npx rocket-state mcp`.');
  io.print('');

  const section = buildSection(io, options.directory);
  const agentsText = io.readFile(options.agentsFile);
  const plan = planGuide(agentsText, section);
  const hasSection = plan.kind === 'write' && plan.hadSection;
  if (!hasSection && agentsText !== undefined) {
    printShownMarkers(io, options.agentsFile, readGuide(agentsText).shownMarkerLines);
  }
  if (plan.kind !== 'write') {
    printRefusal(io, options.agentsFile, plan);
    return;
  }
  if (hasSection && options.agentsSection === 'skip') {
    io.print(`${options.agentsFile}: left as it is (--no-agents).`);
    return;
  }
  if (hasSection) {
    // The project said yes on an earlier run: the section follows the installed version
    writeGuide(io, options, section);
    return;
  }

  io.print('Recommended: tell every agent that works here to use them. This section, added to');
  io.print(
    `${options.agentsFile}, does that for Claude Code, Codex, Cursor and others that read it:`,
  );
  io.print('');
  for (const line of section.split('\n')) {
    io.print(`  ${line}`);
  }
  io.print('');

  let shouldAdd = options.agentsSection === 'add';
  if (options.agentsSection === 'ask' && io.isInteractive) {
    shouldAdd = await io.confirm(`Add this section to ${options.agentsFile}? [y/N] `);
  }
  if (shouldAdd) {
    writeGuide(io, options, section);
    return;
  }
  io.print(`Not added. To add it later: npx rocket-state skills --yes`);
}
