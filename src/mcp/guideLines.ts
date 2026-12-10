/**
 * The lines of a guide, as CommonMark 0.31.2 counts them (§2.1 "Characters and
 * lines"): a line ends at a line feed, at a carriage return not followed by a line
 * feed, or at a carriage return and a line feed. Nothing else ends a line: a form
 * feed and the Unicode line and paragraph separators are part of it. A guide with
 * any mix of the three keeps every one of them; what the command writes takes the
 * ending of the line it is written after.
 */

export interface GuideLine {
  /** The line without its ending. */
  text: string;
  /** Where the line starts in the guide. */
  start: number;
  /** `\n`, `\r`, `\r\n`, or `''` for the last line, which has none. */
  ending: string;
}

const LINE = /([^\r\n]*)(\r\n|\r|\n|$)/y;

/** Every line of `text`, the last one (which may be empty) without an ending. */
export function splitLines(text: string): GuideLine[] {
  const lines: GuideLine[] = [];
  let start = 0;
  for (;;) {
    LINE.lastIndex = start;
    const [whole, lineText, ending] = LINE.exec(text) as RegExpExecArray;
    lines.push({ text: lineText, start, ending });
    if (ending === '') {
      return lines;
    }
    start += whole.length;
  }
}

/** A line of nothing but spaces and tabs (§4.9: a blank line). */
export function isBlank(line: GuideLine): boolean {
  return /^[ \t]*$/.test(line.text);
}

/** Where the line after `line` starts. */
export function endOf(line: GuideLine): number {
  return line.start + line.text.length + line.ending.length;
}

/**
 * The line ending to write at the line `index` of `lines`: the ending of the line
 * before it, which ends where the writing starts (a block pasted from another file
 * keeps its own); for the first line, the first ending of the guide; `\n` when the
 * guide has none.
 */
export function endingAt(lines: GuideLine[], index: number): string {
  if (index > 0) {
    return lines[index - 1].ending;
  }
  return lines.find((line) => line.ending !== '')?.ending ?? '\n';
}
