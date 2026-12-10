/**
 * Where the sections `npx rocket-state skills` wrote are in a guide (`AGENTS.md`),
 * read as CommonMark reads the guide's block structure (`MarkdownBlocks`).
 */
import { type GuideLine, splitLines } from './guideLines';
import { MarkdownBlocks } from './markdownBlocks';

/** What a section is kept between, so that a later run can bring it up to date in place. */
export const SECTION_BEGIN = '<!-- rocket-state:begin (written by `npx rocket-state skills`) -->';
export const SECTION_END = '<!-- rocket-state:end -->';

/** One whole section: where its markers are in the text, and on which lines (from 1). */
export interface GuideSection {
  begin: number;
  end: number;
  firstLine: number;
  lastLine: number;
}

export interface GuideReading {
  /** The whole sections, in the order of the guide. */
  sections: GuideSection[];
  /** A begin marker without an end marker after it, before the next begin marker or the end. */
  isIncomplete: boolean;
  /** The lines (from 1) of markers that are only shown, as examples. */
  shownMarkerLines: number[];
  /** The block structure as the last line left it: what is still open at the end. */
  blocks: MarkdownBlocks;
}

/**
 * A line's text as Markdown reads it. A byte order mark an editor put in front of the
 * file is no part of its first line (cmark skips it too): it stays in the file, and
 * the line is read without it.
 */
function readableText(index: number, line: GuideLine): string {
  return index === 0 && line.text.startsWith('\uFEFF') ? line.text.slice(1) : line.text;
}

/**
 * Whether the last line of `text` begins a block of the document itself, in no list
 * item or block quote that was open before it.
 */
export function lastLineStartsAtTopLevel(text: string): boolean {
  const blocks = new MarkdownBlocks();
  for (const [index, line] of splitLines(text).entries()) {
    blocks.readLine(readableText(index, line));
  }
  return blocks.startsAtTopLevel;
}

/**
 * A section is the text between a line that is the begin marker and the first line
 * after it that is the end marker. A begin marker without that (its end was lost in
 * a merge, or the marker is there twice) is no section to write over: what follows it
 * may be the project's own.
 *
 * A marker counts only where this command writes one: a line of its own at the top
 * level of the document, outside every list item, block quote, code block and HTML
 * block, with nothing but spaces and tabs around it. Anywhere else it is shown, as an
 * example of what a marker looks like, and what lies between two examples is the
 * project's text. When in doubt it is not a section: taking an example for one would
 * delete the text between two examples, and missing a real one only adds a second,
 * which the project sees.
 */
export function readGuide(text: string): GuideReading {
  const blocks = new MarkdownBlocks();
  const sections: GuideSection[] = [];
  const shownMarkerLines: number[] = [];
  let isIncomplete = false;
  let opened: { offset: number; line: number } | undefined;
  for (const [index, line] of splitLines(text).entries()) {
    const lineText = readableText(index, line);
    const startsTopLevelBlock = blocks.readLine(lineText);
    const marker = lineText.replace(/^[ \t]+|[ \t]+$/g, '');
    if (marker !== SECTION_BEGIN && marker !== SECTION_END) {
      continue;
    }
    if (!startsTopLevelBlock) {
      shownMarkerLines.push(index + 1);
      continue;
    }
    if (marker === SECTION_BEGIN) {
      isIncomplete ||= opened !== undefined;
      opened = { offset: line.start + line.text.indexOf(SECTION_BEGIN), line: index + 1 };
      continue;
    }
    if (opened !== undefined) {
      const end = line.start + line.text.indexOf(SECTION_END) + SECTION_END.length;
      sections.push({ begin: opened.offset, end, firstLine: opened.line, lastLine: index + 1 });
      opened = undefined;
    }
  }
  return {
    sections,
    isIncomplete: isIncomplete || opened !== undefined,
    shownMarkerLines,
    blocks,
  };
}
