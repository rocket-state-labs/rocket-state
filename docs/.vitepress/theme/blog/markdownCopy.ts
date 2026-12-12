import { pageToMarkdown } from '../../pageMarkdown.ts';
import type { ComponentRenderer, ReadSnippet } from '../../pageMarkdown.ts';
import type { BlogAuthor } from './authors.ts';
import type { BlogPost } from './posts.ts';
import { absoluteUrl, authorPath, markdownCopyPath } from './site.ts';
import type { BlogTopic } from './topics.ts';

/**
 * Every published article is also written as clean Markdown, at `/blog/<slug>.md` (its address
 * plus `.md`, as llmstxt.org has it), for a language model to fetch: the page as
 * `pageToMarkdown` writes any page of the site, with the article's facts (address, dates, author,
 * topic, keywords) under its description, its takeaways before its body and its questions after.
 */
export interface CopyContext {
  post: BlogPost;
  author: BlogAuthor | undefined;
  topic: BlogTopic | undefined;
  /** The article's Markdown, with or without its frontmatter. */
  source: string;
  readSnippet: ReadSnippet;
  /** How the article's components become Markdown (`theme/markdown/`). */
  renderer?: ComponentRenderer;
}

export function markdownCopy({ post, author, topic, source, readSnippet, renderer }: CopyContext): string {
  const facts = [
    `Address: ${absoluteUrl(post.url)}`,
    `Markdown: ${absoluteUrl(markdownCopyPath(post.slug))}`,
    `Published: ${post.date}`,
    ...(post.updated === undefined ? [] : [`Updated: ${post.updated}`]),
    `Author: ${author === undefined ? post.author : `[${author.name}](${absoluteUrl(authorPath(author.id))})`}`,
    `Topic: ${topic?.name ?? post.topic}`,
    ...(post.keywords.length === 0 ? [] : [`Keywords: ${post.keywords.join(', ')}`]),
  ];
  const takeaways = `## Key takeaways\n\n${post.takeaways.map((takeaway) => `- ${takeaway}`).join('\n')}`;
  const questions = post.faq.map((item) => `### ${item.question}\n\n${item.answer}`).join('\n\n');
  return pageToMarkdown({
    url: post.url,
    title: post.title,
    description: post.description,
    source,
    readSnippet,
    ...(renderer === undefined ? {} : { renderer }),
    facts,
    before: [takeaways],
    after: post.faq.length === 0 ? [] : [`## Questions people ask\n\n${questions}`],
  });
}
