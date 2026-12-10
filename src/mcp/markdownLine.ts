/**
 * One line of a Markdown document, read from left to right the way CommonMark reads
 * its block structure: by columns, where a tab goes on to the next multiple of four
 * (CommonMark 0.31.2, §2.2 "Tabs"). `markdownBlocks.ts` moves it past the markers of
 * the containers a line is in, and asks it what comes next.
 *
 * Only the block structure is read here: no character after the first one of a
 * block is ever looked at for its meaning, so a column is a character, except for a
 * tab.
 */

/** Columns of indentation from which a line is code (§4.4 "Indented code blocks"). */
export const CODE_INDENT = 4;

export class MarkdownLine {
  /** The line without its line ending (split as `guideLines.ts` splits a guide). */
  readonly text: string;
  /** Where reading has got to, as a position in `text` and as a column. */
  offset = 0;
  column = 0;
  /** The first character after `offset` that is no space or tab, and its column. */
  nextNonspace = 0;
  nextNonspaceColumn = 0;

  constructor(text: string) {
    this.text = text;
  }

  /** Columns of spaces and tabs between where reading has got to and the next character. */
  get indent(): number {
    return this.nextNonspaceColumn - this.column;
  }

  /** Four columns or more: what follows is code, or the rest of a paragraph (§4.4). */
  get isIndented(): boolean {
    return this.indent >= CODE_INDENT;
  }

  /** Nothing but spaces and tabs from where reading has got to (a blank line, §4.9). */
  get isBlank(): boolean {
    return this.nextNonspace >= this.text.length;
  }

  /** What follows the spaces and tabs at the reading position. */
  get rest(): string {
    return this.text.slice(this.nextNonspace);
  }

  /** Looks past the spaces and tabs at the reading position, without moving it. */
  findNextNonspace(): void {
    let position = this.offset;
    let column = this.column;
    while (position < this.text.length) {
      const character = this.text[position];
      if (character === ' ') {
        column += 1;
      } else if (character === '\t') {
        column += 4 - (column % 4);
      } else {
        break;
      }
      position += 1;
    }
    this.nextNonspace = position;
    this.nextNonspaceColumn = column;
  }

  /** Moves the reading position to the next character that is no space or tab. */
  advanceToNextNonspace(): void {
    this.offset = this.nextNonspace;
    this.column = this.nextNonspaceColumn;
  }

  /**
   * Moves the reading position on by `count` columns. A tab that is wider than what
   * is left of `count` is only partly taken: the next reading starts inside it, which
   * is how a tab after `-` or `>` counts as one space of the marker and the rest as
   * indentation of what the line holds (§2.2, §5.1, §5.2).
   */
  advanceColumns(count: number): void {
    let left = count;
    while (left > 0 && this.offset < this.text.length) {
      if (this.text[this.offset] !== '\t') {
        this.offset += 1;
        this.column += 1;
        left -= 1;
        continue;
      }
      const columnsToTabStop = 4 - (this.column % 4);
      const taken = Math.min(columnsToTabStop, left);
      this.column += taken;
      left -= taken;
      if (taken === columnsToTabStop) {
        this.offset += 1;
      }
    }
  }

  /** Whether the character at the reading position is a space or a tab. */
  get isAtSpace(): boolean {
    const character = this.text.charAt(this.offset);
    return character === ' ' || character === '\t';
  }

  /** Whether reading has got to the end of the line. */
  get isAtEnd(): boolean {
    return this.offset >= this.text.length;
  }
}
