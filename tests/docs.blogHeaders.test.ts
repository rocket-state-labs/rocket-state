import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * The two files Cloudflare Pages reads from the site's root, read as Pages reads them
 * (https://developers.cloudflare.com/pages/configuration/headers/ and /redirects/): a rule's path
 * may hold one `*` (written again as `:splat`) and `:name` placeholders. A redirect always wins
 * over a file, so no redirect may reach the pages' Markdown copies, the feeds, `llms.txt` or
 * `robots.txt`. (The copies' own rules are exact paths, which the build adds:
 * `tests/docs.pageCopies.test.ts`.)
 */
const publicFolder = new URL('../docs/public/', import.meta.url);

function rulesOf(text: string): string[] {
  return text.split('\n').filter((line) => line.trim() !== '' && !line.trim().startsWith('#'));
}

/** A path pattern of Pages as a regular expression, its splat and placeholders as named groups. */
function patternOf(path: string): RegExp {
  const escaped = path.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  const withGroups = escaped
    .replace(/\*/g, '(?<splat>.*)')
    .replace(/:([A-Za-z]\w*)/g, (_match, name: string) => `(?<${name}>[^/]+)`);
  return new RegExp(`^${withGroups}$`);
}

const redirects = rulesOf(readFileSync(new URL('_redirects', publicFolder), 'utf8')).map(
  (line) => line.trim().split(/\s+/)[0],
);

interface HeaderRule {
  path: string;
  headers: Array<[string, string]>;
}

const headerRules: HeaderRule[] = [];
for (const line of rulesOf(readFileSync(new URL('_headers', publicFolder), 'utf8'))) {
  if (!/^\s/.test(line)) {
    headerRules.push({ path: line.trim(), headers: [] });
    continue;
  }
  const [name, ...value] = line.trim().split(':');
  headerRules[headerRules.length - 1].headers.push([name.trim(), value.join(':').trim()]);
}

/** The headers a path is sent with, its splat and placeholders written into their values. */
function headersFor(path: string): Record<string, string> {
  const sent: Record<string, string> = {};
  for (const rule of headerRules) {
    const match = patternOf(rule.path).exec(path);
    if (match === null) continue;
    for (const [name, value] of rule.headers) {
      sent[name] = value.replace(
        /:(\w+)/g,
        (written, key: string) => match.groups?.[key] ?? written,
      );
    }
  }
  return sent;
}

const PROTECTED = [
  '/blog/an-article.md',
  '/blog/the-sample-article.md',
  '/index.md',
  '/why/index.md',
  '/learn/install.md',
  '/llms-full.txt',
  '/blog/feed.xml',
  '/blog/feed.json',
  '/blog/',
  '/llms.txt',
  '/robots.txt',
  '/sitemap.xml',
];

describe("the site's _redirects and _headers", () => {
  it('redirect none of the files a crawler or an agent fetches', () => {
    expect(redirects.length).toBeGreaterThan(0);
    for (const path of PROTECTED) {
      const shadowing = redirects.filter((source) => patternOf(source).test(path));
      expect(shadowing, path).toEqual([]);
    }
  });

  it('rely on no splat or placeholder that Pages does not document: a splat ends a path', () => {
    for (const rule of headerRules) {
      expect(rule.path.indexOf('*') === -1 || rule.path.endsWith('*'), rule.path).toBe(true);
      expect(/:\w+[^/\w]/.test(rule.path), rule.path).toBe(false);
    }
  });

  it('send each feed with its own media type, and touch no page', () => {
    expect(headersFor('/blog/feed.xml')['Content-Type']).toBe('application/rss+xml; charset=utf-8');
    expect(headersFor('/blog/feed.json')['Content-Type']).toBe(
      'application/feed+json; charset=utf-8',
    );
    expect(headersFor('/blog/an-article')).toEqual({});
    expect(headersFor('/blog/')).toEqual({});
  });

  it('stay within what Pages allows, and set no content security policy', () => {
    expect(headerRules.length).toBeLessThanOrEqual(100);
    for (const rule of headerRules) {
      expect(rule.path.split('*').length - 1, rule.path).toBeLessThanOrEqual(1);
      expect(rule.headers.map(([name]) => name.toLowerCase())).not.toContain(
        'content-security-policy',
      );
    }
  });
});
