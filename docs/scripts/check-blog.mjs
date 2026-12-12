// The blog's part of `pnpm docs:check` (check-docs.mjs calls it). For every article in docs/blog/:
//
//   1. Its frontmatter and body keep the contract (`theme/blog/contract.ts`; CONTRIBUTING.md,
//      "Writing a blog article"), each breach in a sentence that says what to do.
//   2. Every component its body uses is one the theme registers, and a picture is a
//      <BlogFigure> with its size, never Markdown's `![]()`, which has none (the page would move
//      as it loads).
//   3. Its pictures are up to date, without Chrome: its cover file is what `drawCover` draws now,
//      and its share image exists and was drawn from its title, topic and cover as they are now
//      (`theme/blog/articles/<slug>/share-image.json`, which `pnpm docs:blog-images` writes). The topics' covers are checked the same way.
//   4. Every figure it names (`<Fact name>`) and every visual (`<BlogVisual id>`) exists, and every
//      article with a scenario (docs/scripts/blog-captures/) has its capture, made with the release
//      whose source this is (`blog-release.mjs`: the newest release tag with this `src/`;
//      `pnpm docs:blog-captures` makes it again).
//   5. No file an article commits of a run (`captured/`, `recorded/`) holds a folder of the machine
//      it was made on (a home, a temp folder, the repository's root).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  blogPublicDir,
  coverOf,
  docsDir,
  imageSourceOf,
  readArticleFiles,
  shareManifestOf,
  topicCovers,
} from './blog-articles.mjs';
import { machinePathIn } from './blog-captures/session.mjs';
import { releaseOfSource } from './blog-release.mjs';
import { loadThemeBundle } from './theme-bundle.mjs';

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
  // A tag written in inline code (`<Satellite>`) is the tag's name, shown as text, not a component
  const withoutCode = body
    .replace(/^(```|~~~)[\s\S]*?^\1\s*$/gm, '')
    .replace(/(`+)[^`\n][^\n]*?\1(?!`)/g, '');
  for (const match of withoutCode.matchAll(/<([A-Z][A-Za-z]*)\b/g)) {
    if (!components.has(match[1])) problems.push(`<${match[1]}> is not a component the theme registers`);
  }
  if (/!\[[^\]]*\]\([^)]*\)/.test(withoutCode)) {
    problems.push('a picture must be a <BlogFigure src="..." alt="..." width="..." height="..." caption="...">, so its size is known before it loads');
  }
  return problems;
}

/** Each `<Fact name>` and `<BlogVisual id>` of a body names a figure and a visual that exist. */
function checkIllustrations(body, bundle) {
  const problems = [];
  const withoutCode = body.replace(/^(```|~~~)[\s\S]*?^\1\s*$/gm, '');
  for (const match of withoutCode.matchAll(/<Fact\b[^>]*\bname="([^"]*)"/g)) {
    try {
      bundle.readFact(match[1]);
    } catch {
      problems.push(`<Fact name="${match[1]}"> names no figure: the names are in theme/blog/facts.ts and CONTRIBUTING.md`);
    }
  }
  for (const match of withoutCode.matchAll(/<BlogVisual\b[^>]*\bid="([^"]*)"/g)) {
    if (bundle.visualOf(match[1]) === undefined) {
      problems.push(`<BlogVisual id="${match[1]}"> names no visual: an article's visuals are in theme/blog/articles/<slug>/`);
    }
  }
  return problems;
}

const RUN_CAPTURES = 'run `pnpm build`, then `pnpm docs:blog-captures`';

/** Every article with a scenario has its capture, made with the release whose source this is. */
function checkCaptures() {
  const scenarios = join(docsDir, 'scripts/blog-captures');
  const release = releaseOfSource();
  const problems = [];
  for (const name of readdirSync(scenarios)) {
    if (!name.endsWith('.mjs') || name === 'session.mjs' || name === 'run.mjs' || name === 'default-port.mjs') continue;
    const slug = name.replace(/\.mjs$/, '');
    const file = join(themeDir, 'blog/articles', slug, 'captured/capture.json');
    if (!existsSync(file)) {
      problems.push({ file, message: `the capture of ${slug} is missing: ${RUN_CAPTURES}` });
      continue;
    }
    const captured = JSON.parse(readFileSync(file, 'utf8')).capturedWith?.release;
    if (captured !== release) {
      problems.push({ file, message: `the capture of ${slug} was made with ${captured}, and this is ${release}: ${RUN_CAPTURES}` });
    }
  }
  return problems;
}

/**
 * No file of a run holds a folder of the machine it was made on. A capture is written without
 * them (`pnpm docs:blog-captures` names them `<repo>`, `<tmp>`, `~`); a file under `recorded/` is
 * never edited, so one that holds a folder is recorded again or left out.
 */
function checkMachinePaths() {
  const articlesDir = join(themeDir, 'blog/articles');
  const problems = [];
  for (const slug of readdirSync(articlesDir)) {
    for (const kind of ['captured', 'recorded']) {
      const folder = join(articlesDir, slug, kind);
      if (!existsSync(folder)) continue;
      for (const name of readdirSync(folder)) {
        const file = join(folder, name);
        if (!statSync(file).isFile()) continue;
        const found = machinePathIn(readFileSync(file, 'utf8'));
        if (found === undefined) continue;
        const remedy = kind === 'captured' ? RUN_CAPTURES : 'record it again without it, or leave the file out (a recorded file is never edited)';
        problems.push({ file, message: `it holds a folder of the machine it was made on (${found}): ${remedy}` });
      }
    }
  }
  return problems;
}

function checkPictures(modules, post) {
  const problems = [];
  const coverFile = join(blogPublicDir, 'covers', `${post.slug}.svg`);
  if (!existsSync(coverFile) || readFileSync(coverFile, 'utf8') !== coverOf(modules, post)) {
    problems.push(`its cover file (public/blog/covers/${post.slug}.svg) is missing or out of date: ${RUN_IMAGES}`);
  }
  if (!existsSync(join(blogPublicDir, 'share', `${post.slug}.png`))) {
    problems.push(`it has no share image (public/blog/share/${post.slug}.png): ${RUN_IMAGES}`);
    return problems;
  }
  const manifestFile = shareManifestOf(post.slug);
  const drawnFrom = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, 'utf8')) : undefined;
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
  const bundle = await loadThemeBundle();
  const problems = [];
  for (const article of articles) {
    const file = join(docsDir, `${article.url}.md`);
    const source = article.src ?? '';
    const post = modules.posts.toBlogPost(article);
    const messages = [
      ...modules.contract.checkArticle({ slug: post.slug, frontmatter: article.frontmatter, source, components }),
      ...checkComponentsAndPictures(source, components),
      ...checkIllustrations(source, bundle),
    ];
    if (modules.topics.topicOf(post.topic) !== undefined) messages.push(...checkPictures(modules, post));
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
  problems.push(...checkCaptures());
  problems.push(...checkMachinePaths());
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
