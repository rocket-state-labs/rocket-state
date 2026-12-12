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
  /** How the page's components become Markdown: the blog's figure alone, unless given. */
  renderer?: ComponentRenderer;
  /** Facts listed under the description (`- Published: 2026-12-11`). */
  facts?: string[];
  /** Whole sections, each with its `##` heading, before the body and after it. */
  before?: string[];
  after?: string[];
}

/**
 * How a page's components become Markdown. `block` is given a component that stands on lines of
 * its own, with its attributes and the Markdown it wraps (and the function that cleans Markdown,
 * for what it keeps of it); `inline` a component inside a sentence. Either returns its Markdown,
 * or `undefined` to leave it out. The site's own renderer, which turns figures into the figures
 * they show, is `theme/markdown/` (`docs/scripts/build-page-copies.mjs`); this default one knows
 * the blog's figure and leaves every other component out.
 */
export interface ComponentRenderer {
  block: (name: string, attributes: Attributes, inner: string, clean: (markdown: string) => string) => string | undefined;
  inline: (name: string, attributes: Attributes) => string | undefined;
}

export type Attributes = Record<string, string>;

/** A figure is its caption, and a link to the page it is drawn on. */
export function figureCaption(caption: string, pageUrl: string): string {
  return `*Figure: ${caption}* ([shown on the page](${absoluteUrl(pageUrl)}))`;
}

function defaultRenderer(pageUrl: string): ComponentRenderer {
  return {
    block: (name, attributes) => (name === 'BlogFigure' ? figureCaption(attributes.caption ?? '', pageUrl) : undefined),
    inline: () => undefined,
  };
}

/** `name="value"`, `:name="value"` and `name` alone, as a component's tag writes them. */
export function readAttributes(tag: string): Attributes {
  const attributes: Attributes = {};
  const pattern = /([:@#]?[\w-]+)(?:=(?:"([^"]*)"|'([^']*)'))?/g;
  const inside = tag.replace(/^<[A-Za-z]+/, '').replace(/\/?>\s*$/, '');
  for (const match of inside.matchAll(pattern)) {
    const value = (match[2] ?? match[3] ?? 'true').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
    attributes[match[1].replace(/^[:@]/, '')] = value;
  }
  return attributes;
}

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

/** One line of prose: links made absolute, inline components rendered, tags and heading ids gone. */
function cleanProse(line: string, renderer: ComponentRenderer): string {
  // Inline code is left as it is: a tag written in backticks is the tag's name, not a component
  return line
    .split(/(`[^`]*`)/)
    .map((part, index) =>
      index % 2 === 1
        ? part
        : part
            .replace(/<([A-Z][A-Za-z]*)\b[^>]*\/>/g, (tag, name: string) => renderer.inline(name, readAttributes(tag)) ?? '')
            .replace(/<\/?[a-z][^>]*>/g, ''),
    )
    .join('')
    .replace(/\s*\{#[\w-]+\}\s*$/, '')
    .replace(/\]\((\/[^)\s]*)\)/g, (_link, path: string) => `](${absoluteUrl(path)})`);
}

/**
 * A component that stands on lines of its own: its opening tag (which may run over several
 * lines), and, unless it closes itself, everything up to its closing tag, the same component
 * nested inside it counted. Returns the tag, what it wraps, and the line after it.
 */
function readComponent(lines: string[], start: number, name: string): { tag: string; inner: string; next: number } {
  let index = start;
  let tag = lines[index];
  while (!/>\s*$/.test(tag) && index + 1 < lines.length) {
    index += 1;
    tag += `\n${lines[index]}`;
  }
  if (/\/>\s*$/.test(tag)) return { tag, inner: '', next: index + 1 };
  const closing = `</${name}>`;
  if (tag.includes(closing)) return { tag, inner: tag.slice(tag.indexOf('>') + 1, tag.lastIndexOf(closing)), next: index + 1 };
  const inner: string[] = [];
  let depth = 1;
  for (index += 1; index < lines.length; index += 1) {
    const line = lines[index];
    if (new RegExp(`^\\s*<${name}\\b(?![^>]*/>)`).test(line)) depth += 1;
    if (line.includes(closing)) {
      depth -= 1;
      if (depth === 0) return { tag, inner: inner.join('\n'), next: index + 1 };
    }
    inner.push(line);
  }
  return { tag, inner: inner.join('\n'), next: index };
}

/** A page's body, made clean line by line; code inside fences is left exactly as it is. */
export function cleanBody(
  body: string,
  pageUrl: string,
  readSnippet: ReadSnippet,
  renderer: ComponentRenderer = defaultRenderer(pageUrl),
): string {
  const lines = body.split('\n');
  const output: string[] = [];
  const clean = (markdown: string) => cleanBody(markdown, pageUrl, readSnippet, renderer);
  let fence: string | undefined;
  let quoteDepth = 0;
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
    const component = /^\s*<([A-Z][A-Za-z]*)\b/.exec(line);
    if (component !== null) {
      const { tag, inner, next } = readComponent(lines, index, component[1]);
      const markdown = renderer.block(component[1], readAttributes(tag.replace(/\n/g, ' ')), inner, clean);
      if (markdown !== undefined && markdown.trim() !== '') output.push('', markdown, '');
      index = next - 1;
      continue;
    }
    // A named slot of a component's content (`<template #why>`) is its name, as a label
    const slot = /^\s*<template\s+#([\w-]+)>\s*$/.exec(line);
    if (slot !== null) {
      output.push(`**${slot[1].charAt(0).toUpperCase()}${slot[1].slice(1)}**`);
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
    output.push(quoteDepth > 0 ? `> ${cleanProse(line, renderer)}`.trimEnd() : cleanProse(line, renderer));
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
  sections.push(cleanBody(bodyWithoutTitle(page.source), page.url, page.readSnippet, page.renderer));
  sections.push(...(page.after ?? []));
  sections.push(`---\n\nThe page this copy was written from: ${url}`);
  return `${sections.filter((section) => section.trim() !== '').join('\n\n')}\n`;
}

/**
 * Where a page's Markdown copy is served: its address plus `.md`, as llmstxt.org has it, and a
 * folder's page at its `index.md` (`/why/` is `/why/index.md`, the home page `/index.md`).
 */
export function markdownAddressOf(url: string): string {
  return url.endsWith('/') ? `${url}index.md` : `${url}.md`;
}
