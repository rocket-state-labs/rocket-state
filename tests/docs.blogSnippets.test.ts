import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { socialHead } from '../docs/.vitepress/socialHead';

/**
 * A page of the blog must stay eligible for a search result's snippet and an AI answer's (Google
 * asks that of a page shown in AI Overviews): nothing that writes the blog's pages may emit
 * `nosnippet`, `max-snippet`, `noarchive` or `data-nosnippet`. The production build is read for
 * the same words too; this keeps them out of the source.
 */
const FORBIDDEN = /nosnippet|max-snippet|noarchive|data-nosnippet/i;
const vitepressDir = new URL('../docs/.vitepress/', import.meta.url);

function sources(): Array<{ path: string; text: string }> {
  const files: Array<{ path: string; text: string }> = [];
  for (const name of ['config.ts', 'blogPages.ts', 'blogOutput.ts', 'socialHead.ts']) {
    files.push({ path: name, text: readFileSync(new URL(name, vitepressDir), 'utf8') });
  }
  const blogDir = new URL('theme/blog/', vitepressDir);
  for (const entry of readdirSync(blogDir, { recursive: true, withFileTypes: true })) {
    if (entry.isFile() && /\.(ts|vue)$/.test(entry.name)) {
      const path = `${entry.parentPath}/${entry.name}`;
      files.push({ path, text: readFileSync(path, 'utf8') });
    }
  }
  return files;
}

describe('the snippets of the blog', () => {
  it('are never refused by what writes its pages', () => {
    const offending = sources().filter(({ text }) =>
      FORBIDDEN.test(text.replace(/^.*FORBIDDEN.*$/gm, '')),
    );
    expect(offending.map(({ path }) => path)).toEqual([]);
  });

  it('are never refused by what a page tells a crawler', () => {
    const head = socialHead({
      title: 'T',
      description: 'D',
      url: 'https://rocket-state.com/blog/a',
      type: 'article',
      image: {
        url: 'https://rocket-state.com/blog/share/a.png',
        width: 1200,
        height: 630,
        alt: 'A',
      },
    });
    expect(JSON.stringify(head)).not.toMatch(FORBIDDEN);
  });
});
