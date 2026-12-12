/**
 * IndexNow (https://www.indexnow.org/documentation): after a deploy, the addresses that are new or
 * changed are posted to the search engines that share the protocol (Bing, Yandex, Seznam, Naver
 * and others), so they recrawl them at once. What changed is read from two sitemaps: the one the
 * site served before the deploy, and the fresh build's (`docs/scripts/indexnow.mjs`). These are
 * the pure parts, tested without a network (`tests/docs.indexNow.test.ts`).
 */

/** The key, also served as `/<key>.txt` from `docs/public/`, which proves the site is ours. */
export const INDEXNOW_KEY = 'bfeb19a20072c4065d7ca580d784106f';
export const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';
/** The protocol takes at most this many addresses in one post. */
export const INDEXNOW_LIMIT = 10_000;

/** Each address of a sitemap with its `lastmod` (empty when it has none). */
export function readSitemap(xml: string): Map<string, string> {
  const entries = new Map<string, string>();
  for (const match of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const address = /<loc>([^<]+)<\/loc>/.exec(match[1])?.[1];
    if (address === undefined) continue;
    entries.set(address.trim(), /<lastmod>([^<]+)<\/lastmod>/.exec(match[1])?.[1]?.trim() ?? '');
  }
  return entries;
}

/**
 * The addresses of the fresh sitemap that the live one does not have, or has with another
 * `lastmod`. With no live sitemap (a first deploy, or one that could not be read) nothing is
 * sent: everything would look new, and the crawlers find a new site by its sitemap anyway.
 */
export function changedAddresses(live: Map<string, string> | undefined, fresh: Map<string, string>): string[] {
  if (live === undefined || live.size === 0) return [];
  const changed = [...fresh.entries()]
    .filter(([address, lastmod]) => live.get(address) !== lastmod)
    .map(([address]) => address);
  return changed.slice(0, INDEXNOW_LIMIT);
}

export interface IndexNowPayload {
  host: string;
  key: string;
  keyLocation: string;
  urlList: string[];
}

/** The body of the post, for the site served at `origin`. */
export function indexNowPayload(origin: string, addresses: string[], key = INDEXNOW_KEY): IndexNowPayload {
  const site = new URL(origin);
  return { host: site.host, key, keyLocation: `${site.origin}/${key}.txt`, urlList: addresses };
}

/** 200 (submitted) and 202 (received, the key being checked) are a success; anything else is not. */
export function isAccepted(status: number): boolean {
  return status === 200 || status === 202;
}
