/**
 * The guide (`AGENTS.md`) with the section of `npx rocket-state skills` put in: added
 * at the end, or brought up to date where an earlier run wrote it. Only the text is
 * worked out here; `skillsCommand.ts` reads and writes the file.
 */
import { endingAt, endOf, type GuideLine, isBlank, splitLines } from './guideLines';
import { type GuideSection, lastLineStartsAtTopLevel, readGuide } from './guideSections';

export type GuidePlan =
  | {
      kind: 'write';
      text: string;
      /** Whether the guide had a section, which `text` brings up to date. */
      hadSection: boolean;
      /** The sections after the first, which an earlier run also wrote and `text` leaves out. */
      removed: GuideSection[];
      /** The sections after the first that `text` keeps: without them, what follows would move. */
      kept: GuideSection[];
      /** The block the guide ended in that `text` ends: the line that opened it, and the one that ends it. */
      closedBlock: { line: number; closing: string } | undefined;
    }
  /** A begin marker without its end: what follows it may be the project's own. */
  | { kind: 'incomplete' }
  /** Read back, the guide would not have the sections it should (`found` whole ones). */
  | { kind: 'unreadable'; found: number };

/**
 * What the guide becomes. The result is read back before it is offered: it must have
 * one whole section more than the sections it keeps (see `withoutSection`), every
 * marker at the top level of the document and none half-open, or nothing is written.
 */
export function planGuide(text: string | undefined, section: string): GuidePlan {
  const guide = text ?? '';
  const lines = splitLines(guide);
  const reading = readGuide(guide);
  if (reading.isIncomplete) {
    return { kind: 'incomplete' };
  }
  const [first, ...others] = reading.sections;
  const removed: GuideSection[] = [];
  const kept: GuideSection[] = [];
  let closedBlock: { line: number; closing: string } | undefined;
  let nextText: string;
  if (first === undefined) {
    const closing = reading.blocks.closingLine;
    if (closing !== undefined) {
      closedBlock = { line: reading.blocks.lastBlockLine, closing };
    }
    nextText = withSectionAdded(guide, lines, section, closing);
  } else {
    // From the last one back, so that the places of those before it stay where they were
    nextText = guide;
    for (const other of others.reverse()) {
      const removal = withoutSection(nextText, other);
      if (removal === undefined) {
        kept.unshift(other);
        continue;
      }
      removed.unshift(other);
      nextText = removal;
    }
    // (Written with the line ending of the guide where it goes, so that a CR or CRLF guide stays one)
    const sectionText = section.replace(/\n/g, endingAt(lines, first.firstLine - 1));
    nextText = nextText.slice(0, first.begin) + sectionText + nextText.slice(first.end);
  }
  const check = readGuide(nextText);
  if (check.isIncomplete || check.sections.length !== 1 + kept.length) {
    return { kind: 'unreadable', found: check.sections.length };
  }
  return {
    kind: 'write',
    text: nextText,
    hadSection: first !== undefined,
    removed,
    kept,
    closedBlock,
  };
}

/**
 * The guide with the section after everything it holds, every byte of it kept: after
 * the line that ends the block the guide ends in, when a blank line would not (a
 * fenced code block, an HTML comment, a `<script>`, which read the same ended at the
 * end of the guide as open to it), and after a blank line, which ends a paragraph, a
 * list item, a block quote and an HTML block that ends at one. What is added takes the
 * ending of the guide's last line that has one.
 */
function withSectionAdded(
  text: string,
  lines: GuideLine[],
  section: string,
  closingLine: string | undefined,
): string {
  const lastIndex = lines.length - 1;
  const ending = endingAt(lines, lastIndex);
  const sectionText = `${section.replace(/\n/g, ending)}${ending}`;
  if (text === '') {
    return sectionText;
  }
  // The last line that is a line of the guide: the one before the empty text after a final ending
  const last = lines[lastIndex].text === '' ? lines[lastIndex - 1] : lines[lastIndex];
  let head = last === lines[lastIndex] ? `${text}${ending}` : text;
  let endsWithBlankLine = isBlank(last);
  if (closingLine !== undefined) {
    head += `${closingLine}${ending}`;
    endsWithBlankLine = false;
  }
  return endsWithBlankLine ? head + sectionText : `${head}${ending}${sectionText}`;
}

/**
 * The guide without a section that an earlier run also wrote: its lines and the blank
 * lines after it go, and where it stood the blank lines before it stay (or one is put
 * in, with the ending of the line before it, so that the text on either side does not
 * become one paragraph). A section that ends the guide takes the blank lines before it
 * with it. Every other line keeps its ending.
 *
 * The line after the section's end marker begins a block of the document itself. If
 * without the section it would not (text indented by two spaces after a list item
 * would become part of the item), the section stays: `undefined`. Only blank lines may
 * be put in, and no number of them ends a list item.
 */
function withoutSection(text: string, section: GuideSection): string | undefined {
  const lines = splitLines(text);
  const firstIndex = section.firstLine - 1;
  let next = section.lastLine;
  while (next < lines.length && isBlank(lines[next])) {
    next += 1;
  }
  let previous = firstIndex - 1;
  if (next === lines.length) {
    while (isBlank(lines[previous])) {
      previous -= 1;
    }
    return text.slice(0, endOf(lines[previous]));
  }
  const before = text.slice(0, lines[firstIndex].start);
  const head = isBlank(lines[previous]) ? before : before + lines[previous].ending;
  return lastLineStartsAtTopLevel(head + lines[next].text)
    ? head + text.slice(lines[next].start)
    : undefined;
}
