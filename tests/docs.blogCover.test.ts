import { describe, expect, it } from 'vitest';
import { COVER_MOTIFS } from '../docs/.vitepress/theme/blog/cover/composition';
import { coverSeed, drawCover } from '../docs/.vitepress/theme/blog/cover/drawCover';
import { createRandom, hashText } from '../docs/.vitepress/theme/blog/cover/random';
import { TOPICS } from '../docs/.vitepress/theme/blog/topics';

/**
 * An article's cover is drawn by the site from its slug and its topic (`theme/blog/cover/`): the
 * same picture every time and everywhere (card, header, share image), another for another slug,
 * and the drawing of its topic.
 */
describe('the cover of an article', () => {
  it('is the same picture every time it is drawn', () => {
    for (const motif of COVER_MOTIFS) {
      expect(drawCover({ slug: 'one-slug', motif })).toBe(drawCover({ slug: 'one-slug', motif }));
    }
  });

  it('differs from one slug to the next, and from one variant to the next', () => {
    const covers = new Set(
      ['a', 'b', 'reading-a-store', 'reading-a-stor'].map((slug) =>
        drawCover({ slug, motif: 'signal' }),
      ),
    );
    expect(covers.size).toBe(4);
    expect(drawCover({ slug: 'a', motif: 'orbits', variant: 2 })).not.toBe(
      drawCover({ slug: 'a', motif: 'orbits' }),
    );
    // The first variant is the slug's own drawing, so choosing it changes nothing
    expect(drawCover({ slug: 'a', motif: 'orbits', variant: 1 })).toBe(
      drawCover({ slug: 'a', motif: 'orbits' }),
    );
    expect(coverSeed({ slug: 'a', motif: 'orbits', variant: 3 })).toBe('a#3');
  });

  it('draws the topic: each motif has a mark of its own', () => {
    const marks: Record<string, string> = {
      signal: 'rs-cover-report',
      orbits: 'rs-cover-orbit',
      graph: 'rs-cover-flow',
      race: 'rs-cover-streak',
      launch: 'rs-cover-arc',
    };
    for (const motif of COVER_MOTIFS) {
      const svg = drawCover({ slug: 'x', motif });
      expect(svg).toContain(`data-motif="${motif}"`);
      expect(svg).toContain(marks[motif]);
    }
    expect(new Set(TOPICS.map((topic) => topic.motif)).size).toBe(TOPICS.length);
  });

  it("is a whole SVG picture of the share image's shape, with ids of its own", () => {
    const svg = drawCover({ slug: 'my-article', motif: 'graph' });
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630"')).toBe(
      true,
    );
    expect(svg.endsWith('</svg>')).toBe(true);
    const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids.every((id) => id.startsWith('rc-my-article-'))).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('stays light enough to draw in a page', () => {
    for (const motif of COVER_MOTIFS) {
      expect(drawCover({ slug: 'a-long-article-slug', motif }).length).toBeLessThan(20_000);
    }
  });
});

describe('the chance a cover is drawn with', () => {
  it('is a sequence that the same seed always repeats', () => {
    const one = createRandom(hashText('seed'));
    const two = createRandom(hashText('seed'));
    const draws = Array.from({ length: 5 }, () => one());
    expect(Array.from({ length: 5 }, () => two())).toEqual(draws);
    expect(draws.every((value) => value >= 0 && value < 1)).toBe(true);
    expect(hashText('seed')).not.toBe(hashText('seee'));
  });
});
