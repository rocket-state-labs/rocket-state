/**
 * How long an article takes to read, and how many words it has (the `wordCount` of its
 * structured data). Counted from its Markdown: the prose, the takeaways and the FAQ as words,
 * a sample of code at half weight (a reader skims it), and nothing of the markup.
 */
export const WORDS_PER_MINUTE = 230;

/** The Markdown without its frontmatter, as the reader's page shows it. */
export function bodyOf(source: string): string {
  return source.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');
}

function countWordsIn(text: string): number {
  return text.split(/\s+/).filter((word) => /[\p{Letter}\p{Number}]/u.test(word)).length;
}

export interface WordCount {
  /** Words a reader reads as text. */
  prose: number;
  /** Words of the samples. */
  code: number;
}

export function countWords(markdownBody: string, extraText: string[] = []): WordCount {
  let code = 0;
  const withoutCode = markdownBody.replace(/^(```|~~~)[^\n]*\n([\s\S]*?)^\1\s*$/gm, (_block, _fence, inner: string) => {
    code += countWordsIn(inner);
    return '\n';
  });
  const prose = withoutCode
    // An imported sample (`<<< @/...`) is code the page shows; it is not counted as prose
    .replace(/^<<<.*$/gm, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\]\([^)]*\)/g, ']')
    .replace(/\{#[^}]*\}/g, ' ')
    .replace(/^:::.*$/gm, ' ')
    .replace(/[#>*_`|[\]-]/g, ' ');
  const extra = extraText.reduce((sum, text) => sum + countWordsIn(text), 0);
  return { prose: countWordsIn(prose) + extra, code };
}

/** Whole minutes, at least one. */
export function readingMinutes({ prose, code }: WordCount): number {
  return Math.max(1, Math.round((prose + code / 2) / WORDS_PER_MINUTE));
}
