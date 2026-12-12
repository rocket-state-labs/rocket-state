import { authorOf, AUTHORS } from './authors.ts';
import { toDay } from './posts.ts';
import { bodyOf } from './readingTime.ts';
import { topicOf, TOPICS } from './topics.ts';

/**
 * The contract an article is written against, checked by `pnpm docs:check` before every build.
 * Each breach is one sentence that names the field and says what to do. `CONTRIBUTING.md`,
 * "Writing a blog article", is the same contract in prose: change both together.
 */
export const TITLE_MAX = 60;
export const DESCRIPTION_MIN = 110;
export const DESCRIPTION_MAX = 160;
export const TAKEAWAYS_MIN = 3;
export const TAKEAWAYS_MAX = 5;
export const KEYWORDS_MAX = 8;
export const FAQ_MAX = 8;
export const COVER_VARIANTS = 12;

const FIELDS = [
  'title',
  'description',
  'date',
  'updated',
  'author',
  'topic',
  'keywords',
  'takeaways',
  'faq',
  'draft',
  'cover',
  'order',
];

export interface ArticleFile {
  slug: string;
  frontmatter: Record<string, unknown>;
  source: string;
  /** The components the site registers, which an article may use and name as its cover. */
  components: Set<string>;
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function checkTexts(frontmatter: Record<string, unknown>, problems: string[]): void {
  const { title, description } = frontmatter;
  if (!isText(title)) problems.push('`title` is missing: it is the page heading and its <title>');
  else if (title.length > TITLE_MAX)
    problems.push(`\`title\` is ${title.length} characters: keep it to ${TITLE_MAX} or fewer, so search results show it whole`);
  if (!isText(description)) {
    problems.push('`description` is missing: it is the meta description and the lede under the title');
  } else if (description.length < DESCRIPTION_MIN || description.length > DESCRIPTION_MAX) {
    problems.push(
      `\`description\` is ${description.length} characters: write ${DESCRIPTION_MIN} to ${DESCRIPTION_MAX}, one or two sentences that answer the title`,
    );
  }
}

function checkDates(frontmatter: Record<string, unknown>, problems: string[]): void {
  const date = toDay(frontmatter.date);
  if (date === undefined) problems.push('`date` must be the day it was first published, as YYYY-MM-DD');
  if (frontmatter.updated === undefined) return;
  const updated = toDay(frontmatter.updated);
  if (updated === undefined) problems.push('`updated` must be a day, as YYYY-MM-DD');
  else if (date !== undefined && updated < date) problems.push('`updated` is before `date`');
}

function checkPeople(frontmatter: Record<string, unknown>, problems: string[]): void {
  const authorIds = AUTHORS.map((author) => author.id).join(', ');
  if (!isText(frontmatter.author) || authorOf(frontmatter.author) === undefined)
    problems.push(`\`author\` must be one of the ids in theme/blog/authors.ts (${authorIds})`);
  const topicIds = TOPICS.map((topic) => topic.id).join(', ');
  if (!isText(frontmatter.topic) || topicOf(frontmatter.topic) === undefined)
    problems.push(`\`topic\` must be one of the ids in theme/blog/topics.ts (${topicIds})`);
}

function checkLists(frontmatter: Record<string, unknown>, problems: string[]): void {
  const { keywords, takeaways, faq } = frontmatter;
  if (keywords !== undefined && (!Array.isArray(keywords) || keywords.length > KEYWORDS_MAX || !keywords.every(isText)))
    problems.push(`\`keywords\` must be a list of at most ${KEYWORDS_MAX} words or short phrases`);
  if (!Array.isArray(takeaways) || takeaways.length < TAKEAWAYS_MIN || takeaways.length > TAKEAWAYS_MAX) {
    problems.push(`\`takeaways\` must be a list of ${TAKEAWAYS_MIN} to ${TAKEAWAYS_MAX} sentences`);
  } else {
    takeaways.forEach((takeaway: unknown, index) => {
      if (!isText(takeaway) || !/[.!?]$/.test(takeaway.trim()) || takeaway.length < 40 || takeaway.length > 240)
        problems.push(`takeaway ${index + 1} must be one complete sentence of 40 to 240 characters, ending with a full stop`);
    });
  }
  if (faq === undefined) return;
  if (!Array.isArray(faq) || faq.length === 0 || faq.length > FAQ_MAX) {
    problems.push(`\`faq\` must be a list of 1 to ${FAQ_MAX} entries, each with a question and an answer`);
    return;
  }
  faq.forEach((item: unknown, index) => {
    const entry = (item ?? {}) as Record<string, unknown>;
    if (!isText(entry.question) || !entry.question.trim().endsWith('?'))
      problems.push(`faq ${index + 1}: \`question\` must be a question, ending with "?"`);
    if (!isText(entry.answer) || /[[\]`*<>]/.test(entry.answer))
      problems.push(`faq ${index + 1}: \`answer\` must be plain text (no Markdown, no HTML): it is also the structured data`);
  });
}

function checkRest({ frontmatter, components }: ArticleFile, problems: string[]): void {
  if (frontmatter.order !== undefined && !(Number.isInteger(frontmatter.order) && (frontmatter.order as number) >= 1))
    problems.push('`order` must be a whole number from 1 up: lower comes first, and the lowest is the feature');
  if (frontmatter.draft !== undefined && typeof frontmatter.draft !== 'boolean')
    problems.push('`draft` must be true or false');
  const cover = frontmatter.cover as Record<string, unknown> | undefined;
  if (cover !== undefined) {
    const { variant, component } = cover ?? {};
    const keys = Object.keys(cover ?? {});
    const isVariant = keys.length === 1 && Number.isInteger(variant) && (variant as number) >= 1 && (variant as number) <= COVER_VARIANTS;
    const isComponent = keys.length === 1 && isText(component) && components.has(component);
    if (!isVariant && !isComponent)
      problems.push(`\`cover\` must be { variant: 1 to ${COVER_VARIANTS} } or { component: <a component the theme registers> }`);
  }
  for (const key of Object.keys(frontmatter)) {
    if (!FIELDS.includes(key)) problems.push(`\`${key}\` is not a field of an article (${FIELDS.join(', ')})`);
  }
}

/** The body: no title of its own (the header draws it), and headings that never skip a level. */
function checkBody(source: string, problems: string[]): void {
  const body = bodyOf(source).replace(/^(```|~~~)[\s\S]*?^\1\s*$/gm, '');
  let previousLevel = 1;
  for (const line of body.split('\n')) {
    const heading = /^(#{1,6})\s/.exec(line);
    if (heading === null) continue;
    const level = heading[1].length;
    if (level === 1) problems.push('the body has a `# ` heading: the title is drawn from `title`, start at `##`');
    else if (level > previousLevel + 1) problems.push(`the heading "${line.trim()}" skips a level after h${previousLevel}`);
    previousLevel = level;
  }
  for (const figure of body.match(/<BlogFigure\b[^>]*>/g) ?? []) {
    if (!/\bcaption="[^"]+"/.test(figure)) problems.push('a <BlogFigure> needs caption="..." on its first line');
  }
}

/** The value of a plain one-line field of a frontmatter (`topic: ai-coding`), or ''. */
export function plainLine(frontmatter: string, field: string): string {
  return new RegExp(`^${field}:[ \\t]*['"]?([\\w-]+)['"]?[ \\t]*$`, 'm').exec(frontmatter)?.[1] ?? '';
}

/**
 * `topic:`, `author:` and `draft:` must each be one plain line, because the configuration reads
 * them before any YAML is parsed (to leave drafts out of a build, and to know which topic and
 * author pages to make).
 */
function checkPlainLines({ source, frontmatter }: ArticleFile, problems: string[]): void {
  const head = /^---\r?\n([\s\S]*?)\r?\n---/.exec(source)?.[1] ?? '';
  for (const field of ['topic', 'author']) {
    if (plainLine(head, field) !== String(frontmatter[field] ?? '')) problems.push(`\`${field}\` must be written on one line: \`${field}: <id>\``);
  }
  const draftLine = /^draft:[ \t]*(true|false)[ \t]*$/m.exec(head)?.[1];
  if ((draftLine === 'true') !== (frontmatter.draft === true))
    problems.push('`draft` must be written on one line: `draft: true`');
}

/** Each `order` at most once across the articles: the problems, by slug. */
export function checkOrders(articles: Array<{ slug: string; order?: number }>): Array<{ slug: string; problem: string }> {
  const seen = new Map<number, string>();
  const problems: Array<{ slug: string; problem: string }> = [];
  for (const { slug, order } of articles) {
    if (order === undefined) continue;
    const other = seen.get(order);
    if (other !== undefined) problems.push({ slug, problem: `\`order: ${order}\` is also ${other}'s: each order is one article's` });
    else seen.set(order, slug);
  }
  return problems;
}

export function checkArticle(file: ArticleFile): string[] {
  const problems: string[] = [];
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(file.slug))
    problems.push('the file name must be the slug: lowercase words and hyphens, ending in .md');
  checkTexts(file.frontmatter, problems);
  checkDates(file.frontmatter, problems);
  checkPeople(file.frontmatter, problems);
  checkLists(file.frontmatter, problems);
  checkRest(file, problems);
  checkBody(file.source, problems);
  checkPlainLines(file, problems);
  return problems;
}
