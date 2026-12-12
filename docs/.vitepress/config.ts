import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type DefaultTheme, defineConfigWithTheme, postcssIsolateStyles } from 'vitepress';
import { removeBlogFromOlderVersion, writeBlogOutput } from './blogOutput';
import { siteSocial, transformBlogPage } from './blogPages';
import { includesDrafts, loadPosts } from './blogPosts';
import { blogExclusions, blogNavItem } from './blogVersion';
import { darkCodeTheme, lightCodeTheme } from './codeThemes';
import { readDocsVersion } from './docsVersion';
import { markdownAddressOf } from './pageMarkdown';
import type { PackageFacts } from './siteStructuredData';
import {
  docTrail,
  organizationData,
  softwareSourceCodeData,
  techArticleData,
  websiteData,
} from './siteStructuredData';
import { breadcrumbData, jsonLdText } from './theme/blog/structuredData';
import { socialHead } from './socialHead';
import { listArticleFiles } from './theme/blog/blogFiles';
import { lastChanged } from './theme/blog/posts';
import { authorPath, BLOG_PATH, SITE_DESCRIPTION, SITE_URL, topicPath } from './theme/blog/site';
import { stageFrames } from './theme/hub/stage/stageFrames';
import { nav, sidebar } from './sidebar';
import type { RocketThemeConfig } from './theme/versions';


/** Resolves a path inside the repository, relative to its root. */
function fromRepoRoot(relativePath: string): string {
  return fileURLToPath(new URL(`../../${relativePath}`, import.meta.url));
}

/**
 * The repository URL is not hard-coded: it is read from the `repository` field
 * of package.json at build time. While that field is absent the site simply has
 * no GitHub link and no "Edit this page" link.
 */
function readRepositoryUrl(): string | undefined {
  const packageJson = JSON.parse(readFileSync(fromRepoRoot('package.json'), 'utf8')) as {
    repository?: string | { url?: string };
  };
  const repository = packageJson.repository;
  const rawUrl = typeof repository === 'string' ? repository : repository?.url;
  if (rawUrl === undefined || rawUrl === '') {
    return undefined;
  }
  // Accept the npm shorthands and URL forms: "github:owner/name", "owner/name", "git+https://...git"
  const withoutPrefix = rawUrl.replace(/^git\+/, '').replace(/\.git$/, '');
  if (withoutPrefix.startsWith('github:')) {
    return `https://github.com/${withoutPrefix.slice('github:'.length)}`;
  }
  if (/^[\w.-]+\/[\w.-]+$/.test(withoutPrefix)) {
    return `https://github.com/${withoutPrefix}`;
  }
  return withoutPrefix.replace(/^git:\/\//, 'https://');
}

const repositoryUrl = readRepositoryUrl();

/** What the home page's structured data says of the project, read from `package.json`. */
function readPackageFacts(): PackageFacts {
  const packageJson = JSON.parse(readFileSync(fromRepoRoot('package.json'), 'utf8')) as {
    name: string;
    description?: string;
    license: string;
    repository?: string | { url?: string };
  };
  const repository = typeof packageJson.repository === 'string' ? packageJson.repository : (packageJson.repository?.url ?? '');
  return { name: packageJson.name, description: packageJson.description ?? SITE_DESCRIPTION, license: packageJson.license, repository };
}

const packageFacts = readPackageFacts();

/** The header's parts, as the docs pages' breadcrumbs name them. */
const navParts = nav.flatMap((item) => ('text' in item && item.text !== undefined ? [{ text: item.text, link: 'link' in item ? item.link : undefined, activeMatch: item.activeMatch }] : []));
const docsVersion = readDocsVersion();

/**
 * The first page of the Learn section, without its leading slash (`learn/install`). An older
 * version has no home page of its own (the home page sells the newest), so its root and its
 * site title lead here. Read from the sidebar, so it is always a page this build has.
 */
function findStartPage(): string {
  const learnSidebar = (sidebar as DefaultTheme.SidebarMulti)['/learn/'] ?? [];
  const groups = Array.isArray(learnSidebar) ? learnSidebar : learnSidebar.items;
  const firstLink = groups[0]?.items?.[0]?.link ?? groups[0]?.link ?? '/learn/quickstart';
  return firstLink.replace(/^\//, '');
}

const startPage = findStartPage();

/** The header's links, with the blog's pointed at the site's root in an older version. */
const versionedNav = nav.map((item) => ('text' in item && item.text === 'Blog' ? blogNavItem(docsVersion) : item));

/**
 * The live demos on the site run the library's source, so they can never show behaviour that
 * differs from the code in this repository. The frames of the libraries' live stages resolve
 * through the same aliases (`stageFrames`).
 */
const siteAliases = [
  { find: /^rocket-state\/react$/, replacement: fromRepoRoot('src/react/index.ts') },
  { find: /^rocket-state\/async$/, replacement: fromRepoRoot('src/async/index.ts') },
  { find: /^rocket-state\/reducer$/, replacement: fromRepoRoot('src/reducer/index.ts') },
  { find: /^rocket-state\/devtools$/, replacement: fromRepoRoot('src/devtools/index.ts') },
  { find: /^rocket-state\/collections$/, replacement: fromRepoRoot('src/collections/index.ts') },
  {
    find: /^rocket-state\/collections\/react$/,
    replacement: fromRepoRoot('src/collections/react/index.ts'),
  },
  { find: /^rocket-state\/adapters$/, replacement: fromRepoRoot('src/adapters/index.ts') },
  {
    find: /^rocket-state\/adapters\/([\w-]+)$/,
    replacement: fromRepoRoot('src/adapters/$1/index.ts'),
  },
  { find: /^rocket-state$/, replacement: fromRepoRoot('src/index.ts') },
  { find: /^@rocket-internal\/(.*)$/, replacement: fromRepoRoot('src/$1') },
  { find: /^@benchmarks\/(.*)$/, replacement: fromRepoRoot('benchmarks/$1') },
];

/**
 * The sitemap's date for a page of the blog is the date its articles carry (`updated`, else
 * `date`), never the time of a commit: articles are squash-merged, and a fix of a typo is no news.
 * The date of a topic's page, an author's and the index's is that of their newest article.
 */
async function datedBlogSitemap<Item extends { url: string; lastmod?: string | number | Date }>(
  items: Item[],
): Promise<Item[]> {
  const posts = await loadPosts({ includeDrafts: false });
  const newestOf = (chosen: typeof posts): string | undefined =>
    chosen.map(lastChanged).sort().reverse()[0];
  return items.map((item) => {
    const path = `/${item.url.replace(/^\//, '')}`;
    if (!path.startsWith(BLOG_PATH)) {
      return item;
    }
    const post = posts.find((candidate) => candidate.url === path);
    // A topic's page and an author's are as new as their newest article
    const listed = posts.filter(
      (candidate) => topicPath(candidate.topic) === path || authorPath(candidate.author) === path,
    );
    const lastmod =
      post !== undefined ? lastChanged(post) : newestOf(path === BLOG_PATH ? posts : listed);
    // The blog's index before its first article has no date of its own (not a commit's)
    const dated = { ...item, lastmod };
    if (lastmod === undefined) delete dated.lastmod;
    return dated;
  });
}

export default defineConfigWithTheme<RocketThemeConfig>({
  // The site opens dark for a first visit. A visitor who picks light with the switch
  // in the header keeps light: the choice is remembered in their browser.
  appearance: 'dark',
  title: 'Rocket State',
  titleTemplate: ':title · Rocket State',
  description: SITE_DESCRIPTION,
  // The site is served from its own domain, rocket-state.com, so the newest docs live at the
  // root and an older version under `v/<version>/` (see `docsVersion.ts`). `DOCS_BASE` remains
  // for previews of the whole site under a sub-path.
  base: docsVersion.base,
  cleanUrls: true,
  // The map of every page's script is one file the pages share, not a copy inlined in each
  // page's HTML (which was the same 85 kB on every page)
  metaChunk: true,
  lastUpdated: true,
  // Dead-link checking stays on: a broken internal link fails the build.
  ignoreDeadLinks: false,
  // The blog is the newest version's alone, and a draft is shown by `vitepress dev` only
  srcExclude: blogExclusions(docsVersion, listArticleFiles(fromRepoRoot('docs')), {
    includeDrafts: includesDrafts(),
  }),
  // Search engines are given the newest version only: an older one has no sitemap
  ...(docsVersion.isLatest
    ? { sitemap: { hostname: SITE_URL, transformItems: datedBlogSitemap } }
    : {}),
  // What a page tells a link preview (`og:type`, `og:image` and the rest) is each page's own,
  // written once per page in `transformPageData` (`socialHead.ts`): none of it is here
  head: [
    ['meta', { name: 'theme-color', content: '#16181c' }],
    ['meta', { property: 'og:site_name', content: 'Rocket State' }],
    ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
    // For a browser or a crawler that asks for /favicon.ico, and for a phone's home screen
    ['link', { rel: 'icon', href: '/favicon.ico', sizes: '48x48' }],
    ['link', { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' }],
    // The home page hides a section until the reader scrolls to it, which only a script can
    // undo. This marks the page as having scripts, so that without them nothing is hidden.
    ['script', {}, "document.documentElement.classList.add('rs-js')"],
  ],
  async transformPageData(pageData) {
    const path = pageData.relativePath.replace(/(^|\/)index\.md$/, '$1').replace(/\.md$/, '');
    pageData.frontmatter.head ??= [];
    const blogSocial = await transformBlogPage(pageData);
    const url = docsVersion.isLatest ? `${SITE_URL}/${path}` : undefined;
    pageData.frontmatter.head.push(
      ...socialHead(blogSocial ?? siteSocial(pageData, SITE_DESCRIPTION, url)),
    );
    if (docsVersion.isLatest) {
      // One canonical URL per page, on the real domain, whatever host served the build, and the
      // page's Markdown copy beside it (`docs/scripts/build-page-copies.mjs`)
      pageData.frontmatter.head.push(
        ['link', { rel: 'canonical', href: `${SITE_URL}/${path}` }],
        ['link', { rel: 'alternate', type: 'text/markdown', href: markdownAddressOf(`/${path}`) }],
      );
      // What the page is, for a search engine: the project on the home page, an article in the docs
      // (the blog's pages carry their own, `blogPages.ts`)
      const structured =
        pageData.relativePath === 'index.md'
          ? [websiteData(), organizationData(packageFacts), softwareSourceCodeData(packageFacts)]
          : [];
      if (blogSocial === undefined && pageData.relativePath !== 'index.md') {
        const page = { title: pageData.title, description: pageData.description, url: `/${path}`, lastUpdated: pageData.lastUpdated };
        structured.push(techArticleData(page), breadcrumbData(docTrail(page, navParts)));
      }
      for (const data of structured) {
        pageData.frontmatter.head.push(['script', { type: 'application/ld+json' }, jsonLdText(data)]);
      }
    } else {
      // An older version is kept out of search results, and its links are still followed.
      // No canonical link: the same page may not exist in the newest version.
      pageData.frontmatter.head.push(['meta', { name: 'robots', content: 'noindex, follow' }]);
    }
    if (!docsVersion.isLatest && pageData.relativePath === 'index.md') {
      // An older version's root leads to its first doc page, before anything is drawn
      const startUrl = `${docsVersion.base}${startPage}`;
      pageData.frontmatter.head.push(
        ['script', {}, `location.replace(${JSON.stringify(startUrl)} + location.search)`],
        ['noscript', {}, `<meta http-equiv="refresh" content="0; url=${startUrl}">`],
      );
    }
    // The "Coming from" pages show code side by side, which needs the room the outline would take
    if (pageData.relativePath.startsWith('from/')) {
      pageData.frontmatter.aside ??= false;
    }
  },
  // The newest build writes the blog's feeds (`blogOutput.ts`); an older
  // version's has no blog. The version menu reads the list of versions from the site root. A
  // build of the newest alone (`pnpm docs:build`) lists itself; `docs/scripts/build-versions.mjs`
  // writes the full list over it when it adds the older versions.
  async buildEnd(siteConfig) {
    if (!docsVersion.isLatest) {
      removeBlogFromOlderVersion(siteConfig.outDir);
      return;
    }
    await writeBlogOutput(siteConfig.outDir);
    const versions = [{ label: docsVersion.label, path: '' }];
    writeFileSync(join(siteConfig.outDir, 'versions.json'), `${JSON.stringify({ versions })}\n`);
  },
  markdown: {
    theme: { light: lightCodeTheme, dark: darkCodeTheme },
    // A code block imported from a `.mjs` file (the blog's runnable examples) is JavaScript
    languageAlias: { mjs: 'javascript' },
    // Every table of a page is put in a box that scrolls sideways by itself
    // (`.table-scroll`, styles/vitepress.css): a wide table then never widens the page,
    // which on a phone would make the whole page scroll sideways
    config(markdown) {
      markdown.renderer.rules.table_open = () => '<div class="table-scroll"><table>\n';
      markdown.renderer.rules.table_close = () => '</table></div>\n';
    },
  },
  vite: {
    css: {
      postcss: {
        // A visual brought over from the home page is not text. Inside an element with the class
        // `vp-raw` the theme's rules for a doc page's text (links, lists, code, headings) do not
        // apply, so the visual looks as it does on the home page.
        plugins: [postcssIsolateStyles({ includeFiles: [/vp-doc\.css/] })],
      },
    },
    // A library's live stage that runs in a frame is bundled on its own, with React's
    // development build and every name kept, the same way here and in the build
    plugins: [stageFrames({ aliases: siteAliases, root: fromRepoRoot('.') })],
    resolve: {
      alias: siteAliases,
    },
    ssr: {
      // React is only ever loaded in the browser, inside the live demos
      noExternal: [],
    },
  },
  themeConfig: {
    siteTitle: 'Rocket State',
    // In an older version the name leads to its first doc page: it has no home page of its own
    ...(docsVersion.isLatest ? {} : { logoLink: `${docsVersion.base}${startPage}` }),
    docsVersion: {
      label: docsVersion.label,
      siteRoot: docsVersion.siteRoot,
      isLatest: docsVersion.isLatest,
      startPage,
      releaseNotes: repositoryUrl === undefined ? undefined : `${repositoryUrl}/releases`,
    },
    nav: versionedNav,
    sidebar,
    search: {
      provider: 'local',
    },
    outline: { level: [2, 3], label: 'On this page' },
    socialLinks: repositoryUrl === undefined ? [] : [{ icon: 'github', link: repositoryUrl }],
    // An older version's page is not the one on main: editing it there would edit the newest
    editLink:
      repositoryUrl === undefined || !docsVersion.isLatest
        ? undefined
        : { pattern: `${repositoryUrl}/edit/main/docs/:path`, text: 'Edit this page' },
    docFooter: { prev: 'Previous', next: 'Next' },
    footer: {
      message: 'Released under the MIT License.',
      copyright: 'Rocket State',
    },
  },
});
