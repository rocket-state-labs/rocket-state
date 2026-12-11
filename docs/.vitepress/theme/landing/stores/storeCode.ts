/**
 * The code the home page's code section shows: the text of each file in `samples/` between
 * its `#region snippet` and `#endregion snippet`, read when the site is built, so the section
 * cannot show a line the file does not have (and `pnpm typecheck` checks every file). Each
 * line is coloured, and a line that names something of Rocket State's is marked as one of
 * the lines the app adds.
 */
import { highlight, type Token } from '../../demos/syntax/highlight';

const FILES = import.meta.glob('./samples/*', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

export interface CodeLine {
  tokens: Token[];
  /** It names something of Rocket State's: one of the lines the app adds. */
  isAdded: boolean;
}

/** Words of TypeScript the home page's colouring leaves plain, and these samples use. */
const MORE_KEYWORDS = new Set(['if', 'class', 'as', 'get', 'null', 'true', 'false', 'this']);

/** The lines between the region's markers. A file without them is shown whole. */
function snippetOf(text: string): string[] {
  const lines = text.replace(/\n$/, '').split('\n');
  const start = lines.findIndex((line) => line.trim() === '// #region snippet');
  const end = lines.findIndex((line) => line.trim() === '// #endregion snippet');
  if (start === -1 || end === -1) {
    return lines;
  }
  return lines.slice(start + 1, end);
}

/** Every name the snippet imports from `rocket-state` or one of its entries. */
function namesFromRocketState(lines: string[]): string[] {
  const source = lines.join('\n');
  const imports = source.matchAll(/import\s*\{([^}]*)\}\s*from\s*'rocket-state[^']*'/g);
  return Array.from(imports).flatMap((match) =>
    match[1]
      .split(',')
      .map((name) => name.replace(/^\s*type\s+/, '').trim())
      .filter((name) => name !== ''),
  );
}

/** The home page's colouring, with a few more of the language's words set apart. */
function colour(line: string): Token[] {
  return highlight(line).flatMap((token) => {
    if (token.kind !== 'plain') {
      return [token];
    }
    return token.text
      .split(/(\b[a-z]+\b)/)
      .filter((part) => part !== '')
      .map((part): Token => ({ kind: MORE_KEYWORDS.has(part) ? 'keyword' : 'plain', text: part }));
  });
}

/** The lines of `samples/<file>` the section shows. */
export function codeOf(file: string): CodeLine[] {
  const text = FILES[`./samples/${file}`] ?? '';
  const lines = snippetOf(text);
  const names = namesFromRocketState(lines);
  const namePattern =
    names.length === 0 ? undefined : new RegExp(`(^|[^\\w$])(${names.join('|')})\\b`);
  return lines.map((line) => ({
    tokens: colour(line),
    isAdded: line.includes("from 'rocket-state") || (namePattern?.test(line) ?? false),
  }));
}

/**
 * The one call a library's file makes to Rocket State, as one line: the first call of a name
 * it imports from `rocket-state` (or of one of its methods), whitespace closed up:
 * `reduxReporter({ identify: 'Shop' })`, `rocketStateMcp.enable({ name: 'Orbit Supply' })`.
 * The way in of the home page's last section shows it for the library the reader picked.
 */
export function rocketStateCallOf(file: string): string {
  const lines = snippetOf(FILES[`./samples/${file}`] ?? '');
  const names = namesFromRocketState(lines);
  const body = lines.filter((line) => !line.trimStart().startsWith('import ')).join('\n');
  const starts = names
    .map((name) => body.search(new RegExp(`(^|[^\\w$.])${name}(\\.\\w+)*(<[^>]*>)?\\(`, 'm')))
    .filter((index) => index !== -1);
  if (starts.length === 0) {
    return '';
  }
  let start = Math.min(...starts);
  while (/[^\w$]/.test(body[start])) {
    start += 1;
  }
  let depth = 0;
  let end = body.indexOf('(', start);
  for (; end < body.length; end += 1) {
    if (body[end] === '(') {
      depth += 1;
    } else if (body[end] === ')') {
      depth -= 1;
      if (depth === 0) {
        break;
      }
    }
  }
  return body
    .slice(start, end + 1)
    .replace(/\s*\n\s*/g, ' ')
    .replace(/,\s*\)/g, ')')
    .replace(/,\s*([\]}])/g, ' $1')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/\s{2,}/g, ' ');
}
