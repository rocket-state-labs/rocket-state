import { absoluteUrl, SITE_NAME, SITE_URL } from './theme/blog/site.ts';
import type { JsonLd } from './theme/blog/structuredData.ts';
import { publisher } from './theme/blog/structuredData.ts';

/**
 * The structured data of the site's pages beyond the blog (head only: nothing on a page changes).
 * The home page says what the site and the project are (`WebSite`, `Organization`,
 * `SoftwareSourceCode`), each fact read from `package.json`; every page of the docs is a
 * `TechArticle` with its place in the sidebar as a `BreadcrumbList`. Each builder is pure and
 * tested (`tests/docs.siteStructuredData.test.ts`), and the built site is read for them.
 */
export interface PackageFacts {
  name: string;
  description: string;
  license: string;
  /** The repository's address, as `package.json` gives it (`git+https://...git`). */
  repository: string;
}

const CONTEXT = 'https://schema.org';

/** `git+https://github.com/x/y.git` as the address a browser opens. */
export function repositoryAddress(repository: string): string {
  return repository.replace(/^git\+/, '').replace(/\.git$/, '');
}

export function websiteData(): JsonLd {
  return { '@context': CONTEXT, '@type': 'WebSite', name: SITE_NAME, url: `${SITE_URL}/` };
}

export function organizationData(facts: PackageFacts): JsonLd {
  return {
    '@context': CONTEXT,
    ...publisher(),
    sameAs: [repositoryAddress(facts.repository), `https://www.npmjs.com/package/${facts.name}`],
  };
}

export function softwareSourceCodeData(facts: PackageFacts): JsonLd {
  return {
    '@context': CONTEXT,
    '@type': 'SoftwareSourceCode',
    name: SITE_NAME,
    description: facts.description,
    url: `${SITE_URL}/`,
    codeRepository: repositoryAddress(facts.repository),
    programmingLanguage: 'TypeScript',
    license: `https://spdx.org/licenses/${facts.license}.html`,
  };
}

export interface DocPage {
  title: string;
  description: string;
  /** The page's address in the site: `/learn/install`. */
  url: string;
  /** When the page last changed, in milliseconds (VitePress reads it from git); none when unknown. */
  lastUpdated?: number;
}

export function techArticleData(page: DocPage): JsonLd {
  const url = absoluteUrl(page.url);
  return {
    '@context': CONTEXT,
    '@type': 'TechArticle',
    headline: page.title,
    description: page.description,
    url,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    ...(page.lastUpdated === undefined ? {} : { dateModified: new Date(page.lastUpdated).toISOString().replace('.000Z', '+00:00') }),
    publisher: publisher(),
    inLanguage: 'en-US',
  };
}

/**
 * Where a page of the docs is: the site, the part of it the header names (Why, Agent, Libraries,
 * Engine, Reference), and the page. The part is the header link whose `activeMatch` the page's
 * address meets, as the header marks it.
 */
export function docTrail(
  page: { title: string; url: string },
  nav: Array<{ text: string; link?: string; activeMatch?: string }>,
): Array<{ name: string; path: string }> {
  const part = nav.find((item) => item.activeMatch !== undefined && new RegExp(item.activeMatch).test(page.url));
  const trail = [{ name: SITE_NAME, path: '/' }];
  // A part with a menu (Libraries) has no link of its own: its folder's first page stands for it
  const partLink = part?.link ?? /^\^?(\/[\w-]+\/)/.exec(part?.activeMatch ?? '')?.[1];
  if (part !== undefined && partLink !== undefined && partLink !== page.url) trail.push({ name: part.text, path: partLink });
  trail.push({ name: page.title, path: page.url });
  return trail;
}

