import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ARTICLE_COVERS } from '../docs/.vitepress/theme/blog/articles/covers';
import {
  articleSlugOf,
  ILLUSTRATED_ARTICLES,
  visualIds,
  visualOf,
} from '../docs/.vitepress/theme/blog/articles/illustrations';
import { storyMotion, STORY_SECONDS } from '../docs/.vitepress/theme/blog/covers/timing';
import { visualMarkdown } from '../docs/.vitepress/theme/blog/visuals/visualMarkdown';

const readRepositoryFile = (path: string) =>
  readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

/**
 * Every article's illustrations (`theme/blog/articles/<slug>/`, found by their folders): every
 * visual's steps stay inside its data, and every cover rests on the frame its story ends on. What
 * an article says of its own capture is held by the test beside its code (`recipes/blog/<slug>/`).
 */
describe('an article visual', () => {
  it('is found by every id the articles register', () => {
    for (const id of visualIds()) expect(visualOf(id), id).toBeDefined();
    expect(visualOf('blind.nothing')).toBeUndefined();
  });

  it('never steps past its own data', () => {
    for (const id of visualIds()) {
      const data = visualOf(id);
      if (data === undefined) continue;
      expect(data.steps.length, id).toBeGreaterThan(0);
      if (data.kind === 'matrix') {
        for (const step of data.steps) {
          expect(step.rows).toBeLessThanOrEqual(data.rows.length);
          expect(step.columns).toBeLessThanOrEqual(data.columns.length);
        }
        for (const row of data.rows) expect(row.cells).toHaveLength(data.columns.length);
      }
      if (data.kind === 'timeline') {
        for (const step of data.steps) {
          step.reached.forEach((reached, run) =>
            expect(reached).toBeLessThanOrEqual(data.runs[run].events.length),
          );
        }
      }
      if (data.kind === 'console') {
        for (const step of data.steps) expect(step.calls).toBeLessThanOrEqual(data.entries.length);
      }
      if (data.kind === 'drawing') {
        const slug = articleSlugOf(id);
        const file = `docs/.vitepress/theme/blog/articles/${slug}/${data.component}.vue`;
        expect(() => readRepositoryFile(file), file).not.toThrow();
      }
      if (data.kind === 'flow') {
        const parties = new Set(data.parties.map((party) => party.id));
        for (const link of data.links)
          expect(parties.has(link.from) && parties.has(link.to), id).toBe(true);
      }
    }
  });

  it('is written in the Markdown copy with its title, its data and every caption', () => {
    const data = visualOf('blind.timeline');
    if (data === undefined) throw new Error('missing');
    const markdown = visualMarkdown(data);
    expect(markdown).toContain(data.title);
    for (const step of data.steps) expect(markdown).toContain(step.caption);
    expect(markdown).toContain('`cart/loaded`');
  });

  it('belongs to one article per key, and every folder with one is an article', () => {
    const keys = ILLUSTRATED_ARTICLES.map((article) => article.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const { slug } of ILLUSTRATED_ARTICLES) {
      expect(() => readRepositoryFile(`docs/blog/${slug}.md`), slug).not.toThrow();
    }
  });
});

describe("an article's own cover", () => {
  it('holds every element at the frame its story ends on', () => {
    const motion = storyMotion('test', 'fade', [
      [1, 'opacity:0'],
      [2, 'opacity:1'],
    ]);
    expect(motion.rest).toBe('opacity:1');
    expect(motion.css).toContain(`0%{opacity:0}`);
    expect(motion.css).toContain(`100%{opacity:1}`);
    expect(motion.css).toContain(`${STORY_SECONDS}s ease-in-out both`);
  });

  it('is the same picture every time, its animation inside it and stopped for less motion', () => {
    for (const [slug, draw] of Object.entries(ARTICLE_COVERS)) {
      const cover = draw();
      expect(cover, slug).toBe(draw());
      expect(cover).toMatch(/^<svg [^>]*viewBox="0 0 1200 630"/);
      expect(cover).toContain('@keyframes');
      expect(cover).toContain(
        '@media (prefers-reduced-motion: reduce){*{animation:none!important}}',
      );
    }
  });

  it('belongs to an article that exists', () => {
    for (const slug of Object.keys(ARTICLE_COVERS)) {
      expect(() => readRepositoryFile(`docs/blog/${slug}.md`), slug).not.toThrow();
    }
  });
});
