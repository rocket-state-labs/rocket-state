/// <reference types="vite/client" />
import type { VisualData } from '../visuals/types.ts';

/**
 * Every article's own figures and visuals, found by convention: an article that has them has a
 * folder of its slug beside this file with an `illustration.ts` that exports `illustration`. Its
 * Markdown names them by the article's key: `<BlogVisual id="blind.timeline" />`,
 * `<Fact name="blind.loadedAfterClick" />`. Adding an article edits nothing here (CONTRIBUTING.md,
 * "Illustrating an article"). Its cover is found the same way (`covers.ts`).
 */
export interface Illustration {
  key: string;
  facts: Record<string, string>;
  visuals: Record<string, VisualData>;
}

export interface ArticleIllustrations extends Illustration {
  slug: string;
}

const FOUND = import.meta.glob<{ illustration: Illustration }>('./*/illustration.ts', { eager: true });

export const ILLUSTRATED_ARTICLES: ArticleIllustrations[] = Object.entries(FOUND).map(([path, found]) => ({
  slug: path.split('/')[1],
  ...found.illustration,
}));

/** Splits `blind.timeline` into the article's key and the name inside it. */
function splitName(name: string): { key: string; inner: string } {
  const dot = name.indexOf('.');
  return { key: name.slice(0, dot), inner: name.slice(dot + 1) };
}

/** The visual an id names, or undefined when no article has it. */
export function visualOf(id: string): VisualData | undefined {
  const { key, inner } = splitName(id);
  return ILLUSTRATED_ARTICLES.find((article) => article.key === key)?.visuals[inner];
}

/** The slug of the article whose key an id begins with: where its own drawings are. */
export function articleSlugOf(id: string): string | undefined {
  const { key } = splitName(id);
  return ILLUSTRATED_ARTICLES.find((article) => article.key === key)?.slug;
}

/** A figure of an article's own (`blind.loadedAfterClick`), or undefined. */
export function articleFactOf(name: string): string | undefined {
  const { key, inner } = splitName(name);
  return ILLUSTRATED_ARTICLES.find((article) => article.key === key)?.facts[inner];
}

/** Every visual id, for the checks and the guide. */
export function visualIds(): string[] {
  return ILLUSTRATED_ARTICLES.flatMap((article) => Object.keys(article.visuals).map((inner) => `${article.key}.${inner}`));
}
