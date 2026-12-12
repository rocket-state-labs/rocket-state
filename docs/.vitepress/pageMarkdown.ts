import { absoluteUrl } from './theme/blog/site.ts';

/**
 * A page of the site as clean Markdown, for a language model to fetch: its title, its
 * description, then its body with nothing of the site's markup. What only a browser can show
 * becomes words: a figure is its caption, an imported sample is its code, a counted figure in a
 * sentence is a link to where it is measured, a callout is a quote, and anything else a component
 * draws is left out. Code inside a fence is left exactly as it is.
 *
 * The blog writes every published article this way (`theme/blog/markdownCopy.ts` adds an
 * article's facts, takeaways and questions around it). Any page of the docs can be written the
 * same way: give it the page's source, its title, description and address.
 */

/** The code an import (`<<< @/../recipes/x.ts#snippet`) shows, read by the caller. */
export type ReadSnippet = (path: string, region: string | undefined) => string | undefined;

export interface PageSource {
  /** The page's address in the site: `/blog/my-article`, `/learn/install`. */
  url: string;
  title: string;
  description: string;
  /** The page's Markdown, with or without its frontmatter. */
  source: string;
  readSnippet: ReadSnippet;
  /** Facts listed under the description (`- Published: 2026-12-11`). */
  facts?: string[];
  /** Whole sections, each with its `##` heading, before the body and after it. */
  before?: string[];
  after?: string[];
}

/**
 * A figure written in a sentence, as a component that reads it from the repository: in the copy,
 * the sentence links to where the figure is measured. (Typing the number here would be a number
 * typed by hand.)
 */
const INLINE_FIGURES: Record<string, string> = {
  AddedSize: '[the size measured in the benchmark report](https://rocket-state.com/why/bundle-size)',
  BenchGap: '[the margin measured in the benchmark report](https://rocket-state.com/why/speed)',
  BenchSampleCount: '[the runs counted in the benchmark report](https://rocket-state.com/why/report)',
};

const CONTAINER_TITLES: Record<string, string> = {
  tip: 'Tip',
  info: 'Note',
  warning: 'Warning',
  danger: 'Caution',
  details: 'Details',
};

function languageOf(path: string): string {
  const extension = /\.(\w+)$/.exec(path)?.[1] ?? '';
  return extension === 'mjs' || extension === 'cjs' ? 'js' : extension;
}

/** `<<< @/../recipes/x.ts#snippet{2-4} [title]` as its code, in a fence. */
function importedSnippet(line: string, readSnippet: ReadSnippet): string {
  const parts = /^<<<\s+@\/(\S+?)(?:#([\w-]+))?(?:\{[^}]*\})?(?:\s+\[.*\])?\s*$/.exec(line);
  if (parts === null) {
    return '';
  }
  const [, path, region] = parts;
  const code = readSnippet(path, region);
  return code === undefined ? '' : `\`\`\`${languageOf(path)}\n${code.replace(/\n$/, '')}\n\`\`\``;
}

/** One line of prose: links made absolute, inline figures as links, tags and heading ids gone. */
function cleanProse(line: string): string {
  return line
    .replace(/<([A-Z][A-Za-z]*)\b[^>]*\/>/g, (_tag, name: string) => INLINE_FIGURES[name] ?? '')
    .replace(/<\/?[a-z][^>]*>/g, '')
    .replace(/\s*\{#[\w-]+\}\s*$/, '')
    .replace(/\]\((\/[^)\s]*)\)/g, (_link, path: string) => `](${absoluteUrl(path)})`);
}

/** The article's body, made clean line by line; code inside fences is left exactly as it is. */
export function cleanBody(body: string, pageUrl: string, readSnippet: ReadSnippet): string {
  const lines = body.split('\n');
  const output: string[] = [];
  let fence: string | undefined;
  let quoteDepth = 0;
  let skippingComponent: string | undefined;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const quote = quoteDepth > 0 ? '> ' : '';
    if (fence !== undefined) {
      output.push(`${quote}${line}`);
      if (line.trim() === fence) fence = undefined;
      continue;
    }
    const fenceStart = /^\s*(```+|~~~+)(\S*)/.exec(line);
    if (fenceStart !== null) {
      fence = fenceStart[1];
      // `ts [npm]` (a tab of a code group) is plain `ts` here
      output.push(`${quote}${fenceStart[1]}${fenceStart[2]}`);
      continue;
    }
    if (skippingComponent !== undefined) {
      if (line.includes(`</${skippingComponent}>`)) skippingComponent = undefined;
      continue;
    }
    const figure = /^<BlogFigure\b[^>]*\bcaption="([^"]*)"/.exec(line);
    if (figure !== null) {
      output.push(`${quote}*Figure: ${figure[1]}* ([shown on the page](${absoluteUrl(pageUrl)}))`);
      if (!line.includes('</BlogFigure>') && !/\/>\s*$/.test(line)) skippingComponent = 'BlogFigure';
      continue;
    }
    const component = /^\s*<([A-Z][A-Za-z]*)\b/.exec(line);
    if (component !== null) {
      // A component of its own line is drawn, not read: it is left out, with what it wraps
      const closes = /\/>\s*$/.test(line) || line.includes(`</${component[1]}>`);
      if (!closes) skippingComponent = component[1];
      continue;
    }
    if (line.startsWith('<<<')) {
      output.push(importedSnippet(line, readSnippet));
      continue;
    }
    const container = /^:::\s*(\S+)?\s*(.*)$/.exec(line);
    if (container !== null) {
      const [, kind, title] = container;
      if (kind === undefined || kind === 'code-group') {
        quoteDepth = kind === undefined ? Math.max(0, quoteDepth - 1) : quoteDepth;
        continue;
      }
      quoteDepth += 1;
      output.push(`> **${title === '' ? (CONTAINER_TITLES[kind] ?? kind) : title}**`, '>');
      continue;
    }
    if (line.trim().startsWith('<!--')) continue;
    output.push(quoteDepth > 0 ? `> ${cleanProse(line)}`.trimEnd() : cleanProse(line));
  }
  return output.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** The lines of a file between `#region <name>` and its `#endregion`, as VitePress imports them. */
export function readRegion(text: string, region: string | undefined): string {
  if (region === undefined) return text;
  const lines = text.split('\n');
  const start = lines.findIndex((line) => new RegExp(`#region\\s+${region}\\b`).test(line));
  const end = lines.findIndex((line, index) => index > start && /#endregion/.test(line));
  if (start === -1 || end === -1) return text;
  const inside = lines.slice(start + 1, end);
  const indent = Math.min(...inside.filter((line) => line.trim() !== '').map((line) => /^ */.exec(line)?.[0].length ?? 0));
  return inside.map((line) => line.slice(indent)).join('\n');
}

/** The Markdown of a page without its frontmatter, and without the `# ` title its own text gives. */
function bodyWithoutTitle(source: string): string {
  const body = source.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');
  return body.replace(/^\s*# [^\n]*\n/, '');
}

export function pageToMarkdown(page: PageSource): string {
  const url = absoluteUrl(page.url);
  const sections = [`# ${page.title}`, `> ${page.description}`];
  if (page.facts !== undefined && page.facts.length > 0) {
    sections.push(page.facts.map((fact) => `- ${fact}`).join('\n'));
  }
  sections.push(...(page.before ?? []));
  sections.push(cleanBody(bodyWithoutTitle(page.source), page.url, page.readSnippet));
  sections.push(...(page.after ?? []));
  sections.push(`---\n\nThe page this copy was written from: ${url}`);
  return `${sections.filter((section) => section.trim() !== '').join('\n\n')}\n`;
}
