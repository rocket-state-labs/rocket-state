import type { DefaultTheme } from 'vitepress';
import type { DocsVersion } from './docsVersion';
import type { ArticleFileSummary } from './theme/blog/blogFiles.ts';
import { SITE_URL } from './theme/blog/site.ts';

/**
 * The blog is not versioned. The docs are (`docsVersion.ts`): each version is a build of the site
 * from its own tag. An article is not a page of a version, it is the site's, so only the newest
 * build has `/blog/`: an older version's build leaves every blog file out, and its "Blog" link
 * leads to the blog at the site's root (`tests/docs.blogVersion.test.ts`).
 */

/** The header's "Blog" link: in the site for the newest build, to the site's root for an older. */
export function blogNavItem(docsVersion: DocsVersion): DefaultTheme.NavItemWithLink {
  if (docsVersion.isLatest) {
    return { text: 'Blog', link: '/blog/', activeMatch: '^/blog/' };
  }
  // A full address, which VitePress does not put under the version's own base. It opens in the
  // same tab and without the mark of a link that leaves the site: it does not leave it.
  return { text: 'Blog', link: `${SITE_URL}${docsVersion.siteRoot}blog/`, target: '_self', rel: 'noopener', noIcon: true };
}

/**
 * The blog's files a build leaves out (`srcExclude`): all of them for an older version, and the
 * drafts for a production build of the newest.
 */
export function blogExclusions(
  docsVersion: DocsVersion,
  files: ArticleFileSummary[],
  { includeDrafts }: { includeDrafts: boolean },
): string[] {
  if (!docsVersion.isLatest) {
    return ['blog/**'];
  }
  return includeDrafts ? [] : files.filter((file) => file.isDraft).map((file) => file.relativePath);
}
