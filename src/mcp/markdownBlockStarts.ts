/**
 * How a block starts, in CommonMark 0.31.2 (https://spec.commonmark.org/0.31.2/):
 * the first characters of a line, at the column where its containers leave it,
 * that open a block quote, a list item, a code block, an HTML block or a heading.
 * `markdownBlocks.ts` tries them in the order the specification's own parser does.
 */
import type { MarkdownLine } from './markdownLine';

/** §4.2: one to six `#`, then a space, a tab or the end of the line. */
export const ATX_HEADING = /^#{1,6}(?:[ \t]+|$)/;
/** §4.5: three backticks or more with no backtick after them on the line, or three tildes or more. */
export const OPENING_FENCE = /^(?:`{3,}(?!.*`)|~{3,})/;
/** §4.5: a closing fence has nothing but spaces and tabs after it. */
export const CLOSING_FENCE = /^(`{3,}|~{3,})[ \t]*$/;
/** §4.3: a setext underline, which ends the paragraph above it. */
export const SETEXT_UNDERLINE = /^(?:=+|-+)[ \t]*$/;
/** §4.1: three or more of one of `*`, `-`, `_`, with spaces or tabs between them. */
export const THEMATIC_BREAK = /^(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/;
/** §5.2: a bullet list marker. */
const BULLET_MARKER = /^[-+*]/;
/** §5.2: an ordered list marker: one to nine digits, then `.` or `)`. */
const ORDERED_MARKER = /^(\d{1,9})[.)]/;

const BLOCK_TAG_NAMES =
  'address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|' +
  'dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|' +
  'header|hr|html|iframe|legend|li|link|main|menu|menuitem|nav|noframes|ol|optgroup|option|p|' +
  'param|search|section|summary|table|tbody|td|tfoot|th|thead|title|tr|track|ul';
const ATTRIBUTE =
  '(?:\\s+[a-zA-Z_:][a-zA-Z0-9_.:-]*(?:\\s*=\\s*(?:[^"\'=<>`\\x00-\\x20]+|\'[^\']*\'|"[^"]*"))?)';
const OPEN_TAG = `<[A-Za-z][A-Za-z0-9-]*${ATTRIBUTE}*\\s*/?>`;
const CLOSING_TAG = '</[A-Za-z][A-Za-z0-9-]*\\s*>';

/**
 * §4.6: the seven kinds of HTML block, in the order they are tried, each with what
 * its last line contains (none: it ends before a blank line) and, for the kinds that
 * only that ends, the text that ends it, worked out from the line that opened it. A
 * marker is an HTML comment, the second kind; the others matter because a marker
 * inside one of them is part of that block.
 */
export interface HtmlBlockKind {
  start: RegExp;
  endsAt: RegExp | string | undefined;
  closing: ((opening: string) => string) | undefined;
}

/**
 * `true` for a line that contains what ends its HTML block. The spec gives four of the kinds
 * a string the line must contain, and those are looked for as strings: a comment ends at
 * `-->` and nowhere else. (`--!>` ends a comment for an HTML parser, not for Markdown: a
 * renderer goes on reading the block as HTML after it.)
 */
export function containsBlockEnd(text: string, endsAt: RegExp | string): boolean {
  return typeof endsAt === 'string' ? text.includes(endsAt) : endsAt.test(text);
}

export const HTML_BLOCKS: HtmlBlockKind[] = [
  {
    start: /^<(?:pre|script|style|textarea)(?:\s|>|$)/i,
    endsAt: /<\/(?:pre|script|style|textarea)>/i,
    // The closing tag of the tag that opened the block: `<pre class="log">` ends at `</pre>`
    closing: (opening) => `</${opening.slice(1).split(/[\s>]/, 1)[0].toLowerCase()}>`,
  },
  { start: /^<!--/, endsAt: '-->', closing: () => '-->' },
  { start: /^<\?/, endsAt: '?>', closing: () => '?>' },
  { start: /^<![A-Za-z]/, endsAt: '>', closing: () => '>' },
  { start: /^<!\[CDATA\[/, endsAt: ']]>', closing: () => ']]>' },
  {
    start: new RegExp(`^</?(?:${BLOCK_TAG_NAMES})(?:\\s|/?>|$)`, 'i'),
    endsAt: undefined,
    closing: undefined,
  },
  {
    start: new RegExp(`^(?:${OPEN_TAG}|${CLOSING_TAG})\\s*$`, 'i'),
    endsAt: undefined,
    closing: undefined,
  },
];
/** §4.6: the seventh kind, a tag alone on its line, cannot interrupt a paragraph. */
export const TAG_ALONE = HTML_BLOCKS[6];

/** §5.1: past a `>` and the one space (or column of a tab) that may follow it. */
export function enterQuote(line: MarkdownLine): void {
  line.advanceToNextNonspace();
  line.advanceColumns(1);
  if (line.isAtSpace) {
    line.advanceColumns(1);
  }
}

/**
 * §5.2: a list marker at the reading position, and the columns from there to where
 * the item's content starts; the line is then read from there. An item that
 * interrupts a paragraph has something after its marker and, when ordered, starts
 * at 1.
 */
export function readListMarker(
  line: MarkdownLine,
  interruptsParagraph: boolean,
): number | undefined {
  const rest = line.rest;
  const ordered = ORDERED_MARKER.exec(rest);
  const marker = BULLET_MARKER.exec(rest)?.[0] ?? ordered?.[0];
  if (marker === undefined || !/^(?:[ \t]|$)/.test(rest.slice(marker.length))) {
    return undefined;
  }
  const isEmptyItem = !/[^ \t]/.test(rest.slice(marker.length));
  if (interruptsParagraph && (isEmptyItem || (ordered !== null && Number(ordered[1]) !== 1))) {
    return undefined;
  }
  const markerIndent = line.indent;
  line.advanceToNextNonspace();
  line.advanceColumns(marker.length);
  const spacesStartColumn = line.column;
  const spacesStartOffset = line.offset;
  do {
    line.advanceColumns(1);
  } while (line.column - spacesStartColumn < 5 && line.isAtSpace);
  const spaces = line.column - spacesStartColumn;
  // Rule 2: five columns or more after the marker are one space and indented code;
  // rule 3: an item that starts blank has its content one column after the marker
  if (spaces >= 5 || spaces < 1 || line.isAtEnd) {
    line.column = spacesStartColumn;
    line.offset = spacesStartOffset;
    if (line.isAtSpace) {
      line.advanceColumns(1);
    }
    return markerIndent + marker.length + 1;
  }
  return markerIndent + marker.length + spaces;
}
