/**
 * Colours a line of TypeScript or JSX for the editor. It knows only what the
 * few lines on the home page need: comments, strings, keywords, numbers, the
 * names of functions being called, JSX tags, and pods (names ending in `$`).
 */
export interface Token {
  kind: 'comment' | 'string' | 'keyword' | 'number' | 'call' | 'tag' | 'pod' | 'plain';
  text: string;
}

const PATTERN = new RegExp(
  [
    '(?<comment>//.*$)',
    "(?<string>'[^']*'|\"[^\"]*\"|`[^`]*`)",
    '(?<tag></?[A-Za-z][\\w.]*(?=[\\s>/])|/?>)',
    '(?<keyword>\\b(?:const|function|return|type|import|from|export|new)\\b)',
    '(?<number>\\b\\d+(?:\\.\\d+)?\\b)',
    '(?<pod>\\b[A-Za-z_]\\w*\\$)',
    '(?<call>\\b[A-Za-z_][\\w]*(?=\\())',
  ].join('|'),
  'g',
);

export function highlight(line: string): Token[] {
  const tokens: Token[] = [];
  let position = 0;
  for (const match of line.matchAll(PATTERN)) {
    const start = match.index ?? 0;
    if (start > position) {
      tokens.push({ kind: 'plain', text: line.slice(position, start) });
    }
    const groups = match.groups ?? {};
    const kind = (Object.keys(groups).find((name) => groups[name] !== undefined) ?? 'plain') as Token['kind'];
    tokens.push({ kind, text: match[0] });
    position = start + match[0].length;
  }
  if (position < line.length) {
    tokens.push({ kind: 'plain', text: line.slice(position) });
  }
  return tokens;
}
