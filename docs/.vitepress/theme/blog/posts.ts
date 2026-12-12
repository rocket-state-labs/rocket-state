import { bodyOf, countWords, readingMinutes } from './readingTime.ts';

/**
 * An article as every part of the blog sees it: the index, its card, its page, the feeds, the
 * structured data, the Markdown copy. It is made from the article's file by `toBlogPost`, the
 * one place that reads frontmatter, so the parts can never read it two ways. The contract a
 * file must meet is checked by `contract.ts`.
 */
export interface BlogFaqItem {
  question: string;
  answer: string;
}

/** How the cover is drawn: from the slug (the default), another throw of it, or a component. */
export interface BlogCoverChoice {
  variant?: number;
  component?: string;
}

export interface BlogPost {
  slug: string;
  /** The page's address in the site, without the base: `/blog/<slug>`. */
  url: string;
  title: string;
  description: string;
  /**
   * The real day of publication, `YYYY-MM-DD`, for the machines only: the feeds, the sitemap and
   * the structured data. No page shows a date.
   */
  date: string;
  /** Last changed in substance, `YYYY-MM-DD`, when it was. */
  updated?: string;
  author: string;
  topic: string;
  /** Where it stands in the blog's order: lower first (the lowest is the feature). */
  order?: number;
  keywords: string[];
  takeaways: string[];
  faq: BlogFaqItem[];
  cover: BlogCoverChoice;
  isDraft: boolean;
  wordCount: number;
  readingMinutes: number;
}

/** What VitePress's content loader gives for a file. */
export interface RawArticle {
  url: string;
  frontmatter: Record<string, unknown>;
  src?: string;
}

/**
 * `2026-12-11` whether YAML read it as a date (unquoted) or as text (quoted). Anything else is
 * not a day, and the contract check says so.
 */
export function toDay(value: unknown): string | undefined {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value;
  }
  return undefined;
}

function textList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function faqList(value: unknown): BlogFaqItem[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((item: unknown) => {
    const entry = item as Partial<Record<'question' | 'answer', unknown>> | null;
    if (typeof entry?.question !== 'string' || typeof entry.answer !== 'string') {
      return [];
    }
    return [{ question: entry.question.trim(), answer: entry.answer.trim() }];
  });
}

function coverChoice(value: unknown): BlogCoverChoice {
  const entry = (value ?? {}) as Partial<Record<'variant' | 'component', unknown>>;
  return {
    ...(typeof entry.variant === 'number' ? { variant: entry.variant } : {}),
    ...(typeof entry.component === 'string' ? { component: entry.component } : {}),
  };
}

/** The slug of an article's address: `/blog/why-agents` is `why-agents`. */
export function slugOf(url: string): string {
  return url.replace(/^\/blog\//, '').replace(/(\.html|\.md)$/, '');
}

export function toBlogPost({ url, frontmatter, src = '' }: RawArticle): BlogPost {
  const takeaways = textList(frontmatter.takeaways);
  const faq = faqList(frontmatter.faq);
  const updated = toDay(frontmatter.updated);
  const words = countWords(bodyOf(src), [
    ...takeaways,
    ...faq.flatMap((item) => [item.question, item.answer]),
  ]);
  const slug = slugOf(url);
  return {
    slug,
    url: `/blog/${slug}`,
    title: String(frontmatter.title ?? ''),
    description: String(frontmatter.description ?? ''),
    date: toDay(frontmatter.date) ?? '',
    ...(updated === undefined ? {} : { updated }),
    author: String(frontmatter.author ?? ''),
    topic: String(frontmatter.topic ?? ''),
    ...(typeof frontmatter.order === 'number' ? { order: frontmatter.order } : {}),
    keywords: textList(frontmatter.keywords),
    takeaways,
    faq,
    cover: coverChoice(frontmatter.cover),
    isDraft: frontmatter.draft === true,
    wordCount: words.prose,
    readingMinutes: readingMinutes(words),
  };
}

/** When the article last changed: `updated` when it was, else when it was published. */
export function lastChanged(post: BlogPost): string {
  return post.updated ?? post.date;
}

/**
 * The blog's order: the articles file decides it (`order`, lower first). An article without one
 * comes after those with one, by title. The dates decide nothing: articles are published together.
 */
export function inReadingOrder(posts: BlogPost[]): BlogPost[] {
  return [...posts].sort((one, other) => {
    const first = one.order ?? Number.POSITIVE_INFINITY;
    const second = other.order ?? Number.POSITIVE_INFINITY;
    return first === second ? one.title.localeCompare(other.title) : first - second;
  });
}

/** What a build shows, in reading order: in production the published articles; in `vitepress dev` the drafts too. */
export function visiblePosts(posts: BlogPost[], { includeDrafts }: { includeDrafts: boolean }): BlogPost[] {
  return inReadingOrder(posts.filter((post) => includeDrafts || !post.isDraft));
}

/** Up to `count` other articles of the same topic, in reading order. */
export function relatedPosts(post: BlogPost, posts: BlogPost[], count = 3): BlogPost[] {
  return inReadingOrder(posts)
    .filter((other) => other.topic === post.topic && other.slug !== post.slug)
    .slice(0, count);
}

/** The article just before this one and the one just after, in the blog's order. */
export function neighboursOf(post: BlogPost, posts: BlogPost[]): { previous?: BlogPost; next?: BlogPost } {
  const ordered = inReadingOrder(posts);
  const index = ordered.findIndex((other) => other.slug === post.slug);
  if (index === -1) {
    return {};
  }
  const previous = ordered[index - 1];
  const next = ordered[index + 1];
  return { ...(previous === undefined ? {} : { previous }), ...(next === undefined ? {} : { next }) };
}
