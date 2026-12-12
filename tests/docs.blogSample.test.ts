import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createContentLoader, resolveConfig } from 'vitepress';
import { beforeAll, describe, expect, it } from 'vitest';
import { authorOf } from '../docs/.vitepress/theme/blog/authors';
import { checkArticle } from '../docs/.vitepress/theme/blog/contract';
import { readRegion } from '../docs/.vitepress/pageMarkdown';
import { markdownCopy } from '../docs/.vitepress/theme/blog/markdownCopy';
import { toBlogPost, visiblePosts, type RawArticle } from '../docs/.vitepress/theme/blog/posts';
import { bodyOf } from '../docs/.vitepress/theme/blog/readingTime';
import { topicOf } from '../docs/.vitepress/theme/blog/topics';

/**
 * The sample article (`docs/blog/the-sample-article.md`), read as VitePress reads it: it keeps the
 * contract, it uses every part the design has, it is a draft (so no production build shows it),
 * and its Markdown copy is clean.
 */
const docsDir = fileURLToPath(new URL('../docs/', import.meta.url));
let sample: RawArticle;

beforeAll(async () => {
  await resolveConfig(docsDir, 'build', 'production');
  const articles = await createContentLoader('blog/*.md', { includeSrc: true }).load();
  const found = articles.find((article) => article.url === '/blog/the-sample-article');
  if (found === undefined) throw new Error('docs/blog/the-sample-article.md is missing');
  sample = found;
}, 60_000);

/** Every component name the theme registers, as `pnpm docs:check` reads them. */
function registeredComponents(): Set<string> {
  const names = new Set<string>();
  const themeDir = new URL('../docs/.vitepress/theme/', import.meta.url);
  for (const entry of readdirSync(themeDir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.ts')) continue;
    const text = readFileSync(`${entry.parentPath}/${entry.name}`, 'utf8');
    for (const match of text.matchAll(/app\.component\('(\w+)'/g)) names.add(match[1]);
  }
  return names;
}

describe('the sample article', () => {
  it('keeps the contract', () => {
    const problems = checkArticle({
      slug: 'the-sample-article',
      frontmatter: sample.frontmatter,
      source: sample.src ?? '',
      components: registeredComponents(),
    });
    expect(problems).toEqual([]);
  });

  it('uses every part an article may use', () => {
    const body = bodyOf(sample.src ?? '');
    const parts: Record<string, RegExp> = {
      'a second-level heading': /^## /m,
      'a third-level heading': /^### /m,
      'a fourth-level heading': /^#### /m,
      'a list': /^- /m,
      'a numbered list': /^1\. /m,
      'a table': /^\| :-- /m,
      'a sample': /^```ts$/m,
      'a code group': /^::: code-group$/m,
      'a quote': /^> /m,
      'a callout': /^::: tip/m,
      'a picture': /<BlogFigure [^>]*src="/,
      'a live component': /<LiveStage /,
      'a counted figure in a sentence': /<AddedSize \/>/,
      'an imported sample': /^<<< @\//m,
      'inline code': /`[^`\n]+`/,
      'a link': /\]\(\/[^)]+\)/,
    };
    for (const [part, pattern] of Object.entries(parts)) {
      expect(pattern.test(body), part).toBe(true);
    }
    const post = toBlogPost(sample);
    expect(post.takeaways.length).toBeGreaterThanOrEqual(3);
    expect(post.faq.length).toBeGreaterThan(0);
  });

  it('is a draft: a production build leaves it out', () => {
    const post = toBlogPost(sample);
    expect(post.isDraft).toBe(true);
    expect(visiblePosts([post], { includeDrafts: false })).toEqual([]);
  });

  it('becomes a Markdown copy with no markup of the site in it', () => {
    const post = toBlogPost(sample);
    const copy = markdownCopy({
      post,
      author: authorOf(post.author),
      topic: topicOf(post.topic),
      source: sample.src ?? '',
      readSnippet: (path, region) =>
        readRegion(readFileSync(new URL(path, `file://${docsDir}`), 'utf8'), region),
    });
    expect(copy).not.toMatch(/<[A-Z][A-Za-z]*/);
    expect(copy).not.toMatch(/^:::/m);
    expect(copy).not.toMatch(/^<<</m);
    expect(copy).toContain('export function recordChanges(');
    expect(copy).toContain('*Figure: One write and what it woke up');
    expect(copy).toContain('](https://rocket-state.com/agent/loop)');
  });
});
