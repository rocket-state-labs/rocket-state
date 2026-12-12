import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  changedAddresses,
  INDEXNOW_KEY,
  INDEXNOW_LIMIT,
  indexNowPayload,
  isAccepted,
  readSitemap,
} from '../docs/.vitepress/indexNow';

/** What a deploy tells IndexNow, worked out without a network. */
const sitemap = (entries: Array<[string, string?]>) =>
  `<?xml version="1.0"?><urlset>${entries
    .map(
      ([address, lastmod]) =>
        `<url><loc>${address}</loc>${lastmod === undefined ? '' : `<lastmod>${lastmod}</lastmod>`}</url>`,
    )
    .join('')}</urlset>`;

describe('the addresses a deploy changed', () => {
  const live = readSitemap(
    sitemap([
      ['https://rocket-state.com/a', '2026-12-01'],
      ['https://rocket-state.com/b', '2026-12-02'],
      ['https://rocket-state.com/c'],
    ]),
  );

  it('reads every address of a sitemap with its date', () => {
    expect([...live.entries()]).toEqual([
      ['https://rocket-state.com/a', '2026-12-01'],
      ['https://rocket-state.com/b', '2026-12-02'],
      ['https://rocket-state.com/c', ''],
    ]);
  });

  it('are the new ones and those whose date changed, and no other', () => {
    const fresh = readSitemap(
      sitemap([
        ['https://rocket-state.com/a', '2026-12-01'],
        ['https://rocket-state.com/b', '2026-12-09'],
        ['https://rocket-state.com/c'],
        ['https://rocket-state.com/d', '2026-12-09'],
      ]),
    );
    expect(changedAddresses(live, fresh)).toEqual([
      'https://rocket-state.com/b',
      'https://rocket-state.com/d',
    ]);
    expect(changedAddresses(live, live)).toEqual([]);
  });

  it('are none on a first deploy, when there is no live sitemap to compare with', () => {
    expect(changedAddresses(undefined, live)).toEqual([]);
    expect(changedAddresses(new Map(), live)).toEqual([]);
  });

  it('are never more than the protocol takes in one post', () => {
    const many = new Map(
      Array.from(
        { length: INDEXNOW_LIMIT + 5 },
        (_unused, index) => [`https://rocket-state.com/${index}`, '2026-12-09'] as [string, string],
      ),
    );
    expect(changedAddresses(new Map([['https://rocket-state.com/x', '']]), many)).toHaveLength(
      INDEXNOW_LIMIT,
    );
  });
});

describe('the post to IndexNow', () => {
  it('names the host, the key and where the key is served', () => {
    expect(indexNowPayload('https://rocket-state.com', ['https://rocket-state.com/b'])).toEqual({
      host: 'rocket-state.com',
      key: INDEXNOW_KEY,
      keyLocation: `https://rocket-state.com/${INDEXNOW_KEY}.txt`,
      urlList: ['https://rocket-state.com/b'],
    });
  });

  it('uses a key of 32 hexadecimal characters, which the site serves as its own file', () => {
    expect(INDEXNOW_KEY).toMatch(/^[0-9a-f]{32}$/);
    expect(
      readFileSync(new URL(`../docs/public/${INDEXNOW_KEY}.txt`, import.meta.url), 'utf8'),
    ).toBe(INDEXNOW_KEY);
  });

  it('counts 200 and 202 as accepted, and nothing else', () => {
    expect([200, 202, 400, 403, 422, 429].map(isAccepted)).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
    ]);
  });
});

describe('the deploy that tells IndexNow', () => {
  const workflow = readFileSync(
    new URL('../.github/workflows/deploy-docs.yml', import.meta.url),
    'utf8',
  );
  const job = (id: string) => {
    const start = workflow.indexOf(`\n  ${id}:\n`);
    const next = workflow.slice(start + 1).search(/\n {2}\S/);
    return next === -1 ? workflow.slice(start) : workflow.slice(start, start + 1 + next);
  };

  it('works out the changed addresses in the build, before the deploy replaces the sitemap', () => {
    const build = job('build');
    expect(build.indexOf('indexnow.mjs plan')).toBeGreaterThan(
      build.indexOf('pnpm docs:build:versions'),
    );
    expect(build).toContain('continue-on-error: true');
  });

  it('posts them in a last job with no secret, no environment, no permission and no code of ours', () => {
    const last = job('indexnow')
      .split('\n')
      .filter((line) => !line.trim().startsWith('#'))
      .join('\n');
    expect(last).toContain('needs: deploy');
    expect(last).toContain('permissions: {}');
    expect(last).toContain('continue-on-error: true');
    expect(last).not.toMatch(/secrets\.|environment:|actions\/checkout|pnpm|node /);
  });

  it('leaves the job that holds the Cloudflare token running nothing new', () => {
    expect(job('deploy')).not.toMatch(/^\s+run:/m);
  });
});
