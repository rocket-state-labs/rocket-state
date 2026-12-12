import type { BlogAuthor } from './authors.ts';
import type { BlogPost } from './posts.ts';
import { absoluteUrl } from './site.ts';
import type { BlogTopic } from './topics.ts';

/**
 * Every published article is also written as clean Markdown, at `/blog/<slug>.md`, for a
 * language model to fetch: the title, the address, the dates, the author, the takeaways, the body
 * and the FAQ, with nothing of the site's markup. What only a browser can show becomes words:
 * a figure is its caption, an imported sample is its code, a counted figure in a sentence is a
 * link to where it is measured, and anything else drawn by a component is left out.
 */
export interface CopyContext {
  post: BlogPost;
  author: BlogAuthor | undefined;
  topic: BlogTopic | undefined;
  /** The article's Markdown without its frontmatter. */
  body: string;
  /** The code an import (`<<< @/../recipes/x.ts#snippet`) shows, read by the caller. */
  readSnippet: (path: string, region: string | undefined) => string | undefined;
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
function importedSnippet(line: string, readSnippet: CopyContext['readSnippet']): string {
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
export function cleanBody(body: string, pageUrl: string, readSnippet: CopyContext['readSnippet']): string {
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

export function markdownCopy({ post, author, topic, body, readSnippet }: CopyContext): string {
  const url = absoluteUrl(post.url);
  const facts = [
    `- Address: ${url}`,
    `- Published: ${post.date}`,
    ...(post.updated === undefined ? [] : [`- Updated: ${post.updated}`]),
    `- Author: ${author?.name ?? post.author}`,
    `- Topic: ${topic?.name ?? post.topic}`,
    ...(post.keywords.length === 0 ? [] : [`- Keywords: ${post.keywords.join(', ')}`]),
  ];
  const sections = [
    `# ${post.title}`,
    `> ${post.description}`,
    facts.join('\n'),
    `## Key takeaways\n\n${post.takeaways.map((takeaway) => `- ${takeaway}`).join('\n')}`,
    cleanBody(body, post.url, readSnippet),
  ];
  if (post.faq.length > 0) {
    const answers = post.faq.map((item) => `### ${item.question}\n\n${item.answer}`).join('\n\n');
    sections.push(`## Frequently asked questions\n\n${answers}`);
  }
  sections.push(`---\n\nThe page this copy was written from: ${url}`);
  return `${sections.join('\n\n')}\n`;
}
