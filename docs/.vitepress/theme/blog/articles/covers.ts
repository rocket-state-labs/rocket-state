/// <reference types="vite/client" />
/**
 * The articles that have a cover of their own, found by convention: a folder of the article's
 * slug beside this file with a `cover.ts` that exports `cover()`, which returns the whole `<svg>`,
 * its story's animation inside it. It replaces the cover `drawCover` makes from the article's
 * topic. The site's pages read them here; Node's scripts find the same files by the same rule
 * (`docs/scripts/blog-articles.mjs`, `coverOf`). Adding an article edits nothing here.
 */
const FOUND = import.meta.glob<{ cover: () => string }>('./*/cover.ts', { eager: true });

export const ARTICLE_COVERS: Record<string, () => string> = Object.fromEntries(
  Object.entries(FOUND).map(([path, found]) => [path.split('/')[1], found.cover]),
);
