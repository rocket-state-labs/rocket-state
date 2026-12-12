import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { plainLine } from './contract.ts';

/**
 * The articles in `docs/blog/`, as the site's configuration needs them before VitePress has read
 * any page: which are drafts (left out of a production build) and which topic each is of (a topic
 * page is made only for a topic with an article). For that it reads two plain lines of each
 * file's frontmatter, `topic:` and `draft:`; `pnpm docs:check` makes sure those two lines say
 * what the YAML says (`checkPlainLines` in `contract.ts`). Node only: never imported by a page.
 */
export interface ArticleFileSummary {
  slug: string;
  /** The file, relative to `docs/`: what `srcExclude` names. */
  relativePath: string;
  topic: string;
  author: string;
  isDraft: boolean;
}

export function listArticleFiles(docsDir: string): ArticleFileSummary[] {
  const blogDir = join(docsDir, 'blog');
  if (!existsSync(blogDir)) {
    return [];
  }
  return readdirSync(blogDir)
    .filter((name) => name.endsWith('.md') && name !== 'index.md')
    .sort()
    .map((name) => {
      const head = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(join(blogDir, name), 'utf8'))?.[1] ?? '';
      return {
        slug: name.replace(/\.md$/, ''),
        relativePath: `blog/${name}`,
        topic: plainLine(head, 'topic'),
        author: plainLine(head, 'author'),
        isDraft: /^draft:[ \t]*true[ \t]*$/m.test(head),
      };
    });
}

/**
 * The topics (or the authors) that have an article in this build, in the order of their list. In
 * production a draft does not count: a topic whose only article is a draft has no page.
 */
export function withArticles(
  files: ArticleFileSummary[],
  ids: string[],
  field: 'topic' | 'author',
  { includeDrafts }: { includeDrafts: boolean },
): string[] {
  const used = new Set(files.filter((file) => includeDrafts || !file.isDraft).map((file) => file[field]));
  return ids.filter((id) => used.has(id));
}
