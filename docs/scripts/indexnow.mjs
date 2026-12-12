// Tells the search engines of IndexNow which addresses a deploy changed.
//
//   node docs/scripts/indexnow.mjs plan [--origin https://rocket-state.com] [--out indexnow.json]
//       compares the sitemap the site serves now with the fresh build's
//       (docs/.vitepress/dist/sitemap.xml), and writes the addresses that are new or whose
//       lastmod changed (none on a first run, never more than 10,000) to a JSON file, and the
//       body of the post beside it (`<out>.payload.json`), which the deploy's last job posts with
//       curl, running none of the repository's code. Run it after the build and before the deploy
//       replaces the live sitemap.
//   node docs/scripts/indexnow.mjs send [--origin https://rocket-state.com] [--in indexnow.json]
//       posts that list to IndexNow with the site's host, key and key file, and prints the
//       answer. 200 and 202 are a success; an empty list sends nothing.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const docsDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { changedAddresses, INDEXNOW_ENDPOINT, indexNowPayload, isAccepted, readSitemap } = await import(
  join(docsDir, '.vitepress/indexNow.ts')
);

function option(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? fallback : process.argv[index + 1];
}

const command = process.argv[2];
const origin = option('origin', 'https://rocket-state.com');

if (command === 'plan') {
  const out = option('out', 'indexnow.json');
  let live;
  try {
    const response = await fetch(`${origin}/sitemap.xml`, { headers: { 'user-agent': 'rocket-state-docs-deploy' } });
    live = response.ok ? readSitemap(await response.text()) : undefined;
  } catch {
    live = undefined;
  }
  const fresh = readSitemap(readFileSync(join(docsDir, '.vitepress/dist/sitemap.xml'), 'utf8'));
  const addresses = changedAddresses(live, fresh);
  writeFileSync(out, `${JSON.stringify(addresses, null, 2)}\n`);
  writeFileSync(out.replace(/\.json$/, '.payload.json'), `${JSON.stringify(indexNowPayload(origin, addresses))}\n`);
  console.log(`${live === undefined ? 'No live sitemap could be read: nothing to send.' : `${addresses.length} new or changed of ${fresh.size} addresses`} Wrote ${out}.`);
} else if (command === 'send') {
  const input = option('in', 'indexnow.json');
  const addresses = existsSync(input) ? JSON.parse(readFileSync(input, 'utf8')) : [];
  if (addresses.length === 0) {
    console.log('Nothing changed: nothing sent.');
    process.exit(0);
  }
  const response = await fetch(INDEXNOW_ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify(indexNowPayload(origin, addresses)),
  });
  console.log(`IndexNow answered ${response.status} for ${addresses.length} addresses.`);
  process.exit(isAccepted(response.status) ? 0 : 1);
} else {
  console.error('Use: node docs/scripts/indexnow.mjs plan|send [--origin <origin>]');
  process.exit(2);
}
