// The blog's part of `pnpm docs:check` (check-docs.mjs calls it). For every article in docs/blog/:
//
//   1. Its frontmatter and body keep the contract (`theme/blog/contract.ts`; CONTRIBUTING.md,
//      "Writing a blog article"), each breach in a sentence that says what to do.
//   2. Every component its body uses is one the theme registers, and a picture is a
//      <BlogFigure> with its size, never Markdown's `![]()`, which has none (the page would move
//      as it loads).
//   3. Its pictures are up to date, without Chrome: its cover file is what `drawCover` draws now,
//      and its share image exists and was drawn from its title, topic and cover as they are now
//      (the manifest `pnpm docs:blog-images` writes). The topics' covers are checked the same way.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  blogPublicDir,
  coverOf,
  docsDir,
  imageSourceOf,
  manifestFile,
  readArticleFiles,
  topicCovers,
} from './blog-articles.mjs';

const themeDir = join(docsDir, '.vitepress/theme');
const RUN_IMAGES = 'run `pnpm docs:blog-images`';

/** Every component name the theme registers with `app.component('Name', ...)`. */
function registeredComponents(directory = themeDir, names = new Set()) {
  for (const name of readdirSync(directory)) {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) {
      registeredComponents(path, names);
    } else if (/\.ts$/.test(name)) {
      for (const match of readFileSync(path, 'utf8').matchAll(/app\.component\('(\w+)'/g)) {
        names.add(match[1]);
      }
    }
  }
  return names;
}

function checkComponentsAndPictures(body, components) {
  const problems = [];
  const withoutCode = body.replace(/^(```|~~~)[\s\S]*?^\1\s*$/gm, '');
  for (const match of withoutCode.matchAll(/<([A-Z][A-Za-z]*)\b/g)) {
    if (!components.has(match[1])) problems.push(`<${match[1]}> is not a component the theme registers`);
  }
  if (/!\[[^\]]*\]\([^)]*\)/.test(withoutCode)) {
    problems.push('a picture must be a <BlogFigure src="..." alt="..." width="..." height="..." caption="...">, so its size is known before it loads');
  }
  return problems;
}

function checkPictures(modules, post, manifest) {
  const problems = [];
  const coverFile = join(blogPublicDir, 'covers', `${post.slug}.svg`);
  if (!existsSync(coverFile) || readFileSync(coverFile, 'utf8') !== coverOf(modules, post)) {
    problems.push(`its cover file (public/blog/covers/${post.slug}.svg) is missing or out of date: ${RUN_IMAGES}`);
  }
  if (!existsSync(join(blogPublicDir, 'share', `${post.slug}.png`))) {
    problems.push(`it has no share image (public/blog/share/${post.slug}.png): ${RUN_IMAGES}`);
    return problems;
  }
  const drawnFrom = manifest[post.slug];
  const now = imageSourceOf(modules, post);
  for (const field of ['title', 'topic', 'cover']) {
    if (drawnFrom?.[field] !== now[field]) {
      problems.push(`its share image was drawn from another ${field} than it has now: ${RUN_IMAGES}`);
    }
  }
  return problems;
}

/** The blog's problems, each `{ file, message }`; none when everything keeps the contract. */
export async function checkBlog() {
  const { modules, articles } = await readArticleFiles();
  const components = registeredComponents();
  const manifest = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, 'utf8')) : {};
  const problems = [];
  for (const article of articles) {
    const file = join(docsDir, `${article.url}.md`);
    const source = article.src ?? '';
    const post = modules.posts.toBlogPost(article);
    const messages = [
      ...modules.contract.checkArticle({ slug: post.slug, frontmatter: article.frontmatter, source, components }),
      ...checkComponentsAndPictures(source, components),
    ];
    if (modules.topics.topicOf(post.topic) !== undefined) messages.push(...checkPictures(modules, post, manifest));
    problems.push(...messages.map((message) => ({ file, message })));
  }
  // Each order belongs to one article: it decides the feature, the cards and each pillar's list
  const orders = articles.map((article) => ({ slug: modules.posts.toBlogPost(article).slug, order: article.frontmatter.order }));
  for (const { slug, problem } of modules.contract.checkOrders(orders)) {
    problems.push({ file: join(docsDir, `blog/${slug}.md`), message: problem });
  }
  for (const { slug, svg } of topicCovers(modules)) {
    const coverFile = join(blogPublicDir, 'covers', `${slug}.svg`);
    if (!existsSync(coverFile) || readFileSync(coverFile, 'utf8') !== svg) {
      problems.push({ file: coverFile, message: `the topic's cover is missing or out of date: ${RUN_IMAGES}` });
    }
  }
  if (!existsSync(join(blogPublicDir, 'share', 'publisher-logo.png'))) {
    problems.push({ file: join(blogPublicDir, 'share'), message: `the publisher's logo is missing: ${RUN_IMAGES}` });
  }
  return problems;
}

/**
 * The topic and author pages a production build makes (one with a published article), as routes
 * the link check accepts: `/blog/topics/<id>`, `/blog/authors/<id>`.
 */
export async function blogTopicRoutes() {
  const { listArticleFiles, withArticles } = await import(join(themeDir, 'blog/blogFiles.ts'));
  const { TOPICS } = await import(join(themeDir, 'blog/topics.ts'));
  const { AUTHORS } = await import(join(themeDir, 'blog/authors.ts'));
  const files = listArticleFiles(docsDir);
  const published = { includeDrafts: false };
  return [
    ...withArticles(files, TOPICS.map((topic) => topic.id), 'topic', published).map((id) => `/blog/topics/${id}`),
    ...withArticles(files, AUTHORS.map((author) => author.id), 'author', published).map((id) => `/blog/authors/${id}`),
  ];
}
